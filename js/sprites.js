// Procedural vector sprites. Every draw function works around the origin;
// the caller translates (and the sprite rotates itself where it has a facing).
import { POWERUPS } from './powerups.js';
import { TAU } from './util.js';

export const PCOL = ['#3de8ff', '#ff9a3d'];
export const ESHOT = '#ff3d7a';
const HULL = '#0a1026';
const EHULL = '#170a22';

const glowCache = new Map();
export function glowSprite(color) {
  let c = glowCache.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.16, color);
  gr.addColorStop(0.42, color + '55');
  gr.addColorStop(1, color + '00');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  glowCache.set(color, c);
  return c;
}

function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

function hull(ctx, color, flash, lw = 2) {
  ctx.fillStyle = flash ? '#4a3a66' : EHULL;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = flash ? '#ffffff' : color;
  ctx.stroke();
}

export function heart(ctx, x, y, s, col) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.7, y - s * 0.1, x - s * 0.7, y - s * 1.35, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.35, x + s * 1.7, y - s * 0.1, x, y + s * 0.9);
  ctx.fillStyle = col;
  ctx.fill();
}

export function drawShip(ctx, color, ang, thrust) {
  ctx.save();
  ctx.rotate(ang);
  if (thrust > 0.05) {
    const fl = 5 + thrust * 9 + Math.random() * 4;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.75;
    poly(ctx, [-7, -4, -7 - fl, 0, -7, 4]);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    poly(ctx, [-7, -2, -7 - fl * 0.5, 0, -7, 2]);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  poly(ctx, [16, 0, -10, -12, -5, -4, -8, 0, -5, 4, -10, 12]);
  ctx.fillStyle = HULL;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3, -7);
  ctx.lineTo(6, -2);
  ctx.moveTo(-3, 7);
  ctx.lineTo(6, 2);
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.6;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(4, 0, 3.6, 2.4, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// Enemy sprites: (ctx, e, color, flash)
export const DRAW = {
  drone(ctx, e, c, f) {
    const r = e.r;
    ctx.rotate(e.ang);
    poly(ctx, [r * 1.1, 0, -r * 0.8, -r * 0.85, -r * 0.3, 0, -r * 0.8, r * 0.85]);
    hull(ctx, c, f);
    ctx.fillStyle = f ? '#fff' : c;
    ctx.beginPath();
    ctx.arc(r * 0.2, 0, r * 0.2, 0, TAU);
    ctx.fill();
  },
  mite(ctx, e, c, f) {
    const r = e.r;
    ctx.rotate(e.ang);
    poly(ctx, [r * 1.2, 0, -r * 0.8, -r * 0.8, -r * 0.8, r * 0.8]);
    hull(ctx, c, f, 1.6);
  },
  spitter(ctx, e, c, f) {
    const r = e.r;
    ctx.rotate(e.ang);
    poly(ctx, [r, 0, r * 0.1, -r, -r * 0.75, -r * 0.45, -r * 0.75, r * 0.45, r * 0.1, r]);
    hull(ctx, c, f);
    ctx.fillStyle = f ? '#fff' : c;
    ctx.beginPath();
    ctx.arc(r * 0.15, 0, r * (0.22 + 0.25 * (e.charge || 0)), 0, TAU);
    ctx.fill();
    ctx.fillStyle = EHULL;
    ctx.beginPath();
    ctx.arc(r * 0.25, 0, r * 0.1, 0, TAU);
    ctx.fill();
  },
  lancer(ctx, e, c, f) {
    const r = e.r;
    ctx.rotate(e.ang);
    poly(ctx, [r * 1.7, 0, -r * 0.4, -r * 0.5, -r * 0.9, -r * 0.95, -r * 0.7, 0, -r * 0.9, r * 0.95, -r * 0.4, r * 0.5]);
    hull(ctx, c, f);
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, 0);
    ctx.lineTo(r * 1.1, 0);
    ctx.strokeStyle = f ? '#fff' : c;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  },
  blob(ctx, e, c, f) {
    const r = e.r, n = 14;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      const rr = r * (1 + 0.09 * Math.sin(e.t * 5 + i * 1.7 + e.seed));
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    hull(ctx, c, f, 2.2);
    ctx.fillStyle = f ? '#fff' : c;
    for (let k = 0; k < 3; k++) {
      const a = e.t * 0.8 + k * 2.094;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.17, 0, TAU);
      ctx.fill();
    }
  },
  pinwheel(ctx, e, c, f) {
    const r = e.r;
    ctx.rotate(e.ang);
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      poly(ctx, [r * 0.2, -r * 0.15, r * 1.05, -r * 0.45, r * 0.85, r * 0.3]);
      hull(ctx, c, f, 1.8);
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.32 + 0.15 * (e.charge || 0)), 0, TAU);
    ctx.fillStyle = f ? '#fff' : c;
    ctx.fill();
  },
  sower(ctx, e, c, f) {
    const r = e.r;
    ctx.rotate(e.ang * 0.3);
    const pts = [];
    for (let k = 0; k < 6; k++) pts.push(Math.cos((k * TAU) / 6) * r, Math.sin((k * TAU) / 6) * r);
    poly(ctx, pts);
    hull(ctx, c, f);
    ctx.fillStyle = f ? '#fff' : c;
    for (let k = 0; k < 3; k++) {
      const a = e.t * 2 + (k * TAU) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, 2.4, 0, TAU);
      ctx.fill();
    }
  },
  seer(ctx, e, c, f) {
    const r = e.r;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    hull(ctx, c, f, 2.2);
    ctx.rotate(e.ang);
    ctx.beginPath();
    ctx.ellipse(r * 0.25, 0, r * 0.55, r * 0.38, 0, 0, TAU);
    ctx.fillStyle = f ? '#fff' : '#3a0d12';
    ctx.fill();
    const charging = e.ph === 'charge' || e.ph === 'fire';
    ctx.beginPath();
    ctx.arc(r * 0.35, 0, r * (charging ? 0.3 : 0.18), 0, TAU);
    ctx.fillStyle = f ? '#fff' : c;
    ctx.fill();
  },
  warden(ctx, e, c, f) {
    const r = e.r;
    ctx.save();
    ctx.rotate(e.ang);
    for (let k = 0; k < 8; k++) {
      ctx.save();
      ctx.rotate((k * TAU) / 8);
      poly(ctx, [r * 0.85, -r * 0.12, r * 1.18, 0, r * 0.85, r * 0.12]);
      hull(ctx, c, f, 1.6);
      ctx.restore();
    }
    const pts = [];
    for (let k = 0; k < 8; k++) pts.push(Math.cos((k * TAU) / 8 + 0.39) * r * 0.92, Math.sin((k * TAU) / 8 + 0.39) * r * 0.92);
    poly(ctx, pts);
    hull(ctx, c, f, 2.6);
    ctx.restore();
    ctx.save();
    ctx.rotate(-e.ang * 1.6);
    const ip = [];
    for (let k = 0; k < 6; k++) ip.push(Math.cos((k * TAU) / 6) * r * 0.55, Math.sin((k * TAU) / 6) * r * 0.55);
    poly(ctx, ip);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = f ? '#fff' : c;
    ctx.stroke();
    ctx.restore();
    const pulse = 0.28 + 0.06 * Math.sin(e.t * 6) + 0.1 * (e.charge || 0);
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, TAU);
    ctx.fillStyle = f ? '#fff' : e.rage ? '#ffffff' : c;
    ctx.fill();
  },
};

Object.assign(DRAW, {
  brood(ctx, e, c, f) {
    const r = e.r;
    if (e.shielded) {
      // Hex shield bubble; brightens when shots bounce off it.
      ctx.save();
      ctx.rotate(-e.ang);
      const pts = [];
      for (let k = 0; k < 6; k++) pts.push(Math.cos((k * TAU) / 6) * (r + 22), Math.sin((k * TAU) / 6) * (r + 22));
      poly(ctx, pts);
      ctx.fillStyle = c + (e.deflect > 0 ? '30' : '14');
      ctx.fill();
      ctx.lineWidth = e.deflect > 0 ? 3 : 1.6;
      ctx.strokeStyle = e.deflect > 0 ? '#ffffff' : c + '99';
      ctx.stroke();
      ctx.restore();
    }
    ctx.rotate(e.ang);
    for (let k = 0; k < 7; k++) {
      const a = (k * TAU) / 7;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, r * 0.32 * (1 + 0.08 * Math.sin(e.t * 4 + k)), 0, TAU);
      hull(ctx, c, f, 1.6);
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.7, 0, TAU);
    hull(ctx, c, f, 2.4);
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 0.4, (k * TAU) / 3 + e.t, (k * TAU) / 3 + e.t + 0.7);
      ctx.closePath();
    }
    ctx.fillStyle = f ? '#fff' : c;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.14 + 0.1 * (e.charge || 0)), 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  },
  pod(ctx, e, c, f) {
    const r = e.r;
    ctx.rotate(e.ang);
    poly(ctx, [r * 1.3, 0, r * 0.3, -r * 0.9, -r * 0.8, -r * 0.5, -r * 0.8, r * 0.5, r * 0.3, r * 0.9]);
    hull(ctx, c, f, 1.8);
    ctx.fillStyle = f ? '#fff' : c;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, TAU);
    ctx.fill();
  },
  egg(ctx, e, c, f) {
    const r = e.r, k = e.charge || 0;
    const wob = k > 0.6 ? Math.sin(e.t * 40) * 0.15 * k : 0;
    ctx.rotate(wob);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.85, r * 1.1, 0, 0, TAU);
    hull(ctx, c, f, 1.8);
    ctx.globalAlpha = 0.3 + 0.7 * k;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.2);
    ctx.lineTo(-r * 0.1, r * 0.1);
    ctx.lineTo(r * 0.2, -r * 0.3);
    ctx.lineTo(r * 0.55, 0);
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
  gemini(ctx, e, c, f) {
    const r = e.r;
    ctx.save();
    ctx.rotate(e.ang);
    for (let k = 0; k < 2; k++) {
      ctx.rotate(Math.PI / 4 * k);
      poly(ctx, [0, -r * 1.15, r * 0.42, 0, 0, r * 1.15, -r * 0.42, 0]);
      hull(ctx, c, f, 2);
      ctx.rotate(Math.PI / 2);
      poly(ctx, [0, -r * 1.15, r * 0.42, 0, 0, r * 1.15, -r * 0.42, 0]);
      hull(ctx, c, f, 2);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, TAU);
    hull(ctx, c, f, 2.4);
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.18 + 0.12 * (e.charge || 0)), 0, TAU);
    ctx.fillStyle = e.rage ? '#ffffff' : c;
    ctx.fill();
  },
  overseer(ctx, e, c, f) {
    const r = e.r;
    // Lashes
    ctx.save();
    ctx.rotate(e.t * 0.2);
    for (let k = 0; k < 12; k++) {
      ctx.rotate(TAU / 12);
      poly(ctx, [r * 0.95, -r * 0.08, r * 1.3, 0, r * 0.95, r * 0.08]);
      hull(ctx, c, f, 1.4);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = f ? '#4a3a66' : '#1a1230';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = f ? '#ffffff' : c;
    ctx.stroke();
    // Iris and pupil look toward the target
    const beaming = !!e.beams;
    const lx = Math.cos(e.ang) * r * 0.3, ly = Math.sin(e.ang) * r * 0.3;
    ctx.beginPath();
    ctx.arc(lx, ly, r * 0.55, 0, TAU);
    ctx.fillStyle = beaming ? '#ff3a3a' : e.rage ? '#ff7a3a' : '#c23a5a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lx, ly, r * 0.55, 0, TAU);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffd0d0';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lx * 1.15, ly * 1.15, r * (beaming ? 0.14 : 0.24 + 0.08 * (e.charge || 0)), 0, TAU);
    ctx.fillStyle = beaming ? '#ffffff' : '#08040f';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lx - r * 0.18, ly - r * 0.2, r * 0.08, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  },
});

// Small icon glyphs, drawn "pointing up" inside a box of half-size s.
export function glyph(ctx, kind, s, col) {
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = Math.max(1.4, s * 0.28);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  switch (kind) {
    case 'spread':
      ctx.moveTo(0, s * 0.8); ctx.lineTo(-s * 0.8, -s * 0.7);
      ctx.moveTo(0, s * 0.8); ctx.lineTo(0, -s * 0.85);
      ctx.moveTo(0, s * 0.8); ctx.lineTo(s * 0.8, -s * 0.7);
      ctx.stroke();
      break;
    case 'rapid':
      ctx.moveTo(-s * 0.7, s * 0.05); ctx.lineTo(0, -s * 0.65); ctx.lineTo(s * 0.7, s * 0.05);
      ctx.moveTo(-s * 0.7, s * 0.75); ctx.lineTo(0, s * 0.05); ctx.lineTo(s * 0.7, s * 0.75);
      ctx.stroke();
      break;
    case 'pierce':
      ctx.moveTo(0, s * 0.9); ctx.lineTo(0, -s * 0.9);
      ctx.moveTo(-s * 0.45, -s * 0.45); ctx.lineTo(0, -s * 0.9); ctx.lineTo(s * 0.45, -s * 0.45);
      ctx.moveTo(-s * 0.75, s * 0.2); ctx.lineTo(s * 0.75, s * 0.2);
      ctx.stroke();
      break;
    case 'shield':
      ctx.moveTo(-s * 0.75, -s * 0.55);
      ctx.lineTo(0, -s * 0.9);
      ctx.lineTo(s * 0.75, -s * 0.55);
      ctx.quadraticCurveTo(s * 0.7, s * 0.5, 0, s * 0.95);
      ctx.quadraticCurveTo(-s * 0.7, s * 0.5, -s * 0.75, -s * 0.55);
      ctx.stroke();
      break;
    case 'link':
      ctx.arc(-s * 0.68, 0, s * 0.28, 0, TAU);
      ctx.moveTo(s * 0.96, 0);
      ctx.arc(s * 0.68, 0, s * 0.28, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s * 0.4, 0); ctx.lineTo(-s * 0.15, -s * 0.4); ctx.lineTo(s * 0.15, s * 0.4); ctx.lineTo(s * 0.4, 0);
      ctx.stroke();
      break;
    case 'rate':
      poly(ctx, [s * 0.25, -s, -s * 0.6, s * 0.15, -s * 0.05, s * 0.15, -s * 0.25, s, s * 0.6, -s * 0.15, s * 0.05, -s * 0.15]);
      ctx.fill();
      break;
    case 'dmg':
      poly(ctx, [0, -s, s * 0.28, -s * 0.28, s, 0, s * 0.28, s * 0.28, 0, s, -s * 0.28, s * 0.28, -s, 0, -s * 0.28, -s * 0.28]);
      ctx.fill();
      break;
    case 'speed':
      poly(ctx, [0, -s * 0.95, s * 0.65, s * 0.25, -s * 0.65, s * 0.25]);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s * 0.35, s * 0.55); ctx.lineTo(-s * 0.35, s * 0.95);
      ctx.moveTo(s * 0.35, s * 0.55); ctx.lineTo(s * 0.35, s * 0.95);
      ctx.stroke();
      break;
    case 'barrel':
      ctx.moveTo(-s * 0.4, s * 0.85); ctx.lineTo(-s * 0.4, -s * 0.5);
      ctx.moveTo(s * 0.4, s * 0.85); ctx.lineTo(s * 0.4, -s * 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.4, -s * 0.85, s * 0.2, 0, TAU);
      ctx.moveTo(s * 0.6, -s * 0.85);
      ctx.arc(s * 0.4, -s * 0.85, s * 0.2, 0, TAU);
      ctx.fill();
      break;
    case 'heart':
      heart(ctx, 0, 0, s * 0.8, col);
      break;
    case 'dash':
      ctx.moveTo(-s * 0.75, s * 0.1); ctx.lineTo(0, -s * 0.6); ctx.lineTo(s * 0.75, s * 0.1);
      ctx.moveTo(-s * 0.75, s * 0.8); ctx.lineTo(0, s * 0.1); ctx.lineTo(s * 0.75, s * 0.8);
      ctx.stroke();
      break;
    case 'nova':
      ctx.arc(0, 0, s * 0.35, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8;
        ctx.moveTo(Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6);
        ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      }
      ctx.stroke();
      break;

    /* ----- card icons ----- */
    case 'range':
      ctx.moveTo(0, s); ctx.lineTo(0, -s * 0.9);
      ctx.moveTo(-s * 0.4, -s * 0.5); ctx.lineTo(0, -s * 0.9); ctx.lineTo(s * 0.4, -s * 0.5);
      ctx.moveTo(-s * 0.4, s * 0.35); ctx.lineTo(s * 0.4, s * 0.35);
      ctx.moveTo(-s * 0.25, s * 0.7); ctx.lineTo(s * 0.25, s * 0.7);
      ctx.stroke();
      break;
    case 'split':
      ctx.moveTo(0, s); ctx.lineTo(0, 0);
      ctx.lineTo(-s * 0.7, -s * 0.8);
      ctx.moveTo(0, 0); ctx.lineTo(s * 0.7, -s * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.22, 0, TAU);
      ctx.fill();
      break;
    case 'bounce':
      ctx.moveTo(-s * 0.9, s * 0.9); ctx.lineTo(s * 0.55, -s * 0.1); ctx.lineTo(-s * 0.3, -s * 0.85);
      ctx.moveTo(s * 0.9, -s); ctx.lineTo(s * 0.9, s * 0.8);
      ctx.stroke();
      break;
    case 'crit':
      poly(ctx, [0, -s, s * 0.24, -s * 0.32, s * 0.95, -s * 0.3, s * 0.38, s * 0.12, s * 0.6, s * 0.85, 0, s * 0.42, -s * 0.6, s * 0.85, -s * 0.38, s * 0.12, -s * 0.95, -s * 0.3, -s * 0.24, -s * 0.32]);
      ctx.fill();
      break;
    case 'skull':
      ctx.arc(0, -s * 0.15, s * 0.7, 0, TAU);
      ctx.moveTo(-s * 0.4, s * 0.55); ctx.lineTo(-s * 0.4, s * 0.95); ctx.lineTo(s * 0.4, s * 0.95); ctx.lineTo(s * 0.4, s * 0.55);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.28, -s * 0.15, s * 0.18, 0, TAU);
      ctx.moveTo(s * 0.46, -s * 0.15);
      ctx.arc(s * 0.28, -s * 0.15, s * 0.18, 0, TAU);
      ctx.fill();
      break;
    case 'seek':
      ctx.moveTo(-s * 0.7, s * 0.9);
      ctx.quadraticCurveTo(-s * 0.7, -s * 0.5, s * 0.5, -s * 0.5);
      ctx.moveTo(s * 0.15, -s * 0.85); ctx.lineTo(s * 0.55, -s * 0.5); ctx.lineTo(s * 0.15, -s * 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s * 0.75, s * 0.45, s * 0.22, 0, TAU);
      ctx.fill();
      break;
    case 'side':
      ctx.moveTo(0, s * 0.9); ctx.lineTo(0, -s * 0.9);
      ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
      ctx.moveTo(-s * 0.65, -s * 0.3); ctx.lineTo(-s, 0); ctx.lineTo(-s * 0.65, s * 0.3);
      ctx.moveTo(s * 0.65, -s * 0.3); ctx.lineTo(s, 0); ctx.lineTo(s * 0.65, s * 0.3);
      ctx.stroke();
      break;
    case 'rear':
      poly(ctx, [0, -s * 0.9, s * 0.5, -s * 0.1, -s * 0.5, -s * 0.1]);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.1); ctx.lineTo(0, s * 0.95);
      ctx.moveTo(-s * 0.35, s * 0.6); ctx.lineTo(0, s * 0.95); ctx.lineTo(s * 0.35, s * 0.6);
      ctx.stroke();
      break;
    case 'chain':
      ctx.moveTo(-s * 0.7, -s * 0.7); ctx.lineTo(s * 0.1, -s * 0.15); ctx.lineTo(-s * 0.2, s * 0.15); ctx.lineTo(s * 0.7, s * 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.75, -s * 0.75, s * 0.22, 0, TAU);
      ctx.moveTo(s * 0.97, s * 0.75);
      ctx.arc(s * 0.75, s * 0.75, s * 0.22, 0, TAU);
      ctx.fill();
      break;
    case 'arsenal':
      for (const y of [-s * 0.45, s * 0.35]) {
        poly(ctx, [0, y - s * 0.5, s * 0.5, y, 0, y + s * 0.5, -s * 0.5, y]);
        ctx.stroke();
        ctx.beginPath();
      }
      break;
    case 'crown':
      poly(ctx, [-s * 0.9, s * 0.6, -s * 0.9, -s * 0.55, -s * 0.45, -s * 0.05, 0, -s * 0.8, s * 0.45, -s * 0.05, s * 0.9, -s * 0.55, s * 0.9, s * 0.6]);
      ctx.fill();
      break;
    case 'ram':
      poly(ctx, [0, -s, s * 0.8, -s * 0.1, s * 0.35, -s * 0.1, s * 0.35, s * 0.9, -s * 0.35, s * 0.9, -s * 0.35, -s * 0.1, -s * 0.8, -s * 0.1]);
      ctx.fill();
      break;
    case 'dashnova':
      ctx.moveTo(-s * 0.55, s * 0.95); ctx.lineTo(0, s * 0.45); ctx.lineTo(s * 0.55, s * 0.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -s * 0.3, s * 0.55, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -s * 0.3, s * 0.2, 0, TAU);
      ctx.fill();
      break;
    case 'battery':
      ctx.rect(-s * 0.5, -s * 0.7, s, s * 1.6);
      ctx.moveTo(-s * 0.2, -s * 0.9); ctx.lineTo(s * 0.2, -s * 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.rect(-s * 0.25, -s * 0.05, s * 0.5, s * 0.7);
      ctx.fill();
      break;
    case 'heartplus':
      heart(ctx, -s * 0.15, s * 0.1, s * 0.7, col);
      ctx.beginPath();
      ctx.moveTo(s * 0.7, -s * 0.95); ctx.lineTo(s * 0.7, -s * 0.25);
      ctx.moveTo(s * 0.35, -s * 0.6); ctx.lineTo(s * 1.05, -s * 0.6);
      ctx.stroke();
      break;
    case 'regen':
      ctx.arc(0, 0, s * 0.85, -Math.PI * 0.35, Math.PI * 1.45);
      ctx.stroke();
      poly(ctx, [s * 0.75, -s * 0.95, s * 0.85, -s * 0.35, s * 0.25, -s * 0.5]);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.35, 0, TAU);
      ctx.fill();
      break;
    case 'laststand':
      heart(ctx, 0, 0, s * 0.9, col);
      ctx.strokeStyle = HULL;
      ctx.beginPath();
      ctx.moveTo(-s * 0.05, -s * 0.55); ctx.lineTo(s * 0.2, -s * 0.15); ctx.lineTo(-s * 0.15, s * 0.15); ctx.lineTo(s * 0.05, s * 0.5);
      ctx.stroke();
      break;
    case 'clock':
      ctx.arc(0, s * 0.1, s * 0.8, 0, TAU);
      ctx.moveTo(0, s * 0.1); ctx.lineTo(0, -s * 0.4);
      ctx.moveTo(0, s * 0.1); ctx.lineTo(s * 0.35, s * 0.3);
      ctx.moveTo(-s * 0.2, -s * 0.95); ctx.lineTo(s * 0.2, -s * 0.95);
      ctx.stroke();
      break;
    case 'magnet':
      ctx.moveTo(-s * 0.6, -s * 0.9); ctx.lineTo(-s * 0.6, s * 0.1);
      ctx.arc(0, s * 0.1, s * 0.6, Math.PI, 0, true);
      ctx.lineTo(s * 0.6, -s * 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.85, -s * 0.55); ctx.lineTo(-s * 0.35, -s * 0.55);
      ctx.moveTo(s * 0.35, -s * 0.55); ctx.lineTo(s * 0.85, -s * 0.55);
      ctx.stroke();
      break;
    case 'scav':
      ctx.rect(-s * 0.8, -s * 0.2, s * 1.6, s * 1.1);
      ctx.moveTo(-s * 0.8, -s * 0.2); ctx.lineTo(-s * 0.5, -s * 0.6); ctx.lineTo(s * 0.5, -s * 0.6); ctx.lineTo(s * 0.8, -s * 0.2);
      ctx.moveTo(0, s * 0.05); ctx.lineTo(0, s * 0.65);
      ctx.moveTo(-s * 0.3, s * 0.35); ctx.lineTo(s * 0.3, s * 0.35);
      ctx.stroke();
      break;
    case 'buddy':
      ctx.arc(0, 0, s * 0.95, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      poly(ctx, [-s * 0.4, -s * 0.5, -s * 0.05, s * 0.35, -s * 0.75, s * 0.35]);
      ctx.fill();
      ctx.beginPath();
      poly(ctx, [s * 0.4, -s * 0.5, s * 0.75, s * 0.35, s * 0.05, s * 0.35]);
      ctx.fill();
      break;
    case 'cross':
      ctx.moveTo(-s * 0.85, s * 0.85); ctx.lineTo(s * 0.7, -s * 0.7);
      ctx.moveTo(s * 0.85, s * 0.85); ctx.lineTo(-s * 0.7, -s * 0.7);
      ctx.moveTo(s * 0.2, -s * 0.8); ctx.lineTo(s * 0.8, -s * 0.8); ctx.lineTo(s * 0.8, -s * 0.2);
      ctx.moveTo(-s * 0.2, -s * 0.8); ctx.lineTo(-s * 0.8, -s * 0.8); ctx.lineTo(-s * 0.8, -s * 0.2);
      ctx.stroke();
      break;
    case 'tether':
      ctx.arc(-s * 0.7, 0, s * 0.28, 0, TAU);
      ctx.moveTo(s * 0.98, 0);
      ctx.arc(s * 0.7, 0, s * 0.28, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.setLineDash([s * 0.22, s * 0.2]);
      ctx.moveTo(-s * 0.4, 0); ctx.lineTo(s * 0.4, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    case 'relay':
      ctx.arc(0, 0, s * 0.75, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.75, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
      poly(ctx, [s * 0.95, -s * 0.55, s * 0.55, -s * 0.05, s * 0.35, -s * 0.6]);
      ctx.fill();
      ctx.beginPath();
      poly(ctx, [-s * 0.95, s * 0.55, -s * 0.55, s * 0.05, -s * 0.35, s * 0.6]);
      ctx.fill();
      break;
    case 'blood':
      ctx.moveTo(0, -s);
      ctx.quadraticCurveTo(s * 0.75, s * 0.05, s * 0.6, s * 0.45);
      ctx.arc(0, s * 0.35, s * 0.6, 0.15, Math.PI - 0.15);
      ctx.quadraticCurveTo(-s * 0.75, s * 0.05, 0, -s);
      ctx.fill();
      break;
    case 'gauge':
      ctx.arc(0, s * 0.35, s * 0.85, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35); ctx.lineTo(s * 0.55, -s * 0.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, s * 0.35, s * 0.18, 0, TAU);
      ctx.fill();
      break;
    case 'dice':
      ctx.rect(-s * 0.8, -s * 0.8, s * 1.6, s * 1.6);
      ctx.stroke();
      ctx.beginPath();
      for (const [x, y] of [[-0.4, -0.4], [0, 0], [0.4, 0.4], [0.4, -0.4], [-0.4, 0.4]]) {
        ctx.moveTo(x * s + s * 0.14, y * s);
        ctx.arc(x * s, y * s, s * 0.14, 0, TAU);
      }
      ctx.fill();
      break;
    case 'glass':
      ctx.moveTo(-s * 0.6, -s * 0.9); ctx.lineTo(s * 0.6, -s * 0.9);
      ctx.lineTo(s * 0.2, s * 0.1); ctx.lineTo(s * 0.2, s * 0.6); ctx.lineTo(s * 0.55, s * 0.9);
      ctx.lineTo(-s * 0.55, s * 0.9); ctx.lineTo(-s * 0.2, s * 0.6); ctx.lineTo(-s * 0.2, s * 0.1);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.15, -s * 0.85); ctx.lineTo(s * 0.05, -s * 0.5); ctx.lineTo(-s * 0.1, -s * 0.3);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

export function drawPickup(ctx, kind) {
  const P = POWERUPS[kind];
  if (kind === 'heart') {
    heart(ctx, 0, 1, 10, P.color);
    heart(ctx, 0, 0.5, 5, '#ffd0de');
    return;
  }
  ctx.fillStyle = HULL;
  ctx.lineWidth = 2;
  if (P.cls === 'perm') {
    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.rect(-9, -9, 18, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd84a';
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = P.color;
    ctx.stroke();
  }
  glyph(ctx, kind, 6, P.color);
}
