// Marble maze in the drawer tray, seen side-on. Coordinates are local to the tray (80 x 40, 4 px tiles).
//
// One zigzag path down: the marble comes in at the top left, and leaning the tray rolls it along each ledge to the
// gap at its end, where it drops to the next. The hole is at the bottom right. Gravity is real: on a phone it's the
// phone's own tilt, at any angle; without one, leaning the tray turns it a little either way.

import * as Anim from "./anim.js";
import { Sfx } from "./sfx.js";

const TILE = 4;
const MAP = [
  "####################",
  "<..................#",
  "#..................#",
  "##############..####",
  "#..................#",
  "#..................#",
  "#..#################",
  "#..................#",
  "#..................#",
  "####################",
];
const R = 2.9;          // marble collision half-size
const GRAVITY = 380;    // px/s^2 per g
const MAXV = 120;
const FRICTION = 0.985; // per 1/30 s
const LEAN = 0.5;       // radians a fully leaned tray turns

const tile = (x, y) => MAP[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] ?? "#";
const solidAt = (px, py) => tile(px, py) !== ".";
// Whether the marble's box overlaps anything solid. Every tile it covers, not just the corners.
function hitTile(cx, cy) {
  const c0 = Math.floor((cx - R) / TILE), c1 = Math.floor((cx + R) / TILE);
  const r0 = Math.floor((cy - R) / TILE), r1 = Math.floor((cy + R) / TILE);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) if (solidAt(c * TILE + 1, r * TILE + 1)) return true;
  return false;
}

export const Maze = {
  TILE, MAP, W: 80, H: 40,
  START: { x: 8, y: 7 },
  GOAL: { x: 72, y: 32 },
  tile,
  blocked: hitTile,
  lean: 0,       // how far the tray is leaning now, -1..1
  want: 0,       // how far the player is asking it to lean

  reset() {
    Object.assign(Maze, {
      x: Maze.START.x, y: Maze.START.y, vx: 0, vy: 0, state: "idle", size: 1, onGoal: null, lean: 0, want: 0, spin: 0,
      gx: 0, gy: 1,          // which way down is, in g, in the tray's frame (x right, y down)
      tilted: false,         // the phone's own tilt is in charge
      time: 0,
    });
  },
  start() {
    if (Maze.state === "idle") Maze.state = "rolling";
  },
  /** Which way down is: gx, gy in g, in the tray's frame. Only the part in the tray's plane pulls the marble. */
  setGravity(gx, gy) {
    Maze.gx = gx;
    Maze.gy = gy;
  },
  /** The phone's gravity in screen coordinates (y down). */
  feel(sx, sy) {
    Maze.tilted = true;
    Maze.setGravity(sx, sy);
  },
  /** Move the marble, with gravity as setGravity left it. */
  step(dt) {
    if (Maze.state !== "rolling") return;
    Maze.time += dt;
    const f = FRICTION ** (dt * 30);
    Maze.vx = (Maze.vx + Maze.gx * GRAVITY * dt) * f;
    Maze.vy = (Maze.vy + Maze.gy * GRAVITY * dt) * f;
    Maze.vx = Math.max(-MAXV, Math.min(MAXV, Maze.vx));
    Maze.vy = Math.max(-MAXV, Math.min(MAXV, Maze.vy));
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const nx = Maze.x + (Maze.vx * dt) / steps;
      if (hitTile(nx, Maze.y)) {
        const hard = Math.abs(Maze.vx) > 25;
        if (hard) Sfx.bump();
        Maze.vx = hard ? -Maze.vx * 0.25 : 0;
      } else {
        Maze.spin += (nx - Maze.x) / R;
        Maze.x = nx;
      }
      const ny = Maze.y + (Maze.vy * dt) / steps;
      if (hitTile(Maze.x, ny)) {
        const hard = Math.abs(Maze.vy) > 25;
        if (hard) Sfx.bump();
        Maze.vy = hard ? -Maze.vy * 0.25 : 0;
      } else Maze.y = ny;
    }
    if ((Maze.x - Maze.GOAL.x) ** 2 + (Maze.y - Maze.GOAL.y) ** 2 < 2.6 ** 2) Maze.fallIntoGoal();
  },
  /** live: the player is looking at the tray. The marble only rolls then. */
  update(dt, live) {
    const want = live && Maze.state === "rolling" ? Maze.want : 0;
    Maze.lean += (want - Maze.lean) * Math.min(1, dt * 12);
    if (!Maze.tilted) Maze.setGravity(Math.sin(Maze.lean * LEAN), Math.cos(Maze.lean * LEAN));
    if (live) Maze.step(dt);
  },
  fallIntoGoal() {
    if (Maze.state !== "rolling") return;
    Object.assign(Maze, { state: "falling", x: Maze.GOAL.x, y: Maze.GOAL.y, vx: 0, vy: 0 });
    Anim.tween(Maze, "size", 0, 0.3, () => {
      Maze.state = "goal";
      Maze.onGoal?.();
    });
  },
};

Maze.reset();
