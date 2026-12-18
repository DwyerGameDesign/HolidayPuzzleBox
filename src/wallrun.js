// The wall run: a little wooden zig-zag ball track on the wall between the box and the window. The marble pulled out
// of the box's side window sits in the cup at its foot, and tilting (or the arrow keys) rolls it up. Each rail climbs
// the opposite way to the one below, joined by a cup at the top end, so the tilt has to be flipped at each turn:
// right, left, right. A cup catches the marble and holds it, so reaching a turn is never undone: it only rolls back
// as far as the cup it last left. The top of the last rail is under the window sill, where the marble knocks the
// window's latch off. Gravity is real: the marble feels the part of it along its rail, so a rail only climbs once
// it's leaned past that rail's own slope. No drawing here, so the tests can drive it.

const G = 420;            // px/s^2 per g
const LEAN = (35 * Math.PI) / 180;   // how far a full lean from the keys or a drag turns it
const FRICTION = 0.8;
const MAXV = 220;

// rails, bottom to top: each from its low end to its high end
const RAILS = [
  { x1: 300, y1: 172, x2: 388, y2: 152 },
  { x1: 388, y1: 142, x2: 314, y2: 124 },
  { x1: 314, y1: 114, x2: 352, y2: 100 },
].map((r) => {
  const dx = r.x2 - r.x1, dy = r.y2 - r.y1, len = Math.hypot(dx, dy);
  return { ...r, len, ux: dx / len, uy: dy / len, dir: dx > 0 ? 1 : -1 };
});

export const WallRun = {
  RAILS,
  R: 4,                    // the marble's radius on the wall
  rail: 0, s: 0, v: 0,
  state: "idle",           // idle | rolling | top
  want: 0,                 // the lean from the keys or a drag, -1 (left) .. 1 (right)
  grav: null,              // or the phone's own gravity, [gx, gy] in g in the screen's frame (y down)
  bump: 0,                 // speed of a knock against the foot cup, for a sound
  onTop: null,

  reset() {
    Object.assign(this, { rail: 0, s: 0, v: 0, state: "idle", want: 0, grav: null, bump: 0, onTop: null });
  },

  start() {
    Object.assign(this, { rail: 0, s: 0, v: 0, state: "rolling" });
  },

  /** Where the marble is drawn: sitting on top of its rail. */
  pos() {
    const r = RAILS[this.rail];
    return [r.x1 + r.ux * this.s, r.y1 + r.uy * this.s - this.R - 1];
  },

  reachTop() {
    const last = RAILS.length - 1;
    Object.assign(this, { rail: last, s: RAILS[last].len, v: 0, state: "top" });
    this.onTop?.();
  },

  /** Which way down is, in g in the screen's frame: the phone's own, or else from the lean. */
  gravity() {
    if (this.grav) return this.grav;
    const a = Math.max(-1, Math.min(1, this.want)) * LEAN;
    return [Math.sin(a), Math.cos(a)];
  },

  step(dt, gx, gy) {
    if (this.state !== "rolling") return;
    if (gx === undefined) [gx, gy] = this.gravity();
    const r = RAILS[this.rail];
    const a = G * (gx * r.ux + gy * r.uy) - FRICTION * this.v;
    this.v = Math.max(-MAXV, Math.min(MAXV, this.v + a * dt));
    this.s += this.v * dt;
    if (this.s >= r.len) {
      if (this.rail === RAILS.length - 1) this.reachTop();
      else {
        // into the cup at the turn, which holds it at the foot of the next rail up
        this.rail++;
        this.s = this.v = 0;
        this.bump = 30;
      }
    } else if (this.s < 0) {
      // back down into the cup this rail starts from
      if (this.v < -20) this.bump = -this.v;
      this.s = this.v = 0;
    }
  },

  /** Straight to the latch (auto-solve). */
  forceTop() {
    if (this.state === "rolling") this.reachTop();
  },
};
