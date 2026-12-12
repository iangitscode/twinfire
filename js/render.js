import { PCOL, ESHOT, DRAW, glowSprite, drawShip, drawPickup, glyph, heart } from './sprites.js';
import { TYPES } from './enemies.js';
import { POWERUPS, TEMP_KINDS, PERM_KINDS } from './powerups.js';
import { DASH_CD, NOVA_CD } from './game.js';
import { setFrame } from './layout.js';
import { TAU, rgba } from './util.js';

export const FONT = '"Chakra Petch", system-ui, sans-serif';

export function buildBackground(L) {
  const w = Math.max(1, Math.round(L.pf.w * L.dpr)), h = Math.max(1, Math.round(L.pf.h * L.dpr));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#060918';
  g.fillRect(0, 0, w, h);
  const blob = (x, y, r, col) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  };
  const f = L.frames[0], half = Math.max(w, h) / 2;
  blob(w / 2 + f.vx * half, h / 2 + f.vy * half, half * 0.95, 'rgba(61,232,255,0.11)');
  blob(w / 2 - f.vx * half, h / 2 - f.vy * half, half * 0.95, 'rgba(255,154,61,0.10)');
  blob(w * 0.7, h * 0.4, Math.min(w, h) * 0.7, 'rgba(130,70,220,0.10)');
  blob(w * 0.25, h * 0.65, Math.min(w, h) * 0.5, 'rgba(255,61,140,0.05)');
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (w * h) / 4500; i++) {
    g.globalAlpha = 0.15 + rnd() * 0.5;
    g.fillStyle = rnd() < 0.15 ? '#ffd9b0' : rnd() < 0.3 ? '#b9e8ff' : '#ffffff';
    const s = (0.5 + rnd() * 1.1) * L.dpr;
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
  g.globalAlpha = 1;
  L.bg = c;
  L.stars = Array.from({ length: 50 }, () => ({ x: rnd() * L.pf.w, y: rnd() * L.pf.h, s: 1 + rnd() * 1.4, sp: 0.5 + rnd() * 2, ph: rnd() * 6 }));
}

export function render(ctx, g, L, input, hud) {
  const { dpr, W, H, pf, S } = L;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#050816';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pf.x, pf.y, pf.w, pf.h);
  ctx.clip();
  ctx.drawImage(L.bg, pf.x, pf.y, pf.w, pf.h);
  ctx.fillStyle = '#ffffff';
  for (const s of L.stars) {
    ctx.globalAlpha = 0.15 + 0.6 * Math.sin(g.t * s.sp + s.ph) ** 2;
    ctx.fillRect(pf.x + s.x, pf.y + s.y, s.s, s.s);
  }
  ctx.globalAlpha = 1;
  const sh = g.shake;
  const ox = sh ? (Math.random() - 0.5) * sh : 0, oy = sh ? (Math.random() - 0.5) * sh : 0;
  ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * (pf.x + ox), dpr * (pf.y + oy));
  drawWorld(ctx, g);
  ctx.restore();

  drawTexts(ctx, g, L);
  for (let i = 0; i < (L.solo ? 1 : 2); i++) drawFooter(ctx, g, L, input, i, hud);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawWorld(ctx, g) {
  // Mines and their blast radius
  for (const m of g.mines) {
    const hot = m.left < 1.2;
    ctx.strokeStyle = '#d4ff3a';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = hot ? 0.5 : 0.14;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.R, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    if (hot) {
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#d4ff3a';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.R * (1 - m.left / 1.2), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const blink = Math.sin(g.t * (hot ? 40 : 8)) > 0;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 6, 0, TAU);
    ctx.fillStyle = blink ? '#d4ff3a' : '#3a4716';
    ctx.fill();
    ctx.stroke();
  }

  // Pickups
  for (const p of g.pickups) {
    if (p.life - p.t < 3 && Math.sin(p.t * 18) > 0) continue;
    const c = POWERUPS[p.kind].color;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 + 0.3 * Math.sin(p.t * 5);
    ctx.drawImage(glowSprite(c), -24, -24, 48, 48);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.scale(1.15, 1.15);
    drawPickup(ctx, p.kind);
    ctx.restore();
  }

  // Soul Tether: a faint permanent link
  if (g.m.tether && g.link <= 0) {
    const [a, b] = g.ships;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.28 + 0.12 * Math.sin(g.t * 6);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -g.t * 40;
    line(ctx, a.x, a.y, b.x, b.y);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // Chain Spark zaps
  if (g.zaps.length) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#9fe8ff';
    for (const z of g.zaps) {
      ctx.globalAlpha = Math.min(1, z.t / 0.1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(z.x, z.y);
      for (let k = 1; k < 5; k++) {
        const t = k / 5;
        ctx.lineTo(z.x + (z.x2 - z.x) * t + (Math.random() - 0.5) * 12, z.y + (z.y2 - z.y) * t + (Math.random() - 0.5) * 12);
      }
      ctx.lineTo(z.x2, z.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // Link beam
  if (g.link > 0) {
    const [a, b] = g.ships;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d, ny = dx / d;
    const fade = Math.min(1, g.link / 1.5);
    const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    grad.addColorStop(0, PCOL[0]);
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(1, PCOL[1]);
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, col, al] of [[10, grad, 0.25], [3, grad, 0.9], [1.2, '#ffffff', 1]]) {
      ctx.globalAlpha = al * fade * (g.link < 1.5 && Math.sin(g.t * 30) > 0 ? 0.4 : 1);
      ctx.lineWidth = w;
      ctx.strokeStyle = col;
      ctx.beginPath();
      const n = 14;
      for (let k = 0; k <= n; k++) {
        const t = k / n, j = k === 0 || k === n ? 0 : (Math.random() - 0.5) * 7;
        const x = a.x + dx * t + nx * j, y = a.y + dy * t + ny * j;
        k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // Enemies, with their attack telegraphs underneath
  for (const e of g.enemies) {
    if (e.dead) continue;
    const T = TYPES[e.type];
    if (e.type === 'lancer' && e.ph === 'aim') {
      const lock = e.pt < 0.3;
      ctx.strokeStyle = T.color;
      ctx.globalAlpha = lock ? (Math.sin(g.t * 40) > 0 ? 0.9 : 0.35) : 0.3;
      ctx.lineWidth = lock ? 3 : 1.5;
      ctx.setLineDash([8, 6]);
      line(ctx, e.x, e.y, e.x + Math.cos(e.ang) * 250, e.y + Math.sin(e.ang) * 250);
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    if (e.type === 'seer' && (e.ph === 'charge' || e.ph === 'fire')) {
      const x2 = e.x + Math.cos(e.ang) * 1500, y2 = e.y + Math.sin(e.ang) * 1500;
      if (e.ph === 'charge') {
        const k = 1 - e.pt / 1.3, lock = e.pt < 0.35;
        ctx.strokeStyle = '#ff2a2a';
        ctx.globalAlpha = lock ? (Math.sin(g.t * 50) > 0 ? 0.95 : 0.4) : 0.15 + 0.45 * k;
        ctx.lineWidth = lock ? 2.5 : 1;
        line(ctx, e.x, e.y, x2, y2);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        for (const [w, col] of [[18, 'rgba(255,42,42,0.3)'], [8, '#ff5a5a'], [3, '#ffffff']]) {
          ctx.strokeStyle = col;
          ctx.lineWidth = w;
          line(ctx, e.x, e.y, x2, y2);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    }
    const col = e.color || T.color;
    drawBossFx(ctx, g, e, col);
    ctx.save();
    ctx.translate(e.x, e.y);
    DRAW[e.type](ctx, e, col, e.flash > 0);
    ctx.restore();
    if (T.boss) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 12, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 12, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, e.hp / e.maxHp));
      ctx.stroke();
    }
  }

  // Enemy bullets
  ctx.globalCompositeOperation = 'lighter';
  const eg = glowSprite(ESHOT), hg = glowSprite('#ff6bff');
  for (const b of g.eshots) {
    const r = b.r * 3.4;
    ctx.drawImage(b.hp ? hg : eg, b.x - r, b.y - r, r * 2, r * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const b of g.eshots) {
    ctx.fillStyle = b.hp ? '#ffd6ff' : '#ffe2ea';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 0.6, 0, TAU);
    ctx.fill();
    if (b.hp) {
      ctx.strokeStyle = '#ff6bff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 2, g.t * 6, g.t * 6 + 4);
      ctx.stroke();
    }
  }

  // Player shots
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    const gs = glowSprite(PCOL[i]);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const s of g.shots) {
      if (s.o !== i) continue;
      ctx.drawImage(gs, s.x - 9, s.y - 9, 18, 18);
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.012, s.y - s.vy * 0.012);
    }
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';

  // Ships
  for (const s of g.ships) {
    const col = PCOL[s.i];
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 20, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Active timed buffs orbit the ship as little dots
    let k = 0;
    for (const kind of TEMP_KINDS) {
      if (s.temp[kind] <= 0 || kind === 'shield') continue;
      const a = g.t * 2.5 + k++ * 2.1;
      ctx.fillStyle = POWERUPS[kind].color;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 20, 2.6, 0, TAU);
      ctx.fill();
    }
    // While invulnerable after a hit the ship flickers between faint and solid.
    const blink = s.inv > 0 && s.dashT <= 0 && Math.sin(g.t * 44) > 0;
    if (!blink) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glowSprite(col), s.x - 26, s.y - 26, 52, 52);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = blink ? 0.3 : 1;
    ctx.save();
    ctx.translate(s.x, s.y);
    drawShip(ctx, col, s.ang, s.dashT > 0 ? 1 : s.thrust);
    ctx.restore();
    ctx.globalAlpha = 1;
    if (s.temp.shield > 0) {
      ctx.strokeStyle = POWERUPS.shield.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = s.temp.shield < 2 && Math.sin(g.t * 20) > 0 ? 0.3 : 0.8;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 17, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Novas
  for (const n of g.novas) {
    const k = n.r / n.max;
    ctx.strokeStyle = PCOL[n.i];
    ctx.globalAlpha = 1 - k;
    ctx.lineWidth = 6 * (1 - k) + 1;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = PCOL[n.i];
    ctx.globalAlpha = 0.12 * (1 - k);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Particles
  ctx.globalCompositeOperation = 'lighter';
  for (const p of g.parts) {
    ctx.globalAlpha = p.life / p.max;
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function laser(ctx, x1, y1, x2, y2, core, glow) {
  ctx.globalCompositeOperation = 'lighter';
  for (const [w, c] of [[18, glow], [8, core], [3, '#ffffff']]) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    line(ctx, x1, y1, x2, y2);
  }
  ctx.globalCompositeOperation = 'source-over';
}

// Boss-specific telegraphs and effects, drawn under the boss sprite.
function drawBossFx(ctx, g, e, col) {
  if (e.type === 'gemini') {
    const tw = e.twin;
    if (tw && !tw.dead && e.side === 0 && e.pair.ph !== 'idle') {
      if (e.pair.ph === 'warn') {
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = Math.sin(g.t * 30) > 0 ? 0.7 : 0.25;
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        line(ctx, e.x, e.y, tw.x, tw.y);
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      } else {
        laser(ctx, e.x, e.y, tw.x, tw.y, col, 'rgba(160,120,255,0.3)');
      }
    }
    if (e.ghost) {
      const k = e.ghost.t / e.ghost.max;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(e.ghost.x, e.ghost.y, 24, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.ghost.x, e.ghost.y, 24, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  if (e.type === 'overseer' && e.beams) {
    const B = e.beams, firing = B.t >= B.warn;
    for (let k = 0; k < B.n; k++) {
      const a = B.base + B.off + (k * TAU) / B.n;
      const x2 = e.x + Math.cos(a) * 1500, y2 = e.y + Math.sin(a) * 1500;
      if (firing) {
        laser(ctx, e.x, e.y, x2, y2, '#ff5a5a', 'rgba(255,42,42,0.3)');
      } else {
        ctx.strokeStyle = '#ff3a3a';
        ctx.globalAlpha = 0.25 + 0.6 * (B.t / B.warn) * (Math.sin(g.t * 30) > 0 ? 1 : 0.5);
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        line(ctx, e.x, e.y, x2, y2);
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }
  }
  if (e.type === 'brood') {
    for (const p of e.pods) {
      if (p.dead) continue;
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 1.5;
      line(ctx, e.x, e.y, p.x, p.y);
      ctx.globalAlpha = 1;
    }
  }
}

// Text drawn upright for player i, centred on screen point (sx, sy).
function faceText(ctx, L, i, sx, sy, str, size, color, alpha, dy = 0, weight = 700) {
  const f = L.frames[i], d = L.dpr;
  ctx.setTransform(d * f.ux, d * f.uy, d * f.vx, d * f.vy, d * sx, d * sy);
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(5,8,22,0.85)';
  ctx.strokeText(str, 0, dy);
  ctx.fillStyle = color;
  ctx.fillText(str, 0, dy);
  ctx.globalAlpha = 1;
}

function drawTexts(ctx, g, L) {
  const { pf, S } = L;
  for (const t of g.texts) {
    const a = Math.min(1, (t.life - t.t) / 0.3);
    faceText(ctx, L, t.face, pf.x + t.x * S, pf.y + t.y * S, t.str, t.size, t.c, a, -18);
  }
  const b = g.banner;
  if (b && b.title) {
    const a = Math.min(1, b.t / 0.3, (b.life - b.t) / 0.4);
    const cx = pf.x + pf.w / 2, cy = pf.y + pf.h / 2;
    const reach = (L.land ? pf.w : pf.h) * 0.2;
    for (let i = 0; i < (L.solo ? 1 : 2); i++) {
      const f = L.frames[i];
      const x = cx + f.vx * reach, y = cy + f.vy * reach;
      faceText(ctx, L, i, x, y, b.title, 34, '#ffffff', a, -10);
      if (b.sub) faceText(ctx, L, i, x, y, b.sub, 15, PCOL[i], a, 20, 600);
      if (b.bonus) faceText(ctx, L, i, x, y, b.bonus, 14, '#ffd84a', a, -42, 600);
    }
  }
  ctx.globalAlpha = 1;
}

function drawFooter(ctx, g, L, input, i, hud) {
  const f = L.frames[i], col = PCOL[i], s = g.ships[i];
  setFrame(ctx, f, L.dpr);
  const gr = ctx.createLinearGradient(0, 0, 0, f.Lh);
  gr.addColorStop(0, '#0f1838');
  gr.addColorStop(1, '#060a1a');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, f.Lw, f.Lh);
  ctx.fillStyle = col;
  ctx.fillRect(0, 0, f.Lw, 2);
  if (!hud) return;

  // Shared status strip: lives and score on the left, wave and pause on the
  // right; the ability buttons take the middle.
  ctx.textBaseline = 'middle';
  heart(ctx, 17, 15, 6.5, '#ff5d8f');
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = '#e8eeff';
  ctx.textAlign = 'left';
  ctx.fillText('×' + g.lives, 28, 16);
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText(g.score.toLocaleString(), 54, 16);
  ctx.textAlign = 'right';
  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = '#8a96c0';
  ctx.fillText('Wave ' + g.wave, f.Lw - 42, 16);
  ctx.fillRect(f.pause.x - 5, f.pause.y - 6, 3.5, 12);
  ctx.fillRect(f.pause.x + 1.5, f.pause.y - 6, 3.5, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fillRect(0, f.hud, f.Lw, 1);

  // Joystick
  const st = input.sticks[i], active = st.id !== null;
  const bx = active ? st.ox : f.jxs[input.side[i]], by = active ? st.oy : f.jy;
  ctx.beginPath();
  ctx.arc(bx, by, f.jr, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = col;
  ctx.globalAlpha = active ? 0.6 : 0.28;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(bx + st.x * f.jr, by + st.y * f.jr, f.jr * 0.44, 0, TAU);
  ctx.fillStyle = col;
  ctx.globalAlpha = active ? 0.9 : 0.4;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Ability buttons with cooldown sweep
  for (const b of f.buttons) {
    const cd = b.key === 'dash' ? s.dashCd : s.novaCd;
    const max = b.key === 'dash' ? s.dashMax || DASH_CD : s.novaMax || NOVA_CD;
    const ready = cd <= 0;
    const pressed = input.press[i][b.key] || 0;
    // Dark backing so the button reads clearly where it overlaps the playfield.
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fillStyle = 'rgba(8, 13, 32, 0.8)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * (1 - pressed * 0.3), 0, TAU);
    ctx.fillStyle = ready ? rgba(col, 0.18 + pressed) : 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = ready ? col : 'rgba(255,255,255,0.14)';
    ctx.stroke();
    if (ready) {
      glyphAt(ctx, b.key, b.x, b.y, b.r * 0.5, col);
    } else {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - cd / max));
      ctx.strokeStyle = rgba(col, 0.7);
      ctx.stroke();
      ctx.font = `700 ${Math.round(b.r * 0.6)}px ${FONT}`;
      ctx.fillStyle = '#c6cff0';
      ctx.textAlign = 'center';
      ctx.fillText(Math.ceil(cd), b.x, b.y + 1);
    }
    if (b.y + b.r + 16 < f.Lh - f.inset + 4) {
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = ready ? '#c6cff0' : '#5d6890';
      ctx.textAlign = 'center';
      ctx.fillText(b.key === 'dash' ? 'Dash' : 'Nova', b.x, b.y + b.r + 10);
    }
  }

  // Buff row: timed buffs with a draining ring, permanent upgrades with their level
  let x = f.Lw - 26;
  const y = f.hud + 14;
  const stop = f.buttons[1].x + f.buttons[1].r + 14; // don't run under the Nova button
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = 'left';
  for (const k of PERM_KINDS) {
    if (!s.perm[k] || x < stop) continue;
    glyphAt(ctx, k, x - 4, y, 6, POWERUPS[k].color);
    ctx.fillStyle = '#e8eeff';
    ctx.fillText(s.perm[k], x + 4, y + 2);
    x -= 26;
  }
  for (const k of TEMP_KINDS) {
    const left = s.temp[k];
    if (left <= 0 || x < stop) continue;
    const P = POWERUPS[k];
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(P.color, 0.25);
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = P.color;
    ctx.beginPath();
    ctx.arc(x, y, 9, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, left / P.dur));
    ctx.stroke();
    glyphAt(ctx, k, x, y, 5, P.color);
    x -= 26;
  }
  if (g.link > 0 && x >= stop) {
    glyphAt(ctx, 'link', x, y, 7, '#ffffff');
  }
}

function glyphAt(ctx, kind, x, y, s, col) {
  ctx.save();
  ctx.translate(x, y);
  glyph(ctx, kind, s, col);
  ctx.restore();
}
