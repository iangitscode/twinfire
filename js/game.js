// Game simulation. World units: the short side of the arena is 400 units.
import { TYPES, DENSITY, buildWave, bossFor, lateCount, lateHp } from './enemies.js';
import { POWERUPS, PERM_KINDS } from './powerups.js';
import { PCOL } from './sprites.js';
import { shipMods, teamMods, dealHands, applyCard } from './cards.js';
import { sfx, buzz } from './audio.js';
import { rand, clamp, turnTo, segDist, pickWeighted, TAU } from './util.js';

export const DASH_CD = 5;
export const NOVA_CD = 16;
export const START_LIVES = 5;
export const MAX_LIVES = 9;
// Solo games get this share of the enemies a two-player wave would have.
export const SOLO_ENEMIES = 0.55;

export class Game {
  constructor() {
    this.VW = 400;
    this.VH = 600;
    this.dirs = [{ u: [1, 0], v: [0, 1] }, { u: [-1, 0], v: [0, -1] }];
    this.onEnd = null;
    this.onDraft = null;
    this.solo = false;
    this.reset(true);
  }

  // Called on resize: rescale everything so it keeps its relative spot.
  setWorld(VW, VH, dirs) {
    const sx = VW / this.VW, sy = VH / this.VH;
    this.dirs = dirs;
    if (Math.abs(sx - 1) > 1e-3 || Math.abs(sy - 1) > 1e-3) {
      for (const list of [this.ships, this.enemies, this.shots, this.eshots, this.mines, this.pickups, this.parts, this.novas, this.texts, this.zaps]) {
        for (const o of list) {
          o.x *= sx;
          o.y *= sy;
          if (o.ax !== undefined) { o.ax *= sx; o.ay *= sy; }
          if (o.x2 !== undefined) { o.x2 *= sx; o.y2 *= sy; }
        }
      }
    }
    this.VW = VW;
    this.VH = VH;
  }

  // solo: one ship (player 1) and fewer enemies. Demos always show two ships.
  reset(demo, solo = false) {
    this.demo = demo;
    this.solo = !demo && solo;
    this.t = 0;
    this.score = 0;
    this.lives = START_LIVES;
    this.maxLives = MAX_LIVES;
    this.m = teamMods();
    this.draft = null;
    this.zaps = [];
    this.wave = 0;
    this.queue = [];
    this.qt = 0;
    this.clearT = 0;
    this.banner = null;
    this.enemies = [];
    this.shots = [];
    this.eshots = [];
    this.mines = [];
    this.pickups = [];
    this.parts = [];
    this.novas = [];
    this.texts = [];
    this.link = 0;
    this.shake = 0;
    this.dying = 0;
    this.ended = false;
    this.demoT = 0;
    this.ships = (this.solo ? [0] : [0, 1]).map((i) => this.makeShip(i));
    if (!demo) this.nextWave();
  }

  makeShip(i) {
    const v = this.dirs[i].v;
    return {
      i, r: 10,
      x: this.VW / 2 + v[0] * this.VW * 0.3,
      y: this.VH / 2 + v[1] * this.VH * 0.3,
      vx: 0, vy: 0,
      ang: Math.atan2(-v[1], -v[0]),
      fire: 0.6, inv: 1.5, thrust: 0,
      dashCd: 0, novaCd: 0, dashT: 0, dx: 0, dy: 0, dashId: 0,
      temp: { spread: 0, rapid: 0, pierce: 0, shield: 0 },
      perm: { rate: 0, dmg: 0, speed: 0, barrel: 0 },
      kills: 0, vol: 0, regenT: 0,
      m: shipMods(), cards: [],
    };
  }

  /* ---------- queries used by enemy AI ---------- */

  nearestShip(x, y) {
    let best = null, bd = Infinity;
    for (const s of this.ships) {
      const d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  nearestEnemy(x, y, max) {
    let best = null, bd = max * max;
    for (const e of this.enemies) {
      if (e.dead || e.x < -e.r || e.y < -e.r || e.x > this.VW + e.r || e.y > this.VH + e.r) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  inside(e) {
    return e.x >= e.r && e.y >= e.r && e.x <= this.VW - e.r && e.y <= this.VH - e.r;
  }

  sound(name) { if (!this.demo) sfx(name); }

  /* ---------- spawning ---------- */

  spawn(type, edge, along) {
    const T = TYPES[type];
    const vert = this.dirs[0].v[1] !== 0; // players sit at top/bottom
    const sides = vert ? ['L', 'R', 'T', 'B'] : ['T', 'B', 'L', 'R'];
    const E = sides[edge ?? Math.floor(Math.random() * 2)];
    const m = T.r + 8;
    const a = clamp(along ?? rand(0.12, 0.88), 0.05, 0.95);
    let x, y;
    if (E === 'L') { x = -m; y = a * this.VH; }
    else if (E === 'R') { x = this.VW + m; y = a * this.VH; }
    else if (E === 'T') { x = a * this.VW; y = -m; }
    else { x = a * this.VW; y = this.VH + m; }
    return this.spawnAt(type, x, y);
  }

  spawnAt(type, x, y) {
    const T = TYPES[type];
    const mul = 1 + 0.11 * (Math.max(1, this.wave) - 1);
    const e = {
      type, x, y, r: T.r, hp: T.hp * mul, maxHp: T.hp * mul,
      t: 0, flash: 0, charge: 0, seed: Math.random() * 6,
      ang: Math.atan2(this.VH / 2 - y, this.VW / 2 - x),
    };
    T.init?.(e, this);
    const hpMul = this.m.ehp * (this.demo ? 1 : lateHp(this.wave));
    e.hp *= hpMul;
    e.maxHp *= hpMul;
    this.enemies.push(e);
    return e;
  }

  eshot(x, y, a, sp, o = {}) {
    if (this.eshots.length > 400) return;
    this.eshots.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: o.r || 4.5, life: o.life || 8, homing: o.homing || 0, hp: o.hp || 0 });
  }

  ring(x, y, n, sp, off) {
    for (let k = 0; k < n; k++) this.eshot(x, y, off + (k * TAU) / n, sp);
  }

  mine(x, y) {
    if (this.mines.length < 14) this.mines.push({ x, y, t: 0, left: 4, R: 50 });
  }

  beam(x, y, a, w) {
    const bx = x + Math.cos(a) * 2000, by = y + Math.sin(a) * 2000;
    this.beamSeg(x, y, bx, by, w);
  }

  beamSeg(ax, ay, bx, by, w) {
    for (const s of this.ships) if (segDist(s.x, s.y, ax, ay, bx, by) < s.r + w) this.hurt(s);
  }

  /* ---------- waves ---------- */

  nextWave() {
    this.wave++;
    const n = this.wave;
    this.queue = buildWave(n, this.solo ? SOLO_ENEMIES : 1);
    this.qt = 0;
    let sub = '';
    if (n === 1) sub = 'Drag to fly. Your ship fires on its own.';
    else if (n % 5 === 0) sub = `Boss: ${TYPES[bossFor(n)].name}`;
    else {
      const fresh = Object.values(TYPES).find((t) => t.minWave === n && t.weight);
      if (fresh) sub = `New enemy: ${fresh.name}`;
    }
    this.banner = { title: `Wave ${n}`, sub, bonus: this.banner?.bonus || '', t: 0, life: 2.8 };
    this.sound('wave');
  }

  updWave(dt) {
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.life) this.banner = null;
    }
    if (this.demo) {
      this.demoT -= dt;
      if (this.demoT <= 0 && this.enemies.length < 8) {
        this.spawn(Math.random() < 0.8 ? 'drone' : 'spitter');
        this.demoT = 0.7;
      }
      return;
    }
    if (this.dying) return;
    if (this.queue.length) {
      const cap = Math.round(Math.min(Math.min(70, 40 * lateCount(this.wave)), (7 + this.wave) * (1 + DENSITY) / 2) * (this.solo ? SOLO_ENEMIES : 1));
      if (this.enemies.length < cap) this.qt += dt;
      while (this.queue.length && this.queue[0].at <= this.qt && this.enemies.length < cap) {
        const q = this.queue.shift();
        this.spawn(q.type, q.edge, q.along);
      }
    } else if (!this.enemies.length) {
      this.clearT += dt;
      if (this.clearT > 1.5) {
        this.clearT = 0;
        const bonus = Math.round(this.wave * 50 * this.m.score);
        this.score += bonus;
        this.banner = { bonus: `Wave clear  +${bonus}` };
        if (this.wave % 5 === 0) this.startDraft();
        else this.nextWave();
      }
    }
  }

  /* ---------- upgrade cards ---------- */

  startDraft() {
    const hands = dealHands(this);
    this.draft = { hands, picks: hands.map(() => null) };
    if (hands.every((h) => !h.length)) { this.draft = null; this.nextWave(); return; }
    this.onDraft?.();
  }

  // Player i keeps card id. Returns true once both players have chosen.
  pickCard(i, id) {
    const d = this.draft;
    if (!d || !d.hands[i].includes(id)) return false;
    d.picks[i] = id;
    return d.picks.every((p, k) => p || !d.hands[k].length);
  }

  finishDraft() {
    const d = this.draft;
    if (!d) return;
    this.draft = null;
    d.picks.forEach((id, i) => {
      if (!id) return;
      const s = this.ships[i];
      applyCard(this, s, id);
    });
    this.nextWave();
  }

  /* ---------- main update ---------- */

  update(dt, joys) {
    if (this.ended) { this.updParts(dt); return; }
    if (this.dying > 0) {
      this.dying -= dt;
      if (this.dying <= 0) {
        this.ended = true;
        this.onEnd?.();
        return;
      }
      dt *= 0.3;
    }
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt * 28);
    if (this.demo) joys = this.demoJoys();
    this.updShips(dt, joys);
    this.updWave(dt);
    this.updEnemies(dt);
    this.updShots(dt);
    this.updEshots(dt);
    this.updMines(dt);
    this.updNovas(dt);
    this.updLink(dt);
    for (const z of this.zaps) z.t -= dt;
    this.zaps = this.zaps.filter((z) => z.t > 0);
    this.updPickups(dt);
    this.updParts(dt);
    for (const t of this.texts) {
      t.t += dt;
      const v = this.dirs[t.face].v;
      t.x -= v[0] * 24 * dt;
      t.y -= v[1] * 24 * dt;
    }
    this.texts = this.texts.filter((t) => t.t < t.life);
  }

  demoJoys() {
    return this.ships.map((s) => {
      const tx = this.VW / 2 + Math.cos(this.t * 0.6 + s.i * Math.PI) * this.VW * 0.28;
      const ty = this.VH / 2 + Math.sin(this.t * 0.45 + s.i * Math.PI) * this.VH * 0.28;
      let x = (tx - s.x) / 60, y = (ty - s.y) / 60;
      const d = Math.hypot(x, y);
      if (d > 0.8) { x *= 0.8 / d; y *= 0.8 / d; }
      return { x, y };
    });
  }

  updShips(dt, joys) {
    for (const s of this.ships) {
      const j = (joys && joys[s.i]) || { x: 0, y: 0 };
      const spd = 165 * (1 + 0.12 * s.perm.speed) * s.m.speed;
      s.thrust = Math.min(1, Math.hypot(j.x, j.y));
      if (s.dashT > 0) {
        s.dashT -= dt;
        if (s.dashT <= 0 && s.m.dashNova) this.novas.push({ x: s.x, y: s.y, r: 0, max: 75 * s.m.novaR, i: s.i, hit: new Set(), dmg: 0.5 * s.m.novaDmg });
        s.vx = s.dx * spd * 3.3;
        s.vy = s.dy * spd * 3.3;
        this.part(s.x, s.y, PCOL[s.i], 20, 0.3, 3);
      } else {
        const k = 1 - Math.exp(-dt * 16);
        s.vx += (j.x * spd - s.vx) * k;
        s.vy += (j.y * spd - s.vy) * k;
      }
      s.x = clamp(s.x + s.vx * dt, s.r, this.VW - s.r);
      s.y = clamp(s.y + s.vy * dt, s.r, this.VH - s.r);
      s.inv = Math.max(0, s.inv - dt);
      s.dashCd = Math.max(0, s.dashCd - dt);
      s.novaCd = Math.max(0, s.novaCd - dt);
      for (const k in s.temp) s.temp[k] = Math.max(0, s.temp[k] - dt);
      if (s.m.regen && s.temp.shield <= 0) {
        s.regenT += dt;
        if (s.regenT >= s.m.regen) {
          s.regenT = 0;
          s.temp.shield = Infinity;
          this.text(s.x, s.y, 'Shield restored', POWERUPS.shield.color, s.i, 1.1, 13);
          this.sound('pickup');
        }
      }

      const tgt = this.nearestEnemy(s.x, s.y, 440);
      const v = this.dirs[s.i].v;
      let aim;
      if (tgt) aim = Math.atan2(tgt.y - s.y, tgt.x - s.x);
      else if (s.thrust > 0.2) aim = Math.atan2(j.y, j.x);
      else aim = Math.atan2(-v[1], -v[0]);
      s.ang = turnTo(s.ang, aim, 14 * dt);

      s.fire -= dt;
      if (s.fire <= 0) {
        const rate = 4 * (1 + 0.15 * s.perm.rate) * (s.temp.rapid > 0 ? 1.8 : 1) * s.m.rate * (this.wingmen() ? 1.35 : 1);
        s.fire = Math.max(0, s.fire + 1 / rate);
        this.fireShip(s, tgt ? aim : s.ang);
      }
    }
  }

  // Wingmen card: both ships close together.
  wingmen() {
    if (!this.m.buddy || this.solo) return false;
    const [a, b] = this.ships;
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < 130 * 130;
  }

  fireShip(s, a) {
    const M = s.m;
    const dmg = (1 + 0.35 * s.perm.dmg) * M.dmg;
    const streams = 1 + s.perm.barrel;
    const sp = 560 * M.shotSpd, life = 0.9 * M.range / M.shotSpd;
    const shot = (x, y, aa, d = dmg, extra) => this.shots.push({
      x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp,
      life, dmg: d, o: s.i, pierce: s.temp.pierce > 0, hits: null, bounce: M.bounce, ...extra,
    });
    s.vol++;
    if (M.rear) shot(s.x - Math.cos(a) * 10, s.y - Math.sin(a) * 10, a + Math.PI);
    if (M.side && s.vol % 2) for (const d of [-1, 1]) shot(s.x, s.y, a + d * Math.PI / 2, dmg * 0.7);
    const fan = s.temp.spread > 0 ? [-0.22, 0, 0.22] : [0];
    const px = -Math.sin(a), py = Math.cos(a);
    for (let b = 0; b < streams; b++) {
      const off = (b - (streams - 1) / 2) * 7;
      for (const da of fan) {
        const aa = a + da;
        shot(s.x + Math.cos(a) * 12 + px * off, s.y + Math.sin(a) * 12 + py * off, aa);
      }
    }
  }

  ability(i, kind) {
    const s = this.ships[i];
    if (this.dying || this.ended) return false;
    if (kind === 'dash') {
      if (s.dashCd > 0) return false;
      let dx = s.vx, dy = s.vy, d = Math.hypot(dx, dy);
      if (d < 20) { dx = Math.cos(s.ang); dy = Math.sin(s.ang); d = 1; }
      s.dx = dx / d;
      s.dy = dy / d;
      s.dashT = 0.2 * s.m.dashLen;
      s.inv = Math.max(s.inv, 0.45);
      s.dashCd = s.dashMax = DASH_CD * s.m.dashCd;
      this.relay(s);
      s.dashId++;
      this.sound('dash');
      return true;
    }
    if (kind === 'nova') {
      if (s.novaCd > 0) return false;
      this.novas.push({ x: s.x, y: s.y, r: 0, max: 130 * s.m.novaR, i, hit: new Set(), dmg: s.m.novaDmg });
      s.novaCd = s.novaMax = NOVA_CD * s.m.novaCd;
      if (s.m.novaShield && !s.m.noShield) s.temp.shield = Math.max(s.temp.shield, s.m.novaShield);
      this.relay(s);
      this.shake = Math.max(this.shake, 6);
      this.sound('nova');
      buzz(40);
      return true;
    }
    return false;
  }

  // Relay card: using an ability shortens the partner's cooldowns.
  relay(s) {
    if (!this.m.relay || this.solo) return;
    const o = this.ships[1 - s.i];
    o.dashCd = Math.max(0, o.dashCd - this.m.relay);
    o.novaCd = Math.max(0, o.novaCd - this.m.relay);
  }

  updEnemies(dt) {
    for (const e of this.enemies) {
      if (e.dead) continue;
      const T = TYPES[e.type];
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      if (e.deflect) e.deflect = Math.max(0, e.deflect - dt);
      T.update(e, this, dt * this.m.espd);
      if (e.dead) continue;
      for (const s of this.ships) {
        const rr = e.r + s.r * 0.75;
        if ((e.x - s.x) ** 2 + (e.y - s.y) ** 2 >= rr * rr) continue;
        if (s.dashT > 0) {
          e.ram = e.ram || {};
          if (e.ram[s.i] !== s.dashId) {
            e.ram[s.i] = s.dashId;
            this.hit(e, (4 + 2 * s.perm.dmg) * s.m.dmg * s.m.ram, s.i);
            this.shake = Math.max(this.shake, 4);
          }
        } else if (s.inv <= 0) {
          this.hurt(s);
          if (T.kamikaze) this.kill(e, -1);
        }
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  hit(e, dmg, owner) {
    if (e.dead) return;
    if (e.shielded) {
      e.deflect = 0.12;
      return;
    }
    if (owner >= 0) {
      const s = this.ships[owner];
      if (TYPES[e.type].boss) dmg *= this.m.boss;
      if (s.m.exec && e.hp < e.maxHp * 0.35) dmg *= 2;
      if (this.m.crossfire) {
        const lh = (e.lh ||= [-9, -9]);
        lh[owner] = this.t;
        if (this.t - lh[1 - owner] < 1) dmg *= 1.6;
      }
    }
    e.hp -= dmg;
    e.flash = 0.06;
    if (e.hp <= 0) this.kill(e, owner);
  }

  kill(e, owner) {
    if (e.dead) return;
    e.dead = true;
    const T = TYPES[e.type];
    const col = e.color || T.color;
    if (owner >= 0 && !this.demo) {
      const pts = Math.round((T.boss ? T.score * Math.max(1, Math.floor(this.wave / 5)) : T.score) * this.m.score);
      this.score += pts;
      this.ships[owner].kills++;
      this.text(e.x, e.y, '+' + pts, col, owner, 0.9, T.boss ? 24 : 13);
    }
    this.boom(e.x, e.y, col, T.boss ? 120 : 8 + e.r * 1.4, T.boss ? 280 : 150);
    // Rewards wait until the last boss of the wave is down (Gemini comes in pairs).
    const lastBoss = T.boss && !this.enemies.some((o) => !o.dead && TYPES[o.type].boss);
    if (T.boss && !lastBoss) {
      this.sound('bigboom');
      this.shake = 14;
    } else if (T.boss) {
      this.sound('bigboom');
      this.shake = 18;
      buzz(220);
      this.eshots = [];
      const kinds = [this.randPerm(), this.randPerm(), this.lives < this.maxLives ? 'heart' : this.solo ? this.randPerm() : 'link'];
      kinds.forEach((k, n) => k && this.drop(e.x + Math.cos(n * 2.1) * 26, e.y + Math.sin(n * 2.1) * 26, k));
    } else {
      this.sound('boom');
      if (!this.demo && Math.random() < T.drop * this.m.drop * 1.1) {
        const k = this.rollDrop();
        if (k) this.drop(e.x, e.y, k);
      }
    }
    T.onDeath?.(e, this);
    if (owner >= 0 && this.ships[owner].m.chain && !this.chaining) {
      const s = this.ships[owner];
      let best = null, bd = 140 * 140;
      for (const o of this.enemies) {
        if (o.dead || o === e) continue;
        const d = (o.x - e.x) ** 2 + (o.y - e.y) ** 2;
        if (d < bd) { bd = d; best = o; }
      }
      if (best) {
        this.zaps.push({ x: e.x, y: e.y, x2: best.x, y2: best.y, t: 0.18 });
        this.chaining = true;
        this.hit(best, s.m.chain * s.m.dmg, owner);
        this.chaining = false;
      }
    }
  }

  hurt(s) {
    if (this.demo || s.inv > 0 || s.dashT > 0 || this.dying) return;
    if (s.temp.shield > 0) {
      s.temp.shield = 0;
      s.regenT = 0;
      s.inv = 1.2;
      this.boom(s.x, s.y, POWERUPS.shield.color, 20, 170);
      this.sound('shield');
      return;
    }
    if (this.lives <= 1 && this.m.lastStand > 0) {
      this.m.lastStand--;
      this.lastStandUsed = (this.lastStandUsed || 0) + 1;
      s.inv = 2.5;
      this.eshots = [];
      this.novas.push({ x: s.x, y: s.y, r: 0, max: 600, i: s.i, hit: new Set(), dmg: 1 });
      this.shake = 16;
      buzz([60, 40, 160]);
      this.sound('nova');
      this.text(s.x, s.y, 'Last stand!', '#ffffff', 0, 1.6, 18);
      this.text(s.x, s.y, 'Last stand!', '#ffffff', 1, 1.6, 18);
      return;
    }
    this.lives--;
    s.inv = 2.2;
    this.shake = 12;
    buzz(140);
    this.boom(s.x, s.y, PCOL[s.i], 28, 190);
    this.sound('hurt');
    this.text(s.x, s.y, '-1 life', '#ff5d8f', s.i, 1.1, 15);
    if (this.lives <= 0) {
      this.lives = 0;
      this.dying = 1.6;
      this.boom(s.x, s.y, '#ffffff', 70, 260);
      this.sound('bigboom');
      buzz([80, 60, 240]);
    }
  }

  /* ---------- projectiles & hazards ---------- */

  updShots(dt) {
    for (const sh of this.shots) {
      if (this.ships[sh.o].m.seek && !sh.shard) {
        const tgt = this.nearestEnemy(sh.x, sh.y, 150);
        if (tgt) {
          const sp = Math.hypot(sh.vx, sh.vy);
          const a = turnTo(Math.atan2(sh.vy, sh.vx), Math.atan2(tgt.y - sh.y, tgt.x - sh.x), 5 * dt);
          sh.vx = Math.cos(a) * sp;
          sh.vy = Math.sin(a) * sp;
        }
      }
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt;
      if (sh.bounce > 0) {
        if ((sh.x < 0 && sh.vx < 0) || (sh.x > this.VW && sh.vx > 0)) { sh.vx = -sh.vx; sh.bounce--; }
        else if ((sh.y < 0 && sh.vy < 0) || (sh.y > this.VH && sh.vy > 0)) { sh.vy = -sh.vy; sh.bounce--; }
      }
      if (sh.life <= 0 || sh.x < -20 || sh.y < -20 || sh.x > this.VW + 20 || sh.y > this.VH + 20) { sh.dead = true; continue; }
      for (const e of this.enemies) {
        if (e.dead || e === sh.skip) continue;
        const rr = e.r + 3;
        if ((e.x - sh.x) ** 2 + (e.y - sh.y) ** 2 >= rr * rr) continue;
        if (sh.pierce) {
          if (sh.hits?.includes(e)) continue;
          (sh.hits ||= []).push(e);
          this.shotHit(sh, e);
        } else {
          this.shotHit(sh, e);
          sh.dead = true;
          break;
        }
      }
      if (sh.dead) continue;
      for (const b of this.eshots) {
        if (!b.hp || b.dead) continue;
        if ((b.x - sh.x) ** 2 + (b.y - sh.y) ** 2 < (b.r + 3) ** 2) {
          b.hp -= sh.dmg;
          if (b.hp <= 0) { b.dead = true; this.boom(b.x, b.y, '#ff6bff', 8, 100); this.sound('pop'); }
          if (!sh.pierce) { sh.dead = true; break; }
        }
      }
      if (sh.dead) continue;
      for (const m of this.mines) {
        if (!m.dead && (m.x - sh.x) ** 2 + (m.y - sh.y) ** 2 < 100) {
          this.fizzle(m, sh.o);
          if (!sh.pierce) { sh.dead = true; break; }
        }
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  shotHit(sh, e) {
    const M = this.ships[sh.o].m;
    let dmg = sh.dmg;
    if (M.crit && !e.shielded && Math.random() < M.crit) {
      dmg *= 3;
      this.boom(sh.x, sh.y, '#ffe066', 6, 120);
    }
    this.hit(e, dmg, sh.o);
    this.spark(sh.x, sh.y, PCOL[sh.o]);
    if (M.split && !sh.shard && this.shots.length < 600) {
      const a = Math.atan2(sh.vy, sh.vx), sp = Math.hypot(sh.vx, sh.vy) * 0.8;
      for (const d of [-0.55, 0.55]) {
        this.shots.push({ x: sh.x, y: sh.y, vx: Math.cos(a + d) * sp, vy: Math.sin(a + d) * sp, life: 0.35, dmg: sh.dmg * 0.5, o: sh.o, pierce: false, hits: null, bounce: 0, shard: true, skip: e });
      }
    }
  }

  updEshots(dt) {
    for (const b of this.eshots) {
      if (b.dead) continue;
      if (b.homing) {
        const s = this.nearestShip(b.x, b.y);
        const sp = Math.hypot(b.vx, b.vy);
        const a = turnTo(Math.atan2(b.vy, b.vx), Math.atan2(s.y - b.y, s.x - b.x), b.homing * dt);
        b.vx = Math.cos(a) * sp;
        b.vy = Math.sin(a) * sp;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -40 || b.y < -40 || b.x > this.VW + 40 || b.y > this.VH + 40) { b.dead = true; continue; }
      for (const s of this.ships) {
        if (s.inv > 0 || s.dashT > 0) continue;
        const rr = b.r + s.r * 0.6;
        if ((b.x - s.x) ** 2 + (b.y - s.y) ** 2 < rr * rr) {
          this.hurt(s);
          b.dead = true;
          break;
        }
      }
    }
    this.eshots = this.eshots.filter((b) => !b.dead);
  }

  updMines(dt) {
    for (const m of this.mines) {
      if (m.dead) continue;
      m.t += dt;
      m.left -= dt;
      if (m.t > 0.7 && m.left > 0.6) {
        for (const s of this.ships) if ((s.x - m.x) ** 2 + (s.y - m.y) ** 2 < 34 * 34) m.left = 0.6;
      }
      if (m.left <= 0) this.blast(m);
    }
    this.mines = this.mines.filter((m) => !m.dead);
  }

  blast(m) {
    m.dead = true;
    for (const s of this.ships) if (Math.hypot(s.x - m.x, s.y - m.y) < m.R + s.r * 0.5) this.hurt(s);
    for (const e of this.enemies) if (Math.hypot(e.x - m.x, e.y - m.y) < m.R + e.r) this.hit(e, 3, -1);
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * TAU;
      this.parts.push({ x: m.x, y: m.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, c: '#d4ff3a', life: 0.35, max: 0.35, s: 3 });
    }
    this.boom(m.x, m.y, '#ffffff', 10, 120);
    this.shake = Math.max(this.shake, 5);
    this.sound('boom');
  }

  fizzle(m, owner) {
    m.dead = true;
    for (const e of this.enemies) if (Math.hypot(e.x - m.x, e.y - m.y) < m.R * 0.8 + e.r) this.hit(e, 4, owner);
    this.boom(m.x, m.y, '#d4ff3a', 12, 110);
    this.sound('pop');
  }

  updNovas(dt) {
    for (const n of this.novas) {
      n.r += 430 * dt;
      for (const b of this.eshots) if ((b.x - n.x) ** 2 + (b.y - n.y) ** 2 < n.r * n.r) { b.dead = true; this.spark(b.x, b.y, PCOL[n.i]); }
      for (const e of this.enemies) {
        if (e.dead || n.hit.has(e)) continue;
        const d = Math.hypot(e.x - n.x, e.y - n.y);
        if (d < n.r + e.r) {
          n.hit.add(e);
          this.hit(e, (6 + this.wave * 0.3) * (n.dmg ?? 1), n.i);
          if (!TYPES[e.type].boss && d > 0) { e.x += ((e.x - n.x) / d) * 22; e.y += ((e.y - n.y) / d) * 22; }
        }
      }
      for (const m of this.mines) if (!m.dead && Math.hypot(m.x - n.x, m.y - n.y) < n.r) this.fizzle(m, n.i);
      if (n.r >= n.max) n.dead = true;
    }
    this.novas = this.novas.filter((n) => !n.dead);
  }

  updLink(dt) {
    const full = this.link > 0;
    if ((!full && !this.m.tether) || this.solo) return;
    this.link = Math.max(0, this.link - dt);
    const dps = 16 * this.m.linkDmg * (full ? 1 : 0.35);
    const [a, b] = this.ships;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (segDist(e.x, e.y, a.x, a.y, b.x, b.y) < e.r + 5) {
        const owner = Math.hypot(e.x - a.x, e.y - a.y) < Math.hypot(e.x - b.x, e.y - b.y) ? 0 : 1;
        this.hit(e, dps * dt, owner);
        if (Math.random() < (full ? 0.3 : 0.1)) this.spark(e.x, e.y, '#ffffff');
      }
    }
    if (!full) return;
    for (const s of this.eshots) {
      if (segDist(s.x, s.y, a.x, a.y, b.x, b.y) < s.r + 4) { s.dead = true; this.spark(s.x, s.y, '#ffffff'); }
    }
  }

  /* ---------- pickups ---------- */

  rollDrop() {
    const r = Math.random();
    if (r < 0.13 && this.lives < this.maxLives) return 'heart';
    if (r < 0.4175) { // 0.13 + 0.2875: permanent upgrades
      const p = this.randPerm();
      if (p) return p;
    }
    const opts = [['spread', 1], ['rapid', 1], ['pierce', 0.8], ['shield', 1]];
    if (!this.solo) opts.push(['link', 0.6]); // the link beam needs two ships
    return pickWeighted(opts);
  }

  // A permanent upgrade some ship can still take. Solo games fall back to any
  // kind once all are maxed (collecting a maxed upgrade scores instead).
  randPerm() {
    let opts = PERM_KINDS.filter((k) => this.ships.some((s) => s.perm[k] < POWERUPS[k].max));
    if (!opts.length && this.solo) opts = PERM_KINDS;
    return opts.length ? opts[Math.floor(Math.random() * opts.length)] : null;
  }

  // In co-op a ship already at the max level of an upgrade can't take it,
  // leaving it for the partner.
  canTake(s, kind) {
    const P = POWERUPS[kind];
    return this.solo || P.cls !== 'perm' || s.perm[kind] < P.max;
  }

  drop(x, y, kind) {
    this.pickups.push({ x, y, kind, t: 0, life: this.m.magnet ? 24 : 12, vx: rand(-25, 25), vy: rand(-25, 25) });
  }

  updPickups(dt) {
    for (const p of this.pickups) {
      p.t += dt;
      if (p.t > p.life) { p.dead = true; continue; }
      let s = null, d = Infinity;
      for (const o of this.ships) {
        const od = Math.hypot(o.x - p.x, o.y - p.y);
        if (od < d && this.canTake(o, p.kind)) { s = o; d = od; }
      }
      if (s && d < s.r + 13) { this.collect(p, s); p.dead = true; continue; }
      if (s && d < (this.m.magnet ? 165 : 55)) {
        const pull = this.m.magnet ? 260 : 170;
        p.x += ((s.x - p.x) / d) * pull * dt;
        p.y += ((s.y - p.y) / d) * pull * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 1.5 * dt;
        p.vy *= 1 - 1.5 * dt;
      }
      p.x = clamp(p.x, 14, this.VW - 14);
      p.y = clamp(p.y, 14, this.VH - 14);
    }
    this.pickups = this.pickups.filter((p) => !p.dead);
  }

  collect(p, s) {
    const P = POWERUPS[p.kind];
    let label = P.name;
    if (p.kind === 'heart') {
      this.lives = Math.min(this.maxLives, this.lives + 1);
      label = '+1 life';
    } else if (p.kind === 'link') {
      this.link = P.dur * this.m.linkDur;
    } else if (p.kind === 'shield' && s.m.noShield) {
      this.score += 100;
      label = 'Glass Cannon  +100';
    } else if (P.cls === 'temp') {
      s.temp[p.kind] = Math.max(s.temp[p.kind], P.dur * s.m.buffDur);
    } else if (s.perm[p.kind] >= P.max) { // solo only: co-op ships can't take a maxed upgrade
      this.score += 100;
      label = `${P.name} lv ${P.max}  +100`;
    } else {
      s.perm[p.kind]++;
      label = `${P.name} lv ${s.perm[p.kind]}`;
    }
    if (P.cls === 'shared') {
      this.text(s.x, s.y, label, P.color, 0, 1.4, 15);
      this.text(s.x, s.y, label, P.color, 1, 1.4, 15);
    } else {
      this.text(s.x, s.y, label, P.color, s.i, 1.4, 15);
    }
    this.boom(s.x, s.y, P.color, 14, 120);
    this.sound('pickup');
  }

  /* ---------- effects ---------- */

  part(x, y, c, sp, life, size) {
    if (this.parts.length > 700) return;
    const a = Math.random() * TAU, v = sp * rand(0.3, 1);
    this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, life, max: life, s: size });
  }

  boom(x, y, c, n, sp) {
    for (let i = 0; i < n; i++) this.part(x, y, i % 4 === 0 ? '#ffffff' : c, sp, rand(0.3, 0.8), rand(1.5, 3.5));
  }

  spark(x, y, c) {
    for (let i = 0; i < 3; i++) this.part(x, y, c, 90, 0.18, 2);
  }

  updParts(dt) {
    const f = 1 - 2.5 * dt;
    for (const p of this.parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= f;
      p.vy *= f;
      p.life -= dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
  }

  text(x, y, str, c, face, life, size) {
    if (face >= this.ships.length) return; // no one sits at that end in solo
    this.texts.push({ x, y, str, c, face, life, size, t: 0 });
  }
}
