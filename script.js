const $ = id => document.getElementById(id);
const on = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const other = c => c === 'w' ? 'b' : 'w';
const DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]], STRAIGHT = [[1,0],[-1,0],[0,1],[0,-1]];
const KNIGHT = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
const ICON = {p:'♟', n:'♞', b:'♝', r:'♜', q:'♛', k:'♚'};
let S, mode, me = 'w', sel = null, peer, conn, gameId = 0;

function newState(type) {
  const b = Array(64).fill(null);
  if (type === 'chess') {
    [...'rnbqkbnr'].forEach((p, c) => {
      b[c] = 'b' + p; b[8+c] = 'bp'; b[48+c] = 'wp'; b[56+c] = 'w' + p;
    });
  } else {
    for (let i = 0; i < 64; i++)
      if ((Math.floor(i/8) + i) % 2) b[i] = i < 24 ? 'bm' : i >= 40 ? 'wm' : null;
  }
  return {type, b, turn: 'w', castle: {0:1, 4:1, 7:1, 56:1, 60:1, 63:1}, ep: -1};
}

/* Shaxmat */
function attacked(b, sq, by) {
  const r = sq >> 3, c = sq & 7;
  const is = (y, x, types) => on(y, x) && b[y*8+x] && b[y*8+x][0] === by && types.includes(b[y*8+x][1]);
  const pr = r + (by === 'w' ? 1 : -1);
  if (is(pr, c-1, 'p') || is(pr, c+1, 'p')) return true;
  if (KNIGHT.some(([y,x]) => is(r+y, c+x, 'n'))) return true;
  if ([...DIAG, ...STRAIGHT].some(([y,x]) => is(r+y, c+x, 'k'))) return true;
  for (const [dirs, types] of [[DIAG, 'bq'], [STRAIGHT, 'rq']])
    for (const [y,x] of dirs)
      for (let i = 1; on(r+y*i, c+x*i); i++) {
        if (!b[(r+y*i)*8 + c+x*i]) continue;
        if (is(r+y*i, c+x*i, types)) return true;
        break;
      }
  return false;
}

function chessMoves(s) {
  const {b, turn} = s, out = [];
  b.forEach((p, from) => {
    if (!p || p[0] !== turn) return;
    const r = from >> 3, c = from & 7, t = p[1];
    const add = (y, x, extra) => out.push({from, to: y*8+x, ...extra});
    if (t === 'p') {
      const d = turn === 'w' ? -1 : 1, y = r + d;
      if (!on(y, c)) return;
      if (!b[y*8+c]) {
        add(y, c);
        if (r === (turn === 'w' ? 6 : 1) && !b[(y+d)*8+c]) add(y+d, c);
      }
      for (const x of [c-1, c+1]) {
        if (!on(y, x)) continue;
        const q = b[y*8+x];
        if (q && q[0] !== turn) add(y, x);
        else if (y*8+x === s.ep) add(y, x, {ep: true});
      }
      return;
    }
    const dirs = t === 'n' ? KNIGHT : t === 'b' ? DIAG : t === 'r' ? STRAIGHT : [...DIAG, ...STRAIGHT];
    for (const [dy,dx] of dirs)
      for (let i = 1; on(r+dy*i, c+dx*i); i++) {
        const q = b[(r+dy*i)*8 + c+dx*i];
        if (!q || q[0] !== turn) add(r+dy*i, c+dx*i);
        if (q || t === 'n' || t === 'k') break;
      }
    const home = turn === 'w' ? 60 : 4, foe = other(turn);
    if (t === 'k' && from === home && s.castle[home] && !attacked(b, home, foe)) {
      for (const [rook, step] of [[home+3, 1], [home-4, -1]]) {
        if (!s.castle[rook] || b[rook] !== turn+'r') continue;
        let free = true;
        for (let i = home+step; i !== rook; i += step) if (b[i]) free = false;
        if (free && !attacked(b, home+step, foe)) out.push({from, to: home+2*step, rook, step});
      }
    }
  });
  return out.filter(m => {
    const n = apply(s, m).b;
    return !attacked(n, n.indexOf(turn+'k'), other(turn));
  });
}

/* Shashka (rus qoidalari) */
function checkerMoves(s) {
  const {b, turn} = s, jumps = [], steps = [];
  b.forEach((p, from) => {
    if (!p || p[0] !== turn) return;
    const jump = (at, king, caps) => {
      let found = false;
      for (const [dy,dx] of DIAG) {
        let y = (at >> 3) + dy, x = (at & 7) + dx;
        const empty = () => on(y, x) && (!b[y*8+x] || y*8+x === from);
        if (king) while (empty()) { y += dy; x += dx; }
        if (!on(y, x)) continue;
        const v = y*8+x, q = b[v];
        if (!q || q[0] === turn || caps.includes(v)) continue;
        y += dy; x += dx;
        while (empty()) {
          found = true;
          jump(y*8+x, king || y === (turn === 'w' ? 0 : 7), [...caps, v]);
          if (!king) break;
          y += dy; x += dx;
        }
      }
      if (!found && caps.length) jumps.push({from, to: at, caps, king});
    };
    jump(from, p[1] === 'k', []);
    for (const [dy,dx] of DIAG) {
      if (p[1] === 'm' && dy !== (turn === 'w' ? -1 : 1)) continue;
      let y = (from >> 3) + dy, x = (from & 7) + dx;
      while (on(y, x) && !b[y*8+x]) {
        steps.push({from, to: y*8+x, caps: []});
        if (p[1] === 'm') break;
        y += dy; x += dx;
      }
    }
  });
  return jumps.length ? jumps : steps;
}

/* Umumiy */
const moves = s => s.type === 'chess' ? chessMoves(s) : checkerMoves(s);

function apply(s, m) {
  const b = [...s.b], castle = {...s.castle};
  let p = b[m.from], ep = -1;
  b[m.from] = null;
  if (s.type === 'chess') {
    if (m.ep) b[m.to + (s.turn === 'w' ? 8 : -8)] = null;
    if (m.rook !== undefined) { b[m.from + m.step] = b[m.rook]; b[m.rook] = null; }
    if (p[1] === 'p') {
      if (Math.abs(m.to - m.from) === 16) ep = (m.to + m.from) / 2;
      if (m.to < 8 || m.to > 55) p = s.turn + 'q';
    }
    delete castle[m.from]; delete castle[m.to];
  } else {
    m.caps.forEach(i => b[i] = null);
    if (m.king || (m.to >> 3) === (s.turn === 'w' ? 0 : 7)) p = s.turn + 'k';
  }
  b[m.to] = p;
  return {type: s.type, b, turn: other(s.turn), castle, ep};
}

/* Bot */
const VALUE = {p:100, n:320, b:330, r:500, q:900, k:0, m:100};
function score(s) {
  let total = 0;
  s.b.forEach((p, i) => {
    if (!p) return;
    const r = i >> 3, c = i & 7;
    let v = p[1] === 'k' && s.type === 'checkers' ? 300 : VALUE[p[1]];
    if (p[1] === 'm') v += 4 * (p[0] === 'w' ? 7-r : r);
    else if (p[1] !== 'k') v += 14 - 2 * (Math.abs(r-3.5) + Math.abs(c-3.5));
    total += p[0] === s.turn ? v : -v;
  });
  return total;
}

function search(s, depth, alpha, beta) {
  const list = moves(s);
  if (!list.length) {
    const mate = s.type === 'checkers' || attacked(s.b, s.b.indexOf(s.turn+'k'), other(s.turn));
    return mate ? -100000 - depth : 0;
  }
  if (depth <= 0) return score(s);
  for (const m of list) {
    alpha = Math.max(alpha, -search(apply(s, m), depth-1, -beta, -alpha));
    if (alpha >= beta) break;
  }
  return alpha;
}

function botMove() {
  const depth = +$('level').value - 1 + (S.type === 'checkers' ? 2 : 0);
  let best, top = -Infinity;
  for (const m of moves(S).sort(() => Math.random() - 0.5)) {
    const v = -search(apply(S, m), depth, -Infinity, -top);
    if (v > top) { top = v; best = m; }
  }
  if (best) play(best);
}

/* Ekran */
function draw() {
  const legal = moves(S), board = $('board');
  const myTurn = mode === 'local' || S.turn === me;
  board.innerHTML = '';
  for (let n = 0; n < 64; n++) {
    const i = me === 'b' ? 63 - n : n, p = S.b[i];
    const el = document.createElement('button');
    el.className = 'sq';
    if (((i >> 3) + i) % 2) el.classList.add('dark');
    if (i === sel) el.classList.add('sel');
    if (legal.some(m => m.from === sel && m.to === i)) el.classList.add('hint');
    if (p) el.innerHTML = S.type === 'chess'
      ? `<span class="${p[0]}">${ICON[p[1]]}\uFE0E</span>`
      : `<span class="man ${p[0]}">${p[1] === 'k' ? '★' : ''}</span>`;
    el.onclick = () => {
      if (!myTurn || (mode === 'online' && !conn?.open)) return;
      const m = legal.find(m => m.from === sel && m.to === i);
      if (m) {
        if (mode === 'online') conn.send({t: 'move', m});
        play(m);
      } else {
        sel = legal.some(m => m.from === i) ? i : null;
        draw();
      }
    };
    board.appendChild(el);
  }
  const name = S.turn === 'w' ? 'Oqlar' : 'Qoralar';
  let text = `${name} yuradi` + (mode !== 'local' ? (myTurn ? ' (sizning navbatingiz)' : ' (raqib navbati)') : '');
  if (S.type === 'chess') {
    const check = attacked(S.b, S.b.indexOf(S.turn+'k'), other(S.turn));
    if (!legal.length) text = check ? `Mot! ${name} yutqazdi` : 'Pat. Durang';
    else if (check) text = 'Shoh! ' + text;
  } else if (!legal.length) text = `${name} yutqazdi`;
  $('status').textContent = text;
}

function play(m) {
  S = apply(S, m);
  sel = null;
  draw();
  if (mode === 'bot' && S.turn !== me) {
    const id = gameId;
    setTimeout(() => id === gameId && botMove(), 300);
  }
}

function start(type, newMode, color) {
  gameId++;
  mode = newMode; me = color; sel = null;
  S = newState(type);
  $('menu').hidden = true;
  $('game').hidden = false;
  $('room').hidden = !(mode === 'online' && me === 'w');
  $('again').hidden = mode === 'online' && me === 'b';
  draw();
}

/* Onlayn xona */
const PREFIX = 'shx-shashka-';

function wire(c) {
  conn = c;
  c.on('data', d => {
    if (d.t === 'start') start(d.type, 'online', 'b');
    if (d.t === 'move' && S.turn !== me) {
      const m = moves(S).find(x => JSON.stringify(x) === JSON.stringify(d.m));
      if (m) play(m);
    }
  });
  c.on('close', () => $('status').textContent = 'Raqib o‘yindan chiqdi');
}

function makePeer(id) {
  if (!window.Peer) { alert('Internet aloqasini tekshiring'); return null; }
  peer?.destroy();
  conn = null;
  peer = id ? new Peer(id) : new Peer();
  peer.on('error', e => alert(e.type === 'peer-unavailable'
    ? 'Bunday xona topilmadi. Kalitni tekshiring.'
    : 'Ulanishda xato: ' + e.type));
  return peer;
}

$('create').onclick = () => {
  const key = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X');
  if (!makePeer(PREFIX + key)) return;
  const type = $('type').value;
  start(type, 'online', 'w');
  $('code').textContent = key;
  $('status').textContent = 'Do‘stingiz kirishini kuting...';
  peer.on('connection', c => {
    if (conn?.open) { c.on('open', () => c.close()); return; }
    wire(c);
    c.on('open', () => { start(S.type, 'online', 'w'); c.send({t: 'start', type: S.type}); });
  });
};

$('join').onclick = () => {
  const key = $('key').value.trim().toUpperCase();
  if (key.length !== 6) return alert('6 belgili kalitni kiriting');
  if (!makePeer()) return;
  peer.on('open', () => wire(peer.connect(PREFIX + key, {reliable: true})));
};

$('bot').onclick = () => start($('type').value, 'bot', 'w');
$('local').onclick = () => start($('type').value, 'local', 'w');
$('copy').onclick = () => navigator.clipboard?.writeText($('code').textContent);
$('again').onclick = () => {
  start(S.type, mode, me);
  if (mode === 'online') {
    if (conn?.open) conn.send({t: 'start', type: S.type});
    else $('status').textContent = 'Do‘stingiz kirishini kuting...';
  }
};
$('back').onclick = () => {
  gameId++;
  peer?.destroy();
  peer = conn = null;
  $('game').hidden = true;
  $('menu').hidden = false;
};
/* Yangiliklar: qaytarish, oxirgi yurish, ovoz */
let history_ = [], last = null, audio;
const oldDraw = draw, oldPlay = play, oldStart = start;

const undo = document.createElement('button');
undo.id = 'undo';
undo.textContent = 'Yurishni qaytarish';
$('again').before(undo);

function beep() {
  audio = audio || new AudioContext();
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = 420;
  g.gain.setValueAtTime(0.15, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.1);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + 0.1);
}

draw = function () {
  oldDraw();
  if (last) for (const i of [last.from, last.to])
    $('board').children[me === 'b' ? 63 - i : i].classList.add('last');
};

play = function (m) {
  history_.push({S, last});
  last = m;
  beep();
  oldPlay(m);
};

start = function (type, newMode, color) {
  history_ = [];
  last = null;
  undo.hidden = newMode === 'online';
  oldStart(type, newMode, color);
};

undo.onclick = () => {
  if (!history_.length) return;
  gameId++;
  let step = history_.pop();
  if (mode === 'bot' && step.S.turn !== me) step = history_.pop();
  S = step.S;
  last = step.last;
  sel = null;
  draw();
};

/* Profil, daraja, tangalar va do‘kon */
const PROFILE_KEY = 'royalChessProfile';
const THEME_KEY = 'royalChessTheme';
const profile = Object.assign(
  { coins: 120, xp: 0, ownedThemes: ['classic'], activeTheme: 'classic' },
  JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}')
);

const themes = [
  { id: 'classic', name: 'Klassik', sub: 'Sariq va kulrang', price: 0, light: '#ede2cd', dark: '#71809a' },
  { id: 'emerald', name: 'Zumrad', sub: 'Yashil-marmar', price: 180, light: '#dce6d4', dark: '#4f765f' },
  { id: 'violet', name: 'Royal Violet', sub: 'Kumush-binafsha', price: 260, light: '#e8dff1', dark: '#69617d' },
  { id: 'midnight', name: 'Midnight', sub: 'To‘q moviy', price: 320, light: '#c9ced8', dark: '#30394d' },
  { id: 'terracotta', name: 'Terracotta', sub: 'Issiq krem', price: 220, light: '#f0d1b5', dark: '#a65f50' },
  { id: 'obsidian', name: 'Obsidian', sub: 'Premium qora', price: 480, light: '#c6c0a9', dark: '#343333' }
];

function levelInfo() {
  let level = 1, xpLeft = profile.xp;
  while (xpLeft >= level * 200) {
    xpLeft -= level * 200;
    level++;
  }
  return { level, xpLeft, need: level * 200 };
}

function levelName(level) {
  return level >= 10 ? 'Usta' : level >= 6 ? 'Mutaxassis' : level >= 3 ? 'Sportchi' : 'Boshlovchi';
}

function saveProfile() {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  localStorage.setItem(THEME_KEY, profile.activeTheme);
  updateProfile();
}

function updateProfile() {
  const info = levelInfo();
  const percent = info.need ? info.xpLeft / info.need * 100 : 0;
  $('coinCount').textContent = profile.coins;
  $('shopCoins').textContent = profile.coins;
  $('levelNumber').textContent = info.level;
  $('levelName').textContent = levelName(info.level);
  $('xpText').textContent = `${info.xpLeft}/${info.need}`;
  $('xpBar').style.width = percent + '%';
  $('levelProgress').style.strokeDashoffset = 188.5 * (1 - percent / 100);
}

function applyTheme(id) {
  const theme = themes.find(t => t.id === id) || themes[0];
  document.documentElement.style.setProperty('--light1', theme.light);
  document.documentElement.style.setProperty('--dark1', theme.dark);
  profile.activeTheme = theme.id;
  saveProfile();
}

function renderShop() {
  $('themeGrid').innerHTML = themes.map(theme => {
    const owned = profile.ownedThemes.includes(theme.id);
    const active = profile.activeTheme === theme.id;
    return `<article class="theme-card ${owned ? 'owned' : ''}">
      <div class="theme-preview" style="--p:${theme.light};--d:${theme.dark}">
        ${'<i></i>'.repeat(16)}
      </div>
      <b>${theme.name}</b><small>${theme.sub}</small>
      <button data-theme="${theme.id}" ${active ? 'disabled' : ''}>
        ${active ? 'Tanlangan' : owned ? 'Tanlash' : `${theme.price} C`}
      </button>
    </article>`;
  }).join('');
}

$('shopButton').onclick = () => {
  renderShop();
  $('shopModal').hidden = false;
};
$('profileButton').onclick = () => { renderShop(); $('shopModal').hidden = false; };
$('profileButtonGame').onclick = () => { renderShop(); $('shopModal').hidden = false; };
$('themeGrid').onclick = e => {
  const button = e.target.closest('[data-theme]');
  if (!button) return;
  const id = button.dataset.theme;
  const theme = themes.find(t => t.id === id);
  if (!theme) return;
  if (!profile.ownedThemes.includes(id)) {
    if (profile.coins < theme.price) return;
    profile.coins -= theme.price;
    profile.ownedThemes.push(id);
  }
  applyTheme(id);
  renderShop();
};
document.querySelectorAll('[data-close]').forEach(button => {
  button.onclick = () => $(button.dataset.close).hidden = true;
});
document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
  backdrop.onclick = e => { if (e.target === backdrop) backdrop.hidden = true; };
});

let rewardHandled = false;
function finishMatch(outcome) {
  if (rewardHandled) return;
  rewardHandled = true;
  const win = outcome === 'win';
  const draw = outcome === 'draw';
  const xp = draw ? 20 : win ? 60 : 15;
  const coins = draw ? 15 : win ? 45 : 8;
  profile.xp += xp;
  profile.coins += coins;
  saveProfile();

  const info = levelInfo();
  $('resultIcon').textContent = win ? '♛' : draw ? '◆' : '♚';
  $('resultKicker').textContent = draw ? 'Durang' : win ? 'G‘alaba' : 'O‘yin tugadi';
  $('resultTitle').textContent = draw ? 'Durang!' : win ? 'G‘alaba!' : 'Yutqazdingiz';
  $('resultText').textContent = win
    ? 'Ajoyib o‘yin. Mukofotingiz qo‘shildi.'
    : draw ? 'Denglik natija. Tajribangiz oshdi.'
    : 'Navbatdagi o‘yinda yanada kuchliroqsiz.';
  $('resultLevel').textContent = info.level;
  $('rewardXp').textContent = '+' + xp;
  $('rewardCoins').textContent = '+' + coins;
  $('rewardBar').style.width = '0';
  $('resultModal').hidden = false;
  requestAnimationFrame(() => {
    setTimeout(() => $('rewardBar').style.width = (info.xpLeft / info.need * 100) + '%', 120);
  });
}

const terminalDraw = draw;
draw = function () {
  terminalDraw();
  if (last) for (const i of [last.from, last.to]) {
    const node = $('board').children[me === 'b' ? 63 - i : i];
    if (node) node.classList.add('last');
  }

  const legal = moves(S);
  if (!legal.length) {
    let outcome = 'draw';
    if (S.type === 'chess') {
      const check = attacked(S.b, S.b.indexOf(S.turn+'k'), other(S.turn));
      if (check) outcome = S.turn === me ? 'lose' : 'win';
    } else outcome = S.turn === me ? 'lose' : 'win';
    finishMatch(outcome);
  }
};

$('continueButton').onclick = () => {
  $('resultModal').hidden = true;
  rewardHandled = false;
  $('back').click();
};

const terminalStart = start;
start = function (type, newMode, color) {
  rewardHandled = false;
  terminalStart(type, newMode, color);
};

applyTheme(profile.activeTheme);
updateProfile();