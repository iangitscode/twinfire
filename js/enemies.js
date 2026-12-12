import { rand, clamp, turnTo, pickWeighted, TAU } from './util.js';

const near = (g, e) => g.nearestShip(e.x, e.y);
const aimAt = (e, s) => Math.atan2(s.y - e.y, s.x - e.x);

function moveTo(e, tx, ty, spd, dt) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
  if (d <= spd * dt || d < 1) {
    e.x = tx;
    e.y = ty;
    return true;
  }
  e.x += (dx / d) * spd * dt;
  e.y += (dy / d) * spd * dt;
  return false;
}

function anchor(g, m) {
  return [rand(m, g.VW - m), rand(m, g.VH - m)];
}

function homeIn(e, g, dt, turn) {
  const s = near(g, e);
  if (s) e.ang = turnTo(e.ang, aimAt(e, s), turn * dt);
  e.ang += Math.sin(e.t * 5 + e.seed) * 0.9 * dt;
  e.x += Math.cos(e.ang) * e.spd * dt;
  e.y += Math.sin(e.ang) * e.spd * dt;
}

// Keeps e inside the arena; returns true if it had to push it back.
function keepIn(e, g) {
  const x = clamp(e.x, e.r, g.VW - e.r), y = clamp(e.y, e.r, g.VH - e.r);
  const hit = x !== e.x || y !== e.y;
  e.x = x;
  e.y = y;
  return hit;
}

export const TYPES = {
  drone: {
    name: 'Gnat', color: '#ff4060', r: 9, hp: 1, score: 10, cost: 1, minWave: 1, weight: 5, drop: 0.02, kamikaze: true,
    desc: 'Swarms straight at the nearest ship and explodes on contact. Weak alone, nasty in packs.',
    init(e, g) { e.spd = Math.min(135, 72 + g.wave * 3) * rand(0.9, 1.1); },
    update(e, g, dt) { homeIn(e, g, dt, 2.4); },
  },
  mite: {
    name: 'Mite', color: '#ff7a95', r: 6, hp: 1, score: 5, cost: 1, minWave: 99, weight: 0, drop: 0.01, kamikaze: true, minion: 'Hatches from Blobs and eggs',
    desc: 'A Blob fragment. Small, fast and twitchy.',
    init(e) { e.spd = 120; },
    update(e, g, dt) { homeIn(e, g, dt, 3.6); },
  },
  spitter: {
    name: 'Spitter', color: '#ff4fd8', r: 12, hp: 3, score: 25, cost: 2, minWave: 2, weight: 3, drop: 0.05,
    desc: 'Hovers at range and spits aimed shots. Its eye swells just before it fires.',
    init(e, g) { [e.ax, e.ay] = anchor(g, 50); e.cd = rand(1.4, 2.4); e.rt = rand(2, 4); },
    update(e, g, dt) {
      if (moveTo(e, e.ax, e.ay, 70, dt)) {
        e.rt -= dt;
        if (e.rt <= 0) { [e.ax, e.ay] = anchor(g, 50); e.rt = rand(2.5, 4.5); }
      }
      const s = near(g, e);
      if (s) e.ang = turnTo(e.ang, aimAt(e, s), 5 * dt);
      if (!g.inside(e)) return;
      e.cd -= dt;
      e.charge = clamp(1 - e.cd / 0.5, 0, 1);
      if (e.cd <= 0) {
        const sp = Math.min(230, 150 + g.wave * 4);
        if (g.wave >= 9) for (const da of [-0.2, 0, 0.2]) g.eshot(e.x, e.y, e.ang + da, sp);
        else g.eshot(e.x, e.y, e.ang, sp);
        e.cd = Math.max(1.4, 2.3 - g.wave * 0.04);
      }
    },
  },
  lancer: {
    name: 'Lancer', color: '#ffd23f', r: 11, hp: 3, score: 30, cost: 2, minWave: 3, weight: 3, drop: 0.06,
    desc: 'Flashes a dashed line at a ship, locks on, then charges along it. Step off the line.',
    init(e, g) { [e.ax, e.ay] = anchor(g, 60); e.ph = 'move'; e.pt = 0; },
    update(e, g, dt) {
      if (e.ph === 'move') {
        e.ang = Math.atan2(e.ay - e.y, e.ax - e.x);
        if (moveTo(e, e.ax, e.ay, 100, dt)) { e.ph = 'aim'; e.pt = 1.1; }
      } else if (e.ph === 'aim') {
        const s = near(g, e);
        if (s && e.pt > 0.3) e.ang = turnTo(e.ang, aimAt(e, s), 4 * dt);
        e.pt -= dt;
        if (e.pt <= 0) { e.ph = 'dash'; e.pt = 0.55; }
      } else if (e.ph === 'dash') {
        const sp = Math.min(520, 410 + g.wave * 6);
        e.x += Math.cos(e.ang) * sp * dt;
        e.y += Math.sin(e.ang) * sp * dt;
        e.pt -= dt;
        if (keepIn(e, g)) e.pt = 0;
        if (e.pt <= 0) { e.ph = 'rest'; e.pt = 0.6; }
      } else {
        e.pt -= dt;
        if (e.pt <= 0) { e.ph = 'aim'; e.pt = 1.0; }
      }
    },
  },
  blob: {
    name: 'Blob', color: '#6dff6d', r: 16, hp: 5, score: 30, cost: 3, minWave: 4, weight: 2, drop: 0.06,
    desc: 'Slow and tough. Pops into three Mites when destroyed.',
    init(e) { e.spd = 34; },
    update(e, g, dt) {
      const s = near(g, e);
      if (s) e.ang = turnTo(e.ang, aimAt(e, s), 1.2 * dt);
      e.x += Math.cos(e.ang) * e.spd * dt;
      e.y += Math.sin(e.ang) * e.spd * dt;
    },
    onDeath(e, g) {
      for (let k = 0; k < 3; k++) {
        const m = g.spawnAt('mite', e.x, e.y);
        m.ang = e.ang + (k * TAU) / 3;
      }
    },
  },
  pinwheel: {
    name: 'Pinwheel', color: '#a56bff', r: 15, hp: 7, score: 40, cost: 3, minWave: 6, weight: 2, drop: 0.075,
    desc: 'Parks itself and fires spinning rings of bullets. Its core glows before each ring. Slip through the gaps.',
    init(e, g) { [e.ax, e.ay] = anchor(g, 70); e.cd = 2; e.k = 0; },
    update(e, g, dt) {
      moveTo(e, e.ax, e.ay, 45, dt);
      e.ang += 1.3 * dt;
      if (!g.inside(e)) return;
      e.cd -= dt;
      e.charge = clamp(1 - e.cd / 0.5, 0, 1);
      if (e.cd <= 0) {
        const n = Math.min(14, 8 + Math.floor(g.wave / 4));
        g.ring(e.x, e.y, n, 105, e.ang + ((e.k++ % 2) * Math.PI) / n);
        e.cd = 2.8;
      }
    },
  },
  sower: {
    name: 'Sower', color: '#d4ff3a', r: 13, hp: 5, score: 40, cost: 3, minWave: 7, weight: 2, drop: 0.075,
    desc: 'Wanders around laying mines. A mine blows up after a few seconds, or sooner if a ship gets close. Shoot mines to defuse them.',
    init(e, g) { [e.ax, e.ay] = anchor(g, 40); e.cd = 1.5; },
    update(e, g, dt) {
      if (moveTo(e, e.ax, e.ay, 55, dt)) [e.ax, e.ay] = anchor(g, 40);
      e.ang += dt;
      if (!g.inside(e)) return;
      e.cd -= dt;
      if (e.cd <= 0) { g.mine(e.x, e.y); e.cd = 2.6; }
    },
  },
  seer: {
    name: 'Seer', color: '#ff2a2a', r: 12, hp: 4, score: 50, cost: 4, minWave: 8, weight: 1.5, drop: 0.09,
    desc: 'Hugs the walls and charges a laser. The red sight line tracks you, then freezes a moment before the beam fires.',
    init(e, g) { this.pick(e, g); e.ph = 'move'; e.pt = 0; },
    pick(e, g) {
      const side = Math.floor(Math.random() * 4), m = 24;
      if (side === 0) { e.ax = m; e.ay = rand(m, g.VH - m); }
      else if (side === 1) { e.ax = g.VW - m; e.ay = rand(m, g.VH - m); }
      else if (side === 2) { e.ax = rand(m, g.VW - m); e.ay = m; }
      else { e.ax = rand(m, g.VW - m); e.ay = g.VH - m; }
    },
    update(e, g, dt) {
      const s = near(g, e);
      if (e.ph === 'move') {
        if (s) e.ang = turnTo(e.ang, aimAt(e, s), 3 * dt);
        if (moveTo(e, e.ax, e.ay, 85, dt)) { e.ph = 'charge'; e.pt = 1.3; }
      } else if (e.ph === 'charge') {
        if (s && e.pt > 0.35) e.ang = turnTo(e.ang, aimAt(e, s), 3 * dt);
        e.pt -= dt;
        if (e.pt <= 0) { e.ph = 'fire'; e.pt = 0.35; g.sound('laser'); }
      } else if (e.ph === 'fire') {
        g.beam(e.x, e.y, e.ang, 5);
        e.pt -= dt;
        if (e.pt <= 0) { e.ph = 'cool'; e.pt = rand(2, 2.8); }
      } else {
        e.pt -= dt;
        if (e.pt <= 0) {
          if (Math.random() < 0.45) { this.pick(e, g); e.ph = 'move'; }
          else { e.ph = 'charge'; e.pt = 1.3; }
        }
      }
    },
  },
  warden: {
    name: 'Warden', color: '#ff3df0', r: 36, hp: 220, score: 500, cost: 99, minWave: 99, weight: 0, drop: 0, boss: true,
    desc: 'Cycles through bullet rings, Gnat swarms, homing orbs (you can shoot those down) and aimed volleys. Gets faster below half health.',
    init(e, g) {
      bossHp(e, g, 220);
      e.ph = 'enter'; e.cd = 1.5; e.pat = 0; e.acts = [];
    },
    update(e, g, dt) {
      const cx = g.VW / 2, cy = g.VH / 2;
      e.rage = e.hp < e.maxHp * rageAt(e);
      e.ang += dt * (e.rage ? 1.2 : 0.6);
      if (e.ph === 'enter') {
        if (moveTo(e, cx, cy, 70, dt)) { e.ph = 'fight'; e.b = 0; }
        return;
      }
      e.b += dt;
      e.x = cx + Math.sin(e.b * 0.45) * g.VW * 0.22;
      e.y = cy + Math.sin(e.b * 0.31) * g.VH * 0.1;
      runActs(e, dt);
      e.cd -= dt;
      e.charge = clamp(1 - e.cd / 0.6, 0, 1);
      if (e.cd <= 0) {
        WARDEN_PATTERNS[e.pat % WARDEN_PATTERNS.length](e, g, e.rage);
        e.pat++;
        e.cd = (e.rage ? 2.1 : 3.0) * pace(e);
      }
    },
  },

  brood: {
    name: 'Broodmother', color: '#9dff3d', r: 34, hp: 160, score: 600, cost: 99, minWave: 99, weight: 0, drop: 0, boss: true,
    desc: 'Guarded by four orbiting pods and shielded while any of them survive. Break the pods, then hit her before they regrow. Lays eggs that hatch into Mites and sprays slow spores.',
    init(e, g) {
      bossHp(e, g, 160);
      e.ph = 'enter'; e.cd = 2.5; e.pat = 0; e.orbit = 0; e.regrow = 0; e.pods = [];
      growPods(e, g);
    },
    update(e, g, dt) {
      e.rage = e.hp < e.maxHp * rageAt(e);
      e.orbit += dt * (e.rage ? 1.1 : 0.7) * (1 + 0.1 * e.fury);
      e.ang += dt * 0.3;
      e.pods = e.pods.filter((p) => !p.dead);
      e.shielded = e.pods.length > 0;
      if (!e.shielded) {
        e.regrow += dt;
        if (e.regrow > (e.rage ? 8 : 11) * pace(e)) { e.regrow = 0; growPods(e, g); }
      }
      if (e.ph === 'enter') {
        if (moveTo(e, g.VW / 2, g.VH / 2, 60, dt)) { e.ph = 'fight'; [e.ax, e.ay] = anchor(g, 110); }
        return;
      }
      if (moveTo(e, e.ax, e.ay, 26, dt)) [e.ax, e.ay] = anchor(g, 110);
      e.cd -= dt;
      e.charge = clamp(1 - e.cd / 0.6, 0, 1);
      if (e.cd <= 0) {
        BROOD_PATTERNS[e.pat % BROOD_PATTERNS.length](e, g, e.rage);
        e.pat++;
        e.cd = (e.rage ? 2.6 : 3.4) * pace(e);
      }
    },
  },
  pod: {
    name: 'Brood pod', color: '#9dff3d', r: 9, hp: 5, score: 20, cost: 99, minWave: 99, weight: 0, drop: 0.03, minion: 'Guards the Broodmother',
    desc: 'Orbits the Broodmother and spits at you. While any pod is alive she takes no damage.',
    init(e) { e.cd = rand(1.5, 3); },
    update(e, g, dt) {
      const m = e.mom;
      if (!m || m.dead) { g.kill(e, -1); return; }
      const a = m.orbit + (e.slot * TAU) / 4;
      e.x = m.x + Math.cos(a) * (m.r + 42);
      e.y = m.y + Math.sin(a) * (m.r + 42);
      e.ang = a;
      if (m.ph === 'enter') return;
      e.cd -= dt;
      if (e.cd <= 0) {
        const s = near(g, e);
        if (s) g.eshot(e.x, e.y, aimAt(e, s), 140 * zip(m));
        e.cd = rand(2.6, 3.6) * pace(m);
      }
    },
  },
  egg: {
    name: 'Egg', color: '#9dff3d', r: 8, hp: 3, score: 5, cost: 99, minWave: 99, weight: 0, drop: 0, minion: 'Laid by the Broodmother',
    desc: 'Hatches into three Mites after a few seconds. Pop it before it cracks.',
    init(e) { e.hatch = 3.2; },
    update(e, g, dt) {
      if (e.tx !== undefined) moveTo(e, e.tx, e.ty, 150, dt);
      e.hatch -= dt;
      e.charge = clamp(1 - e.hatch / 3.2, 0, 1);
      if (e.hatch <= 0) {
        for (let k = 0; k < 3; k++) g.spawnAt('mite', e.x, e.y).ang = (k * TAU) / 3;
        g.kill(e, -1);
      }
    },
  },

  gemini: {
    name: 'Gemini', color: '#ff5fa2', r: 24, hp: 130, score: 350, cost: 99, minWave: 99, weight: 0, drop: 0, boss: true,
    desc: 'Twin bosses circling the arena, joined by an energy beam that sweeps through the middle. Destroy one and the other revives it at half health after 6 seconds, so finish them close together.',
    init(e, g) {
      bossHp(e, g, 130);
      e.cd = rand(1.5, 2.5);
      const mate = g.enemies.find((o) => o.type === 'gemini' && !o.dead && !o.twin);
      if (mate) {
        e.twin = mate;
        mate.twin = e;
        e.pair = mate.pair;
        e.side = 1 - mate.side;
        e.color = mate.color === GEMINI_COLORS[0] ? GEMINI_COLORS[1] : GEMINI_COLORS[0];
      } else {
        e.pair = { a: rand(0, TAU), ph: 'idle', pt: 3, tick: -1 };
        e.side = 0;
        e.color = GEMINI_COLORS[0];
      }
    },
    update(e, g, dt) {
      const tw = e.twin && !e.twin.dead ? e.twin : null;
      e.rage = !tw || e.hp < e.maxHp * rageAt(e);
      e.ang += dt * (e.rage ? 2.4 : 1.2);
      // Revive a fallen twin if it isn't avenged in time.
      if (e.ghost) {
        e.ghost.t -= dt;
        if (e.ghost.t <= 0) {
          const n = g.spawnAt('gemini', e.ghost.x, e.ghost.y);
          n.fury = e.fury;
          n.hp = n.maxHp * 0.5;
          e.ghost = null;
          g.text(n.x, n.y, 'Revived!', n.color, 0, 1.4, 16);
          g.text(n.x, n.y, 'Revived!', n.color, 1, 1.4, 16);
          g.sound('wave');
        }
      }
      // The pair shares one clock; whichever twin updates first advances it.
      const P = e.pair;
      if (P.tick !== g.t) {
        P.tick = g.t;
        P.a += dt * (e.rage ? 0.55 : 0.35) * (1 + 0.1 * e.fury);
        P.pt -= dt;
        if (P.pt <= 0) {
          if (P.ph === 'idle') { P.ph = 'warn'; P.pt = 1.1; }
          else if (P.ph === 'warn') { P.ph = 'on'; P.pt = 3.2; g.sound('laser'); }
          else { P.ph = 'idle'; P.pt = 2.8 * pace(e); }
        }
      }
      const a = P.a + e.side * Math.PI;
      moveTo(e, g.VW / 2 + Math.cos(a) * g.VW * 0.34, g.VH / 2 + Math.sin(a) * g.VH * 0.32, 150, dt);
      if (tw && P.ph === 'on' && e.side === 0) g.beamSeg(e.x, e.y, tw.x, tw.y, 5);
      if (!g.inside(e)) return;
      e.cd -= dt;
      e.charge = clamp(1 - e.cd / 0.4, 0, 1);
      if (e.cd <= 0) {
        if (tw) {
          const s = near(g, e);
          const w = 1 + more(e, 0.5, 2);
          if (s) for (let k = -w; k <= w; k++) g.eshot(e.x, e.y, aimAt(e, s) + k * 0.18, 150 * zip(e));
          e.cd = (e.rage ? 1.5 : 2.2) * pace(e);
        } else {
          g.ring(e.x, e.y, 12 + 2 * more(e), 120 * zip(e), e.ang);
          e.cd = 1.3 * pace(e);
        }
      }
    },
    onDeath(e, g) {
      const tw = e.twin;
      if (tw && !tw.dead) {
        tw.twin = null;
        tw.ghost = { x: e.x, y: e.y, t: 6, max: 6 };
        g.text(tw.x, tw.y, 'Kill the other twin!', '#ffffff', 0, 1.8, 15);
        g.text(tw.x, tw.y, 'Kill the other twin!', '#ffffff', 1, 1.8, 15);
      }
    },
  },

  overseer: {
    name: 'Overseer', color: '#e8e8ff', r: 38, hp: 260, score: 800, cost: 99, minWave: 99, weight: 0, drop: 0, boss: true,
    desc: 'A giant eye that sweeps the arena with laser beams. Dashed lines show where the beams will start; circle away from the sweep or dash through it. Also summons Seers and fires bullet rings with one gap.',
    init(e, g) {
      bossHp(e, g, 260);
      e.ph = 'enter'; e.cd = 2; e.pat = 0; e.acts = []; e.beams = null;
    },
    update(e, g, dt) {
      const cx = g.VW / 2, cy = g.VH / 2;
      e.rage = e.hp < e.maxHp * rageAt(e);
      if (e.ph === 'enter') {
        if (moveTo(e, cx, cy, 60, dt)) { e.ph = 'fight'; e.b = 0; }
        return;
      }
      e.b += dt;
      e.x = cx + Math.sin(e.b * 0.3) * g.VW * 0.12;
      e.y = cy + Math.cos(e.b * 0.23) * g.VH * 0.06;
      runActs(e, dt);
      const B = e.beams;
      if (B) {
        B.t += dt;
        if (B.t >= B.warn) {
          B.off += B.spin * dt;
          for (let k = 0; k < B.n; k++) g.beam(e.x, e.y, B.base + B.off + (k * TAU) / B.n, 6);
        }
        if (B.t >= B.warn + B.dur) e.beams = null;
        return;
      }
      const s = near(g, e);
      if (s) e.ang = turnTo(e.ang, aimAt(e, s), 2.5 * dt);
      e.cd -= dt;
      e.charge = clamp(1 - e.cd / 0.6, 0, 1);
      if (e.cd <= 0) {
        OVERSEER_PATTERNS[e.pat % OVERSEER_PATTERNS.length](e, g, e.rage);
        e.pat++;
        e.cd = (e.rage ? 2.0 : 2.8) * pace(e);
      }
    },
  },
};

const GEMINI_COLORS = ['#ff5fa2', '#8a8cff'];

// The nth boss fight (waves 5, 10, 15…) gets n× base health and a fury level
// of n-1 that makes its attacks come faster, with more and quicker bullets.
function bossHp(e, g, base) {
  const n = Math.max(1, Math.floor(g.wave / 5));
  e.hp = e.maxHp = base * n;
  e.fury = n - 1;
}
// Attack cooldown multiplier: about 18% shorter per fury level, never below 40%.
const pace = (e) => Math.max(0.4, 1 / (1 + 0.22 * (e.fury || 0)));
// Bullet speed multiplier.
const zip = (e) => 1 + 0.07 * Math.min(e.fury || 0, 6);
// Extra bullets/minions per attack, capped so late loops stay readable.
const more = (e, per = 1, cap = 4) => Math.min(cap, Math.floor((e.fury || 0) * per));
// Rage (the "below half health" phase) starts earlier as fury rises, up to 80%.
const rageAt = (e) => Math.min(0.8, 0.5 + 0.1 * (e.fury || 0));

function runActs(e, dt) {
  for (const a of e.acts) { a.d -= dt; if (a.d <= 0) a.fn(); }
  e.acts = e.acts.filter((a) => a.d > 0);
}

function growPods(e, g) {
  for (let k = 0; k < 4; k++) {
    const p = g.spawnAt('pod', e.x, e.y);
    p.mom = e;
    p.slot = k;
    e.pods.push(p);
  }
}

const BROOD_PATTERNS = [
  (e, g, rage) => {
    const n = (rage ? 3 : 2) + more(e, 0.5, 2);
    for (let k = 0; k < n && g.enemies.length < 34; k++) {
      const a = rand(0, TAU), d = rand(70, 120);
      const egg = g.spawnAt('egg', e.x, e.y);
      egg.tx = clamp(e.x + Math.cos(a) * d, 20, g.VW - 20);
      egg.ty = clamp(e.y + Math.sin(a) * d, 20, g.VH - 20);
    }
  },
  (e, g, rage) => {
    for (const s of g.ships) {
      const a = Math.atan2(s.y - e.y, s.x - e.x);
      const spread = (rage ? 4 : 3) + more(e, 0.5, 2);
      for (let k = -spread; k <= spread; k++) g.eshot(e.x, e.y, a + k * 0.16, (90 + Math.abs(k) * 8) * zip(e), { r: 5.5 });
    }
  },
];

const OVERSEER_PATTERNS = [
  (e, g, rage) => {
    e.beams = { n: (rage ? 3 : 2) + more(e, 0.34, 2), base: e.ang + Math.PI / 2, off: 0, spin: (Math.random() < 0.5 ? -1 : 1) * (rage ? 0.95 : 0.75) * (1 + 0.08 * e.fury), t: 0, warn: 1.2, dur: 2.6 };
  },
  (e, g, rage) => {
    const rings = (rage ? 2 : 1) + more(e, 0.5, 2);
    for (let r = 0; r < rings; r++) {
      e.acts.push({
        d: r * 0.55,
        fn: () => {
          const n = 28, gap = Math.floor(Math.random() * n);
          for (let k = 0; k < n; k++) {
            const off = (k - gap + n) % n;
            if (off <= 2 || off >= n - 2) continue;
            g.eshot(e.x, e.y, (k * TAU) / n, 110 * zip(e));
          }
        },
      });
    }
  },
  (e, g) => {
    const seers = g.enemies.filter((o) => o.type === 'seer' && !o.dead).length;
    for (let k = seers; k < 2 + more(e, 0.5, 2); k++) g.spawn('seer');
  },
  (e, g, rage) => {
    e.beams = { n: (rage ? 4 : 3) + more(e, 0.34, 2), base: rand(0, TAU), off: 0, spin: (Math.random() < 0.5 ? -1 : 1) * 0.6 * (1 + 0.08 * e.fury), t: 0, warn: 1.3, dur: 2.4 };
  },
  (e, g, rage) => {
    const volleys = (rage ? 4 : 3) + more(e);
    for (let v = 0; v < volleys; v++) {
      e.acts.push({ d: v * 0.25, fn: () => { for (const s of g.ships) g.eshot(e.x, e.y, Math.atan2(s.y - e.y, s.x - e.x), 230 * zip(e)); } });
    }
  },
];

const WARDEN_PATTERNS = [
  (e, g, rage) => {
    const waves = 3 + more(e, 0.5, 2);
    for (let k = 0; k < waves; k++) e.acts.push({ d: k * 0.35, fn: () => g.ring(e.x, e.y, (rage ? 18 : 14) + 2 * more(e), 115 * zip(e), e.ang + k * 0.12) });
  },
  (e, g, rage) => {
    const n = (rage ? 4 : 3) + more(e);
    for (let k = 0; k < n && g.enemies.length < 32; k++) {
      const m = g.spawnAt('drone', e.x, e.y);
      m.ang = e.ang + (k * TAU) / n;
    }
  },
  (e, g, rage) => {
    const n = (rage ? 6 : 4) + more(e);
    for (let k = 0; k < n; k++) {
      const a = e.ang + (k * TAU) / n;
      g.eshot(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, a, 80 * zip(e), { homing: 1.5 + 0.15 * more(e), hp: 2, r: 7, life: 7 });
    }
  },
  (e, g, rage) => {
    const volleys = (rage ? 2 : 1) + more(e, 0.5, 2);
    for (let v = 0; v < volleys; v++) {
      e.acts.push({
        d: v * 0.5,
        fn: () => {
          for (const s of g.ships) {
            const a = Math.atan2(s.y - e.y, s.x - e.x);
            for (let k = -2; k <= 2; k++) g.eshot(e.x, e.y, a + k * 0.2, 165 * zip(e));
          }
        },
      });
    }
  },
];

// Bosses take turns on every fifth wave, then the cycle repeats tougher.
export const BOSS_ORDER = ['warden', 'brood', 'gemini', 'overseer'];
export const bossFor = (n) => BOSS_ORDER[(Math.floor(n / 5) - 1) % BOSS_ORDER.length];

// Wave recipes. Edge 0/1 = the long sides between the players, 2/3 = the players' own ends.
// Difficulty knobs. DENSITY scales how many enemies each wave holds;
// spawn gaps shrink by the same factor so waves get busier, not longer.
export const DENSITY = 2;

// Past wave LATE_WAVE, enemy count and health grow by a few percent per wave,
// compounding: about 1.3x/1.2x by wave 25, 1.8x/1.5x by 30, 3.2x/2.4x by 40.
export const LATE_WAVE = 20;
export const lateCount = (n) => 1.06 ** Math.max(0, n - LATE_WAVE);
export const lateHp = (n) => 1.045 ** Math.max(0, n - LATE_WAVE);

// scale (solo games) shrinks the enemy count; pacing between spawns stays the same.
export function buildWave(n, scale = 1) {
  const q = [];
  const edge = () => (Math.random() < 0.78 ? Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2));
  let at = 2.2;
  if (n % 5 === 0) {
    const boss = bossFor(n), side = Math.floor(Math.random() * 2);
    q.push({ type: boss, at: 2.4, edge: side });
    if (boss === 'gemini') q.push({ type: boss, at: 2.4, edge: 1 - side });
    // Bosses that summon their own minions get fewer escorts.
    const summons = boss === 'brood' || boss === 'overseer';
    const escorts = Math.round(lateCount(n) * scale * DENSITY * ((summons ? 1 : 2) + Math.floor(n / 5) * (summons ? 1 : 2)));
    for (let i = 0; i < escorts; i++) q.push({ type: i % 3 === 2 && n >= 10 ? 'spitter' : 'drone', at: 6 + (i * 2.2) / DENSITY, edge: edge() });
    return q.sort((a, b) => a.at - b.at);
  }
  let budget = Math.round((5 + n * 3.2) * DENSITY * scale * lateCount(n));
  const pool = Object.entries(TYPES).filter(([, t]) => t.weight && t.minWave <= n);
  // New arrivals show up first, so players meet them one at a time.
  for (const [k, t] of pool) {
    if (t.minWave === n) {
      for (let i = 0; i < 2; i++) { q.push({ type: k, at, edge: edge() }); at += 1.4; budget -= t.cost; }
    }
  }
  const gap = Math.max(0.5, 1 - n * 0.03) / DENSITY;
  while (budget > 0) {
    let k = pickWeighted(pool.map(([key, t]) => [key, t.weight]));
    if (TYPES[k].cost > budget) k = 'drone';
    if (k === 'drone') {
      const size = Math.min(budget, 2 + Math.floor(Math.random() * 3));
      const ed = edge(), along = rand(0.2, 0.8);
      for (let i = 0; i < size; i++) q.push({ type: 'drone', at: at + i * 0.15, edge: ed, along: along + (i - size / 2) * 0.06 });
      budget -= size;
    } else {
      q.push({ type: k, at, edge: edge() });
      budget -= TYPES[k].cost;
    }
    at += rand(0.6, 1.6) * gap;
  }
  return q.sort((a, b) => a.at - b.at);
}
