// Multi-touch input: one floating joystick and two ability buttons per player.
// Keyboard fallback for testing on a computer.
import { toLocal } from './layout.js';
import { clamp } from './util.js';

const KEYS = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', dash: 'KeyQ', nova: 'KeyE' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', dash: 'KeyK', nova: 'KeyL' },
];

export class Input {
  constructor(canvas, getLayout, handlers) {
    this.L = getLayout;
    this.h = handlers;
    this.enabled = false;
    this.players = 2; // 1 in solo: player 2's strip is gone
    this.sticks = [this.blank(), this.blank()];
    this.side = [0, 0]; // which side of the strip each player last used the joystick on
    this.press = [{}, {}]; // flash timers for button feedback
    this.keys = new Set();
    canvas.addEventListener('pointerdown', (e) => this.down(e, canvas));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
    canvas.addEventListener('lostpointercapture', (e) => this.up(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    window.addEventListener('blur', () => this.keys.clear());
  }

  blank() { return { id: null, ox: 0, oy: 0, x: 0, y: 0 }; }

  reset() {
    this.sticks = [this.blank(), this.blank()];
    this.keys.clear();
  }

  down(e, canvas) {
    e.preventDefault();
    if (!this.enabled) return;
    const L = this.L();
    for (let i = 0; i < this.players; i++) {
      const f = L.frames[i];
      const l = toLocal(f, e.clientX, e.clientY);
      // Buttons first: they reach a little past the strip into the playfield.
      for (const b of f.buttons) {
        if (Math.hypot(l.x - b.x, l.y - b.y) < b.r + 12) {
          this.press[i][b.key] = 0.25;
          this.h.ability(i, b.key);
          return;
        }
      }
      if (l.x < 0 || l.x > f.Lw || l.y < 0 || l.y > f.Lh) continue;
      if (Math.hypot(l.x - f.pause.x, l.y - f.pause.y) < 24) { this.h.pause(); return; }
      const st = this.sticks[i];
      if (st.id === null && l.y > f.hud - 6) {
        st.id = e.pointerId;
        st.ox = clamp(l.x, f.jr + 8, f.Lw - f.jr - 8);
        st.oy = clamp(l.y, f.hud + f.jr * 0.7, f.Lh - f.inset - f.jr * 0.7);
        this.side[i] = l.x < f.Lw / 2 ? 0 : 1;
        st.x = st.y = 0;
        this.track(i, l);
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      return;
    }
  }

  track(i, l) {
    const f = this.L().frames[i], st = this.sticks[i];
    let dx = l.x - st.ox, dy = l.y - st.oy;
    let d = Math.hypot(dx, dy);
    // Drag the base along when the thumb wanders far off it.
    const lead = f.jr * 1.35;
    if (d > lead) {
      st.ox += (dx / d) * (d - lead);
      st.oy += (dy / d) * (d - lead);
      dx = l.x - st.ox;
      dy = l.y - st.oy;
      d = lead;
    }
    // Keep the base off the player's screen edge so the thumb doesn't follow
    // it into the system-gesture zone.
    const maxY = f.Lh - f.inset - f.jr * 0.7;
    if (st.oy > maxY) {
      st.oy = maxY;
      dx = l.x - st.ox;
      dy = l.y - st.oy;
      d = Math.hypot(dx, dy);
    }
    const m = d < f.jr * 0.12 ? 0 : Math.min(1, d / f.jr);
    st.x = d ? (dx / d) * m : 0;
    st.y = d ? (dy / d) * m : 0;
  }

  move(e) {
    for (let i = 0; i < 2; i++) {
      if (this.sticks[i].id === e.pointerId) {
        e.preventDefault();
        this.track(i, toLocal(this.L().frames[i], e.clientX, e.clientY));
      }
    }
  }

  up(e) {
    for (let i = 0; i < 2; i++) if (this.sticks[i].id === e.pointerId) this.sticks[i] = this.blank();
  }

  key(e, isDown) {
    if (e.repeat) return;
    if (isDown) this.keys.add(e.code);
    else this.keys.delete(e.code);
    if (!isDown || !this.enabled) return;
    for (let i = 0; i < this.players; i++) {
      if (e.code === KEYS[i].dash) { this.press[i].dash = 0.25; this.h.ability(i, 'dash'); }
      if (e.code === KEYS[i].nova) { this.press[i].nova = 0.25; this.h.ability(i, 'nova'); }
    }
  }

  tick(dt) {
    for (const p of this.press) for (const k in p) p[k] = Math.max(0, p[k] - dt);
  }

  // Joystick vectors converted into world (screen-axis) directions.
  worldJoys() {
    const L = this.L();
    return (this.players === 1 ? [0] : [0, 1]).map((i) => {
      const f = L.frames[i], st = this.sticks[i], K = KEYS[i];
      let x = st.x * f.ux + st.y * f.vx;
      let y = st.x * f.uy + st.y * f.vy;
      x += (this.keys.has(K.right) ? 1 : 0) - (this.keys.has(K.left) ? 1 : 0);
      y += (this.keys.has(K.down) ? 1 : 0) - (this.keys.has(K.up) ? 1 : 0);
      const d = Math.hypot(x, y);
      if (d > 1) { x /= d; y /= d; }
      return { x, y };
    });
  }
}
