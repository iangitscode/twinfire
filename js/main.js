import { Game, DASH_CD, NOVA_CD, START_LIVES, MAX_LIVES } from './game.js';
import { Input } from './input.js';
import { computeLayout, readSafeArea, placePanel } from './layout.js';
import { render, buildBackground } from './render.js';
import { TYPES, BOSS_ORDER } from './enemies.js';
import { POWERUPS } from './powerups.js';
import { DRAW, drawPickup, drawShip, glyph, PCOL } from './sprites.js';
import { CARDS, RARITY, CATEGORY, owned } from './cards.js';
import { audio, unlockAudio, setSound, sfx } from './audio.js';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const ui = document.getElementById('ui');
const guide = document.getElementById('guide');
const L = { solo: false };
const game = new Game();
let mode = 'title'; // title | play | pause | draft | over
let ready = [false, false];
const best = { duo: loadBest('twinfire.best'), solo: loadBest('twinfire.best.solo') };

const input = new Input(cv, () => L, {
  pause: () => pause(),
  ability: (i, k) => game.ability(i, k),
});

/* ---------- screens ---------- */

const TITLE_SIDE = (p) => `
  <div class="side p${p}" data-p="${p}">
    <h1 class="logo">Twinfire</h1>
    <p class="tag">Two ships. One shared fight.</p>
    <button class="big" data-act="ready" data-ready>Player ${p + 1} ready</button>
    <p class="status" data-status></p>
    ${p === 0 ? '<button data-act="solo">Play solo</button>' : ''}
    <div class="row">
      <button data-act="guide">How to play</button>
      <button data-act="sound" data-sound></button>
      <button data-act="fullscreen" data-fs></button>
    </div>
    <p class="best" data-best></p>
    <p class="fs-tip" data-fstip>For fullscreen, use Share → Add to Home Screen</p>
  </div>`;

const PAUSE_SIDE = (p) => `
  <div class="side p${p}" data-p="${p}">
    <h2>Paused</h2>
    <button class="big" data-act="resume">Resume</button>
    <div class="row">
      <button data-act="guide">How to play</button>
      <button data-act="sound" data-sound></button>
      <button data-act="fullscreen" data-fs></button>
    </div>
    <div class="owned" data-owned></div>
    <button class="ghost" data-act="quit">Quit to title</button>
  </div>`;

const DRAFT_SIDE = (p) => `
  <div class="side p${p} draft" data-p="${p}">
    <h2>Boss down!</h2>
    <p class="dsub" data-dsub></p>
    <div class="hand" data-hand></div>
    <p class="status" data-dstatus></p>
  </div>`;

const OVER_SIDE = (p) => `
  <div class="side p${p}" data-p="${p}">
    <h2>Game over</h2>
    <div class="final" data-score></div>
    <p class="sum" data-sum></p>
    <button class="big" data-act="ready" data-ready>Play again</button>
    <p class="status" data-status></p>
    <button data-act="share" data-share>Share score</button>
    <button class="ghost" data-act="quit">Title screen</button>
  </div>`;

ui.innerHTML = `
  <section class="screen" id="scr-title">${TITLE_SIDE(0)}${TITLE_SIDE(1)}</section>
  <section class="screen" id="scr-pause" hidden>${PAUSE_SIDE(0)}${PAUSE_SIDE(1)}</section>
  <section class="screen" id="scr-draft" hidden>${DRAFT_SIDE(0)}${DRAFT_SIDE(1)}</section>
  <section class="screen" id="scr-over" hidden>${OVER_SIDE(0)}${OVER_SIDE(1)}</section>`;

const screens = { title: '#scr-title', pause: '#scr-pause', draft: '#scr-draft', over: '#scr-over' };

function setMode(m) {
  mode = m;
  for (const [k, sel] of Object.entries(screens)) ui.querySelector(sel).hidden = k !== m;
  input.enabled = m === 'play';
  input.reset();
  if (m !== 'play') ready = [false, false];
  refreshUI();
}

/* ---------- fullscreen ---------- */

const fsSupported = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

async function enterFullscreen() {
  const el = document.documentElement;
  try {
    await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.());
    // The phone lies flat on a table, where auto-rotate flips at random.
    // Lock the current orientation while fullscreen (Android only; ignored elsewhere).
    try { await screen.orientation?.lock?.(screen.orientation.type); } catch { /* unsupported */ }
  } catch { /* browser refused; nothing to do */ }
}

async function toggleFullscreen() {
  if (!isFullscreen()) return enterFullscreen();
  try { await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.()); } catch { /* ignore */ }
}

// Go fullscreen when a game starts (the tap that starts it counts as the
// required user gesture). This hides Safari's toolbars on iPad, and on Android
// puts the browser in immersive mode, where a swipe from the edge only peeks
// the system bars instead of pulling down the notification shade.
function autoFullscreen() {
  if (fsSupported && !installed && !isFullscreen() && matchMedia('(pointer: coarse)').matches) enterFullscreen();
}
document.addEventListener('fullscreenchange', () => refreshUI());
document.addEventListener('webkitfullscreenchange', () => refreshUI());

function refreshUI() {
  ui.querySelectorAll('[data-sound]').forEach((b) => (b.textContent = audio.on ? 'Sound: on' : 'Sound: off'));
  ui.querySelectorAll('[data-fs]').forEach((b) => {
    b.hidden = !fsSupported || installed;
    b.textContent = isFullscreen() ? 'Exit fullscreen' : 'Fullscreen';
  });
  // iPhone Safari has no fullscreen API for pages; point to the home-screen app instead.
  ui.querySelectorAll('[data-fstip]').forEach((p) => (p.hidden = fsSupported || installed));
  const fmt = (b) => `${b.score.toLocaleString()} · wave ${b.wave}`;
  ui.querySelectorAll('[data-best]').forEach((el) => {
    const lines = [];
    if (best.duo.score) lines.push(`Best: ${fmt(best.duo)}`);
    if (best.solo.score) lines.push(`Solo best: ${fmt(best.solo)}`);
    el.textContent = lines.join('  ·  ') || 'No high score yet';
  });
  ui.querySelectorAll('.side').forEach((side) => {
    const p = +side.dataset.p;
    const btn = side.querySelector('[data-ready]');
    const status = side.querySelector('[data-status]');
    if (!btn) return;
    btn.classList.toggle('on', ready[p]);
    const label = mode === 'over' ? 'Play again' : `Player ${p + 1} ready`;
    btn.textContent = ready[p] ? 'Ready ✓' : label;
    if (mode === 'over' && game.solo) { status.textContent = ''; return; }
    status.textContent = ready[p] ? `Waiting for player ${2 - p}…` : ready[1 - p] ? `Player ${2 - p} is ready. Tap when you are.` : 'Both players tap to start';
  });
}

/* ---------- share score ---------- */

const GAME_URL = 'https://iangitscode.github.io/twinfire/';

function shareText() {
  const who = game.solo ? ['I', 'me'] : ['We', 'us'];
  return `🚀 ${who[0]} scored ${game.score.toLocaleString()} on wave ${game.wave} in Twinfire! Can you beat ${who[1]}? 🎮\n${GAME_URL}`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or no clipboard permission: copy via a hidden text box.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* unsupported */ }
    ta.remove();
    return ok;
  }
}

async function shareScore(btn) {
  const ok = await copyText(shareText());
  sfx('pop');
  btn.textContent = ok ? 'Copied! 📋✨' : 'Copy failed 😢';
  clearTimeout(btn._t);
  btn._t = setTimeout(() => (btn.textContent = 'Share score'), 1800);
}

function fillGameOver() {
  ui.querySelectorAll('#scr-over .side').forEach((side) => {
    const p = +side.dataset.p;
    if (p >= game.ships.length) return;
    const me = game.ships[p].kills, them = game.ships[1 - p]?.kills;
    side.querySelector('[data-score]').innerHTML = `${game.score.toLocaleString()}${game.newBest ? '<span class="nb">New best</span>' : ''}`;
    side.querySelector('[data-sum]').textContent = game.solo
      ? `Reached wave ${game.wave}. You destroyed ${me}.`
      : `Reached wave ${game.wave}. You destroyed ${me}, your partner ${them}.`;
  });
}

ui.addEventListener('click', (e) => {
  unlockAudio();
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const p = +b.closest('[data-p]').dataset.p;
  const act = b.dataset.act;
  if (act === 'solo' || (act === 'ready' && mode === 'over' && game.solo)) {
    sfx('pop');
    start(true);
  } else if (act === 'ready') {
    ready[p] = !ready[p];
    sfx('pop');
    if (ready[0] && ready[1]) start();
    else refreshUI();
  } else if (act === 'guide') openGuide(p);
  else if (act === 'sound') { setSound(!audio.on); refreshUI(); }
  else if (act === 'fullscreen') toggleFullscreen();
  else if (act === 'share') shareScore(b);
  else if (act === 'resume') setMode('play');
  else if (act === 'pick') pickCard(p, b.dataset.card);
  else if (act === 'quit') { setSolo(false); game.reset(true); setMode('title'); }
});

function start(solo = false) {
  autoFullscreen();
  setSolo(solo);
  game.reset(false, solo);
  setMode('play');
}

// Solo hides player 2's strip and panels and gives player 1 the whole screen.
function setSolo(on) {
  if (L.solo === on) return;
  L.solo = on;
  input.players = on ? 1 : 2;
  ui.querySelectorAll('.side.p1').forEach((el) => (el.hidden = on));
  resize();
}

function pause() {
  if (mode === 'play' && !game.dying) {
    fillOwned();
    setMode('pause');
  }
}

/* ---------- upgrade cards ---------- */

// Round badge with the card's glyph, framed in its rarity colour.
function drawCardIcon(cv, id) {
  const C = CARDS[id], R = RARITY[C.rarity];
  const g = cv.getContext('2d');
  const h = cv.width / 2;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  g.setTransform(h / 24, 0, 0, h / 24, h, h);
  g.beginPath();
  g.arc(0, 0, 22, 0, Math.PI * 2);
  g.fillStyle = '#0a1026';
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = R.color;
  g.stroke();
  glyph(g, C.icon, 12, C.color);
}

const cardDesc = (C) => (game.solo && C.soloDesc) || C.desc;

function scopeChip(C, p) {
  if (game.solo) return '';
  return C.scope === 'team'
    ? '<span class="scope team">Both ships</span>'
    : `<span class="scope you" style="--sc:${PCOL[p]}">Your ship</span>`;
}

function cardHTML(id, p, s) {
  const C = CARDS[id], R = RARITY[C.rarity];
  const have = owned(game, s, id);
  const lvl = C.max > 1 && C.max < 99 ? ` · ${have ? `level ${have + 1}/${C.max}` : `stacks ×${C.max}`}` : '';
  return `
    <button class="pick" data-act="pick" data-card="${id}" style="--rc:${R.color}">
      <canvas data-icon="${id}" width="96" height="96"></canvas>
      <span class="ptxt">
        <span class="pname">${C.name}</span>
        <span class="pmeta">${scopeChip(C, p)}<span>${R.label} · ${CATEGORY[C.cat]}${lvl}</span></span>
        <span class="pdesc">${cardDesc(C)}</span>
        ${C.cost ? `<span class="pcost">Catch: ${C.cost}</span>` : ''}
      </span>
    </button>`;
}

let draftTimer = 0;
game.onDraft = () => {
  ui.querySelectorAll('#scr-draft .side').forEach((side) => {
    const p = +side.dataset.p;
    if (p >= game.draft.hands.length) return;
    side.querySelector('[data-dsub]').textContent = game.solo ? 'Keep one card.' : 'Keep one card. Your partner picks their own.';
    const hand = side.querySelector('[data-hand]');
    hand.innerHTML = game.draft.hands[p].map((id) => cardHTML(id, p, game.ships[p])).join('') || '<p class="status">No cards left for you.</p>';
    hand.querySelectorAll('canvas[data-icon]').forEach((c) => drawCardIcon(c, c.dataset.icon));
  });
  sfx('wave');
  setMode('draft');
  refreshDraft();
};

function pickCard(p, id) {
  if (mode !== 'draft' || !game.draft) return;
  const done = game.pickCard(p, id);
  sfx('pickup');
  refreshDraft();
  clearTimeout(draftTimer);
  if (done) {
    draftTimer = setTimeout(() => {
      if (mode !== 'draft') return;
      game.finishDraft();
      setMode('play');
    }, 700);
  }
}

function refreshDraft() {
  const d = game.draft;
  if (!d) return;
  ui.querySelectorAll('#scr-draft .side').forEach((side) => {
    const p = +side.dataset.p, mine = d.picks[p], theirs = d.picks[1 - p];
    if (p >= d.picks.length) return;
    side.querySelectorAll('.pick').forEach((b) => {
      b.classList.toggle('chosen', b.dataset.card === mine);
      b.classList.toggle('dim', !!mine && b.dataset.card !== mine);
    });
    let msg;
    if (game.solo) {
      msg = '';
    } else if (theirs) {
      const C = CARDS[theirs];
      msg = `Player ${2 - p} took ${C.name}${C.scope === 'team' ? ', which helps you too' : ''}.`;
      if (!mine) msg += ' Your turn.';
    } else {
      msg = mine ? `Waiting for player ${2 - p}… You can still switch.` : `Player ${2 - p} is choosing too.`;
    }
    side.querySelector('[data-dstatus]').textContent = msg;
  });
}

// Pause screen: the cards each player holds.
function fillOwned() {
  ui.querySelectorAll('#scr-pause .side').forEach((side) => {
    const p = +side.dataset.p, el = side.querySelector('[data-owned]');
    if (p >= game.ships.length) return;
    const mine = game.ships[p].cards, theirs = game.ships[1 - p]?.cards || [];
    const team = [...mine, ...theirs].filter((id) => CARDS[id].scope === 'team');
    const you = mine.filter((id) => CARDS[id].scope === 'you');
    const chips = (ids) => {
      const n = {};
      for (const id of ids) n[id] = (n[id] || 0) + 1;
      return Object.entries(n).map(([id, k]) =>
        `<span class="chip" title="${cardDesc(CARDS[id])}"><canvas data-icon="${id}" width="48" height="48"></canvas>${CARDS[id].name}${k > 1 ? ` ×${k}` : ''}</span>`).join('');
    };
    el.innerHTML = !you.length && !team.length ? '' : `
      ${you.length ? `<p class="olabel">Your cards</p><div class="chips">${chips(you)}</div>` : ''}
      ${team.length ? `<p class="olabel">${game.solo ? 'Run cards' : 'Team cards'}</p><div class="chips">${chips(team)}</div>` : ''}`;
    el.querySelectorAll('canvas[data-icon]').forEach((c) => drawCardIcon(c, c.dataset.icon));
  });
}

game.onEnd = () => {
  const key = game.solo ? 'solo' : 'duo';
  game.newBest = game.score > best[key].score;
  if (game.newBest) {
    best[key] = { score: game.score, wave: game.wave };
    try { localStorage.setItem(game.solo ? 'twinfire.best.solo' : 'twinfire.best', JSON.stringify(best[key])); } catch { /* ignore */ }
  }
  fillGameOver();
  setMode('over');
};

function loadBest(key) {
  try {
    const b = JSON.parse(localStorage.getItem(key));
    if (b && typeof b.score === 'number') return b;
  } catch { /* ignore */ }
  return { score: 0, wave: 0 };
}

/* ---------- how-to-play guide ---------- */

let guideFor = 0;
function openGuide(p) {
  guideFor = p;
  guide.hidden = false;
  placePanel(guide, L.frames[p], L.depth);
  guide.querySelector('.gscroll').scrollTop = 0;
}
guide.querySelector('[data-close]').addEventListener('click', () => (guide.hidden = true));

function buildGuideCards() {
  const when = (k, t) => {
    if (t.boss) {
      const first = (BOSS_ORDER.indexOf(k) + 1) * 5;
      return `Boss · waves ${first}, ${first + 20}, ${first + 40}…`;
    }
    return t.minion || `From wave ${t.minWave}`;
  };
  const enemies = Object.entries(TYPES).map(([k, t]) => `
    <div class="card">
      <canvas data-enemy="${k}" width="112" height="112"></canvas>
      <div>
        <h4 style="color:${t.color}">${t.name}</h4>
        <p class="meta">${when(k, t)} · ${t.score} pts</p>
        <p>${t.desc}</p>
      </div>
    </div>`).join('');
  guide.querySelector('[data-enemies]').innerHTML = enemies;
  const groups = { temp: 'Temporary', perm: 'Permanent', shared: 'Shared' };
  const pups = Object.entries(POWERUPS).map(([k, P]) => `
    <div class="card">
      <canvas data-pickup="${k}" width="112" height="112"></canvas>
      <div>
        <h4 style="color:${P.color}">${P.name}</h4>
        <p class="meta">${groups[P.cls]}${P.dur ? ` · ${P.dur} s` : ''}${P.max ? ` · up to level ${P.max}` : ''}</p>
        <p>${P.desc}</p>
      </div>
    </div>`).join('');
  guide.querySelector('[data-powerups]').innerHTML = pups;
  guide.querySelector('[data-cards]').innerHTML = Object.entries(CARDS).map(([id, C]) => `
    <div class="card">
      <canvas data-icon="${id}" width="112" height="112"></canvas>
      <div>
        <h4 style="color:${RARITY[C.rarity].color}">${C.name}</h4>
        <p class="meta">${RARITY[C.rarity].label} · ${CATEGORY[C.cat]} · ${C.scope === 'team' ? 'both ships' : 'your ship'}${C.max > 1 && C.max < 99 ? ` · stacks ×${C.max}` : ''}</p>
        <p>${C.desc}${C.cost ? ` <span class="pcost">Catch: ${C.cost}</span>` : ''}</p>
      </div>
    </div>`).join('');
  guide.querySelectorAll('canvas[data-icon]').forEach((c) => drawCardIcon(c, c.dataset.icon));
  guide.querySelectorAll('[data-cd-dash]').forEach((el) => (el.textContent = DASH_CD));
  guide.querySelectorAll('[data-cd-nova]').forEach((el) => (el.textContent = NOVA_CD));
  guide.querySelectorAll('[data-lives]').forEach((el) => (el.textContent = START_LIVES));
  guide.querySelectorAll('[data-maxlives]').forEach((el) => (el.textContent = MAX_LIVES));

  for (const c of guide.querySelectorAll('canvas')) {
    const g = c.getContext('2d');
    g.setTransform(2, 0, 0, 2, 56, 56);
    if (c.dataset.enemy) {
      const T = TYPES[c.dataset.enemy];
      const scale = Math.min(1.6, 20 / T.r);
      g.scale(scale, scale);
      const e = { r: T.r, t: 0.6, seed: 1, ang: -Math.PI / 2, charge: 0.5, ph: 'charge', rage: false, pods: [] };
      DRAW[c.dataset.enemy](g, e, T.color, false);
    } else if (c.dataset.pickup) {
      g.scale(1.6, 1.6);
      drawPickup(g, c.dataset.pickup);
    } else if (c.dataset.ship) {
      g.scale(1.3, 1.3);
      drawShip(g, PCOL[+c.dataset.ship], -Math.PI / 2, 0.6);
    }
  }
}

// Drag-to-scroll that respects the panel's rotation (native touch scrolling
// inside a rotated element can scroll the wrong way).
{
  const sc = guide.querySelector('.gscroll');
  let id = null, last = null;
  sc.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    id = e.pointerId;
    last = { x: e.clientX, y: e.clientY };
    try { sc.setPointerCapture(id); } catch { /* ignore */ }
  });
  sc.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const f = L.frames[guideFor];
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    sc.scrollTop -= dx * f.vx + dy * f.vy;
    last = { x: e.clientX, y: e.clientY };
  });
  const end = (e) => { if (e.pointerId === id) id = null; };
  sc.addEventListener('pointerup', end);
  sc.addEventListener('pointercancel', end);
}

/* ---------- layout & loop ---------- */

function resize() {
  const wasLand = L.land;
  const W = window.innerWidth, H = window.innerHeight;
  computeLayout(L, W, H, readSafeArea(), L.solo);
  cv.width = Math.round(W * L.dpr);
  cv.height = Math.round(H * L.dpr);
  game.setWorld(L.VW, L.VH, L.frames.map((f) => ({ u: [f.ux, f.uy], v: [f.vx, f.vy] })));
  buildBackground(L);
  const half = L.depth / 2;
  // In solo, player 1's panels reach across the whole screen.
  ui.querySelectorAll('.side').forEach((el) => placePanel(el, L.frames[+el.dataset.p], L.solo ? L.depth : half));
  if (!guide.hidden) placePanel(guide, L.frames[guideFor], L.depth);
  if (wasLand !== undefined && wasLand !== L.land) {
    pause();
    if (mode === 'title') game.reset(true);
  }
}

/* ---------- no zooming ---------- */
// iOS Safari ignores user-scalable=no, so two players' thumbs can read as a
// pinch. Block pinch and double-tap zoom here, and undo any zoom that slips through.
{
  const stop = (e) => e.preventDefault();
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', stop, { passive: false });
  const meta = document.querySelector('meta[name="viewport"]');
  const base = meta.content;
  // Re-applying the viewport tag makes iOS snap back to 1x.
  window.visualViewport?.addEventListener('resize', () => {
    if (window.visualViewport.scale > 1.01) {
      meta.content = base + ', minimum-scale=1';
      requestAnimationFrame(() => (meta.content = base));
    }
  });
}

window.addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'play') pause();
    else if (mode === 'pause') setMode('play');
  } else if (mode === 'draft' && game.draft) {
    // Keyboard picks for testing: player 1 uses 1-3, player 2 uses 8-0.
    const keys = [['Digit1', 'Digit2', 'Digit3'], ['Digit8', 'Digit9', 'Digit0']];
    keys.forEach((row, p) => {
      const k = row.indexOf(e.code);
      if (k >= 0 && game.draft.hands[p]?.[k]) pickCard(p, game.draft.hands[p][k]);
    });
  } else if (e.code === 'Enter' && (mode === 'title' || mode === 'over')) {
    unlockAudio();
    start(mode === 'over' && game.solo);
  }
});

function step(dt) {
  if (mode !== 'pause' && mode !== 'draft') game.update(dt, mode === 'play' ? input.worldJoys() : null);
  input.tick(dt);
  render(ctx, game, L, input, mode === 'play' || mode === 'pause');
}

let last = performance.now();
function frame(now) {
  // rAF timestamps can be slightly older than performance.now(); never step backwards.
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = Math.max(last, now);
  step(dt);
  requestAnimationFrame(frame);
}

resize();
buildGuideCards();
setMode('title');
requestAnimationFrame(frame);

// Exposed for debugging in the console.
window.twinfire = {
  game, L,
  start: () => start(),
  step: (sec) => { for (let t = 0; t < sec; t += 1 / 60) step(1 / 60); },
};
