import { Game, DASH_CD, NOVA_CD, START_LIVES, MAX_LIVES } from './game.js';
import { Input } from './input.js';
import { computeLayout, readSafeArea, placePanel } from './layout.js';
import { render, buildBackground } from './render.js';
import { TYPES, BOSS_ORDER } from './enemies.js';
import { POWERUPS } from './powerups.js';
import { DRAW, drawPickup, drawShip, PCOL } from './sprites.js';
import { audio, unlockAudio, setSound, sfx } from './audio.js';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const ui = document.getElementById('ui');
const guide = document.getElementById('guide');
const L = {};
const game = new Game();
let mode = 'title'; // title | play | pause | over
let ready = [false, false];
let best = loadBest();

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
    <button class="ghost" data-act="quit">Quit to title</button>
  </div>`;

const OVER_SIDE = (p) => `
  <div class="side p${p}" data-p="${p}">
    <h2>Game over</h2>
    <div class="final" data-score></div>
    <p class="sum" data-sum></p>
    <button class="big" data-act="ready" data-ready>Play again</button>
    <p class="status" data-status></p>
    <button class="ghost" data-act="quit">Title screen</button>
  </div>`;

ui.innerHTML = `
  <section class="screen" id="scr-title">${TITLE_SIDE(0)}${TITLE_SIDE(1)}</section>
  <section class="screen" id="scr-pause" hidden>${PAUSE_SIDE(0)}${PAUSE_SIDE(1)}</section>
  <section class="screen" id="scr-over" hidden>${OVER_SIDE(0)}${OVER_SIDE(1)}</section>`;

const screens = { title: '#scr-title', pause: '#scr-pause', over: '#scr-over' };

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

async function toggleFullscreen() {
  const el = document.documentElement;
  try {
    if (isFullscreen()) {
      await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.());
    } else {
      await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.());
      // The phone lies flat on a table, where auto-rotate flips at random.
      // Lock the current orientation while fullscreen (Android only; ignored elsewhere).
      try { await screen.orientation?.lock?.(screen.orientation.type); } catch { /* unsupported */ }
    }
  } catch { /* browser refused; nothing to do */ }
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
  ui.querySelectorAll('[data-best]').forEach((el) => {
    el.textContent = best.score ? `Best: ${best.score.toLocaleString()} · wave ${best.wave}` : 'No high score yet';
  });
  ui.querySelectorAll('.side').forEach((side) => {
    const p = +side.dataset.p;
    const btn = side.querySelector('[data-ready]');
    const status = side.querySelector('[data-status]');
    if (!btn) return;
    btn.classList.toggle('on', ready[p]);
    const label = mode === 'over' ? 'Play again' : `Player ${p + 1} ready`;
    btn.textContent = ready[p] ? 'Ready ✓' : label;
    status.textContent = ready[p] ? `Waiting for player ${2 - p}…` : ready[1 - p] ? `Player ${2 - p} is ready. Tap when you are.` : 'Both players tap to start';
  });
}

function fillGameOver() {
  ui.querySelectorAll('#scr-over .side').forEach((side) => {
    const p = +side.dataset.p;
    const me = game.ships[p].kills, them = game.ships[1 - p].kills;
    side.querySelector('[data-score]').innerHTML = `${game.score.toLocaleString()}${game.newBest ? '<span class="nb">New best</span>' : ''}`;
    side.querySelector('[data-sum]').textContent = `Reached wave ${game.wave}. You destroyed ${me}, your partner ${them}.`;
  });
}

ui.addEventListener('click', (e) => {
  unlockAudio();
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const p = +b.closest('[data-p]').dataset.p;
  const act = b.dataset.act;
  if (act === 'ready') {
    ready[p] = !ready[p];
    sfx('pop');
    if (ready[0] && ready[1]) start();
    else refreshUI();
  } else if (act === 'guide') openGuide(p);
  else if (act === 'sound') { setSound(!audio.on); refreshUI(); }
  else if (act === 'fullscreen') toggleFullscreen();
  else if (act === 'resume') setMode('play');
  else if (act === 'quit') { game.reset(true); setMode('title'); }
});

function start() {
  game.reset(false);
  setMode('play');
}

function pause() {
  if (mode === 'play' && !game.dying) setMode('pause');
}

game.onEnd = () => {
  game.newBest = game.score > best.score;
  if (game.newBest) {
    best = { score: game.score, wave: game.wave };
    try { localStorage.setItem('twinfire.best', JSON.stringify(best)); } catch { /* ignore */ }
  }
  fillGameOver();
  setMode('over');
};

function loadBest() {
  try {
    const b = JSON.parse(localStorage.getItem('twinfire.best'));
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
  computeLayout(L, W, H, readSafeArea());
  cv.width = Math.round(W * L.dpr);
  cv.height = Math.round(H * L.dpr);
  game.setWorld(L.VW, L.VH, L.frames.map((f) => ({ u: [f.ux, f.uy], v: [f.vx, f.vy] })));
  buildBackground(L);
  const half = L.depth / 2;
  ui.querySelectorAll('.side').forEach((el) => placePanel(el, L.frames[+el.dataset.p], half));
  if (!guide.hidden) placePanel(guide, L.frames[guideFor], L.depth);
  if (wasLand !== undefined && wasLand !== L.land) {
    pause();
    if (mode === 'title') game.reset(true);
  }
}

window.addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'play') pause();
    else if (mode === 'pause') setMode('play');
  } else if (e.code === 'Enter' && (mode === 'title' || mode === 'over')) {
    unlockAudio();
    start();
  }
});

function step(dt) {
  if (mode !== 'pause') game.update(dt, mode === 'play' ? input.worldJoys() : null);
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
