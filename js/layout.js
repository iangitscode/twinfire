// Screen geometry. Each player owns a "frame": a control strip along their edge
// of the phone, with its own local axes (x = their right, y = toward them).
import { clamp } from './util.js';

export function readSafeArea() {
  const el = document.getElementById('sa');
  const cs = getComputedStyle(el);
  return {
    t: parseFloat(cs.paddingTop) || 0,
    r: parseFloat(cs.paddingRight) || 0,
    b: parseFloat(cs.paddingBottom) || 0,
    l: parseFloat(cs.paddingLeft) || 0,
  };
}

// solo: only player 1 has a strip; the far end shrinks to its safe-area gap.
export function computeLayout(L, W, H, sa, solo = false) {
  L.W = W;
  L.H = H;
  L.dpr = Math.min(2, window.devicePixelRatio || 1);
  const land = W > H * 1.12;
  L.land = land;
  const long = land ? W : H;
  const base = Math.round(clamp(long * 0.17, 112, 172));
  // Insets for the edge nearest each player (notch, home bar). Capped: the
  // controls sit to either side of a notch anyway. On touch screens keep a
  // minimum gap too: a thumb that reaches the very edge triggers system
  // gestures (Android's notification shade, iOS's home and control centre).
  const guard = matchMedia('(pointer: coarse)').matches ? 24 : 0;
  const in1 = Math.max(guard, Math.min(land ? sa.l : sa.b, 22));
  const in2 = Math.max(guard, Math.min(land ? sa.r : sa.t, 22));
  const F1 = base + in1, F2 = solo ? in2 : base + in2;
  let f1, f2;
  if (!land) {
    f1 = { ox: 0, oy: H - F1, ux: 1, uy: 0, vx: 0, vy: 1, Lw: W, Lh: F1, inset: in1 };
    f2 = { ox: W, oy: F2, ux: -1, uy: 0, vx: 0, vy: -1, Lw: W, Lh: F2, inset: in2 };
    L.pf = { x: 0, y: F2, w: W, h: H - F1 - F2 };
    L.depth = H;
  } else {
    f1 = { ox: F1, oy: 0, ux: 0, uy: 1, vx: -1, vy: 0, Lw: H, Lh: F1, inset: in1 };
    f2 = { ox: W - F2, oy: H, ux: 0, uy: -1, vx: 1, vy: 0, Lw: H, Lh: F2, inset: in2 };
    L.pf = { x: F1, y: 0, w: W - F1 - F2, h: H };
    L.depth = W;
  }
  for (const f of [f1, f2]) {
    f.hud = Math.min(30, f.Lh);
    const ch = f.Lh - f.inset - f.hud;
    f.jr = clamp(ch * 0.4, 34, 64);
    f.br = clamp(ch * 0.27, 22, 36);
    const by = f.hud + ch * 0.5;
    // Ability buttons sit side by side in the middle of the strip, poking a
    // little into the playfield, so either hand can reach them and the
    // joystick works on whichever side the player prefers.
    const gap = 16;
    f.buttons = [
      { key: 'dash', x: f.Lw / 2 - f.br - gap / 2, y: f.hud / 2, r: f.br },
      { key: 'nova', x: f.Lw / 2 + f.br + gap / 2, y: f.hud / 2, r: f.br },
    ];
    // Resting joystick spots, left and right; it is drawn on the side last used.
    f.jxs = [22 + f.jr, f.Lw - 22 - f.jr];
    f.jy = by;
    f.pause = { x: f.Lw - 22, y: 15 };
  }
  L.frames = [f1, f2];
  const s = Math.min(L.pf.w, L.pf.h);
  L.S = s / 400;
  L.VW = L.pf.w / L.S;
  L.VH = L.pf.h / L.S;
}

export function toLocal(f, px, py) {
  const dx = px - f.ox, dy = py - f.oy;
  return { x: dx * f.ux + dy * f.uy, y: dx * f.vx + dy * f.vy };
}

export function setFrame(ctx, f, dpr) {
  ctx.setTransform(dpr * f.ux, dpr * f.uy, dpr * f.vx, dpr * f.vy, dpr * f.ox, dpr * f.oy);
}

// Position a DOM panel so it faces player f, covering a band of `depth`
// pixels measured from that player's edge of the screen.
export function placePanel(el, f, depth) {
  const off = f.Lh - depth;
  const X = f.ox + f.vx * off, Y = f.oy + f.vy * off;
  el.style.width = f.Lw + 'px';
  el.style.height = depth + 'px';
  el.style.transform = `matrix(${f.ux},${f.uy},${f.vx},${f.vy},${X},${Y})`;
  el.style.setProperty('--edge', f.inset + 'px');
}
