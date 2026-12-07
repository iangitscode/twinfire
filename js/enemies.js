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
    name: 'Gnat', color: '#ff4060', r: 9, hp: 1, score: 10, cost: 1, minWave: 1, weight: 5, drop: 0.04, kamikaze: true,
    desc: 'Swarms straight at the nearest ship and explodes on contact. Weak alone, nasty in packs.',
    init(e, g) { e.spd = Math.min(135, 72 + g.wave * 3) * rand(0.9, 1.1); },
    update(e, g, dt) { homeIn(e, g, dt, 2.4); },
  },
  mite: {
    name: 'Mite', color: '#ff7a95', r: 6, hp: 1, score: 5, cost: 1, minWave: 99, weight: 0, drop: 0.02, kamikaze: true,
    desc: 'A Blob fragment. Small, fast and twitchy.',
    init(e) { e.spd = 120; },
    update(e, g, dt) { homeIn(e, g, dt, 3.6); },
  },
  spitter: {
    name: 'Spitter', color: '#ff4fd8', r: 12, hp: 3, score: 25, cost: 2, minWave: 2, weight: 3, drop: 0.1,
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
    name: 'Lancer', color: '#ffd23f', r: 11, hp: 3, score: 30, cost: 2, minWave: 3, weight: 3, drop: 0.12,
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
    name: 'Blob', color: '#6dff6d', r: 16, hp: 5, score: 30, cost: 3, minWave: 4, weight: 2, drop: 0.12,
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
    name: 'Pinwheel', color: '#a56bff', r: 15, hp: 7, score: 40, cost: 3, minWave: 6, weight: 2, drop: 0.15,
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
    name: 'Sower', color: '#d4ff3a', r: 13, hp: 5, score: 40, cost: 3, minWave: 7, weight: 2, drop: 0.15,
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
    name: 'Seer', color: '#ff2a2a', r: 12, hp: 4, score: 50, cost: 4, minWave: 8, weight: 1.5, drop: 0.18,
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
    name: 'Warden', color: '#ff3df0', r: 36, hp: 160, score: 500, cost: 99, minWave: 5, weight: 0, drop: 0, boss: true,
    desc: 'Boss of every fifth wave. Cycles through bullet rings, Gnat swarms, homing orbs (you can shoot those down) and aimed volleys. Gets faster below half health.',
    init(e, g) {
      const k = Math.max(0, Math.floor(g.wave / 5) - 1);
      e.hp = e.maxHp = 220 * (1 + 0.65 * k);
      e.ph = 'enter'; e.cd = 1.5; e.pat = 0; e.acts = [];
    },
    update(e, g, dt) {
      const cx = g.VW / 2, cy = g.VH / 2;
      e.rage = e.hp < e.maxHp / 2;
      e.ang += dt * (e.rage ? 1.2 : 0.6);
      if (e.ph === 'enter') {
        if (moveTo(e, cx, cy, 70, dt)) { e.ph = 'fight'; e.b = 0; }
        return;
      }
      e.b += dt;
      e.x = cx + Math.sin(e.b * 0.45) * g.VW * 0.22;
      e.y = cy + Math.sin(e.b * 0.31) * g.VH * 0.1;
      for (const a of e.acts) { a.d -= dt; if (a.d <= 0) a.fn(); }
      e.acts = e.acts.filter((a) => a.d > 0);
      e.cd -= dt;
      e.charge = clamp(1 - e.cd / 0.6, 0, 1);
      if (e.cd <= 0) {
        WARDEN_PATTERNS[e.pat % WARDEN_PATTERNS.length](e, g, e.rage);
        e.pat++;
        e.cd = e.rage ? 2.1 : 3.0;
      }
    },
  },
};

const WARDEN_PATTERNS = [
  (e, g, rage) => {
    for (let k = 0; k < 3; k++) e.acts.push({ d: k * 0.35, fn: () => g.ring(e.x, e.y, rage ? 18 : 14, 115, e.ang + k * 0.12) });
  },
  (e, g, rage) => {
    const n = rage ? 4 : 3;
    for (let k = 0; k < n && g.enemies.length < 22; k++) {
      const m = g.spawnAt('drone', e.x, e.y);
      m.ang = e.ang + (k * TAU) / n;
    }
  },
  (e, g, rage) => {
    const n = rage ? 6 : 4;
    for (let k = 0; k < n; k++) {
      const a = e.ang + (k * TAU) / n;
      g.eshot(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, a, 80, { homing: 1.5, hp: 2, r: 7, life: 7 });
    }
  },
  (e, g, rage) => {
    const volleys = rage ? 2 : 1;
    for (let v = 0; v < volleys; v++) {
      e.acts.push({
        d: v * 0.5,
        fn: () => {
          for (const s of g.ships) {
            const a = Math.atan2(s.y - e.y, s.x - e.x);
            for (let k = -2; k <= 2; k++) g.eshot(e.x, e.y, a + k * 0.2, 165);
          }
        },
      });
    }
  },
];

// Wave recipes. Edge 0/1 = the long sides between the players, 2/3 = the players' own ends.
export function buildWave(n) {
  const q = [];
  const edge = () => (Math.random() < 0.78 ? Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2));
  let at = 2.2;
  if (n % 5 === 0) {
    q.push({ type: 'warden', at: 2.4, edge: Math.floor(Math.random() * 2) });
    const escorts = 2 + Math.floor(n / 5) * 2;
    for (let i = 0; i < escorts; i++) q.push({ type: i % 3 === 2 && n >= 10 ? 'spitter' : 'drone', at: 6 + i * 2.2, edge: edge() });
    return q.sort((a, b) => a.at - b.at);
  }
  let budget = Math.round(5 + n * 3.2);
  const pool = Object.entries(TYPES).filter(([, t]) => t.weight && t.minWave <= n);
  // New arrivals show up first, so players meet them one at a time.
  for (const [k, t] of pool) {
    if (t.minWave === n) {
      for (let i = 0; i < 2; i++) { q.push({ type: k, at, edge: edge() }); at += 1.4; budget -= t.cost; }
    }
  }
  const gap = Math.max(0.5, 1 - n * 0.03);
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
