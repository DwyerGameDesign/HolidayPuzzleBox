// Marble maze in the drawer tray, seen side-on: gravity pulls the marble down, leaning the tray rolls it along
// the ledges. One zigzag path from the top left to the only hole, bottom right; the marble can't be lost.
// Coordinates are local to the tray (80 x 40, 4 px tiles).

import * as Anim from "./anim.js";
import { Sfx } from "./sfx.js";

const TILE = 4;
const MAP = [
  "####################",
  "#..................#",
  "#..................#",
  "##############..####",
  "#..................#",
  "#..................#",
  "##..################",
  "#..................#",
  "#..................#",
  "####################",
];
const R = 2.9;          // marble collision half-size
const GRAVITY = 420;    // px/s^2 per unit of tilt
const FALL = 300;       // constant downward pull
const MAXV = 110;
const FRICTION = 0.985; // per 1/30 s
const LEAN = 0.55;      // tilt of a fully leaned tray

const solid = (x, y) => (MAP[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] ?? "#") === "#";
const hits = (x, y) => solid(x - R, y - R) || solid(x + R, y - R) || solid(x - R, y + R) || solid(x + R, y + R);

export const Maze = {
  TILE, MAP, W: 80, H: 40,
  GOAL: { x: 72, y: 32 },
  lean: 0,       // how far the tray is leaning now, -1..1
  want: 0,       // how far the player is asking it to lean

  reset() {
    Object.assign(Maze, { x: 8, y: 8, vx: 0, vy: 0, state: "idle", size: 1, onGoal: null, lean: 0, want: 0, spin: 0 });
  },
  start() {
    if (Maze.state === "idle") Maze.state = "rolling";
  },
  /** Move the marble with an explicit tilt. */
  step(dt, gx) {
    if (Maze.state !== "rolling") return;
    Maze.vx = (Maze.vx + gx * GRAVITY * dt) * FRICTION ** (dt * 30);
    Maze.vy += FALL * dt;
    Maze.vx = Math.max(-MAXV, Math.min(MAXV, Maze.vx));
    Maze.vy = Math.max(-MAXV, Math.min(MAXV, Maze.vy));
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const nx = Maze.x + (Maze.vx * dt) / steps;
      if (hits(nx, Maze.y)) {
        if (Math.abs(Maze.vx) > 25) Sfx.bump();
        Maze.vx *= -0.25;
      } else {
        Maze.spin += (nx - Maze.x) / R;
        Maze.x = nx;
      }
      const ny = Maze.y + (Maze.vy * dt) / steps;
      if (hits(Maze.x, ny)) {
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
    if (live) Maze.step(dt, Maze.lean * LEAN);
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
