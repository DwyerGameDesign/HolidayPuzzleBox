// Marble maze in the drawer tray, seen side-on. Coordinates are local to the tray (80 x 40, 4 px tiles).
//
// Gravity is real: the marble falls whichever way down is in the tray's own frame, at any angle. On a phone that's
// the phone itself: tilt it a little and the marble rolls along a ledge; turn it right over and it falls to what was
// the ceiling. The maze never turns on screen; the screen turns with the phone. Without tilt, the drawer front turns
// the whole box over (the page turns the picture round with it, and the marble feels every angle on the way), and
// leaning the tray turns it a little either way.
// Corridors are 3-4 tiles tall, so the one-tile stub hanging from the ceiling (col 14) only stops the marble while
// it rides the ceiling; the gap in the shelf (cols 7-8) lets it through whichever way is down.
// The marble comes in at the bottom left; the hole is at the top right, against the ceiling, so it can only be
// reached turned over. Over: it rides the shelf's underside to the gap and falls up through it onto the ceiling,
// where the stub stops it. Back up: it drops onto the shelf and rolls right under the stub. Over again: it falls up
// into the hole. Rolling back into the gap the right way up just drops it to the bottom.

import * as Anim from "./anim.js";
import { Sfx } from "./sfx.js";

const TILE = 4;
const MAP = [
  "####################",
  "#.............#....#",
  "#..................#",
  "#..................#",
  "#..................#",
  "#######..###########",
  "#..................#",
  "#..................#",
  "<..................#",
  "####################",
];
const R = 2.9;          // marble collision half-size
const GRAVITY = 380;    // px/s^2 per g
const MAXV = 120;
const FRICTION = 0.985; // per 1/30 s
const LEAN = 0.5;       // radians a fully leaned tray turns
const TURN_SPEED = 7;   // radians a second the drawer front turns the box at
const OVER = 0.35;      // the pull's share pointing up the tray before it counts as turned over (for the hints)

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
  START: { x: 8, y: 33 },
  GOAL: { x: 72, y: 7 },
  tile,
  blocked: hitTile,
  lean: 0,       // how far the tray is leaning now, -1..1
  want: 0,       // how far the player is asking it to lean

  reset() {
    Object.assign(Maze, {
      x: Maze.START.x, y: Maze.START.y, vx: 0, vy: 0, state: "idle", size: 1, onGoal: null, lean: 0, want: 0, spin: 0,
      gx: 0, gy: 1,          // which way down is, in g, in the tray's frame (x right, y down)
      tilted: false,         // the phone's own tilt is in charge
      turn: 0, turnTo: 0,    // without it: how far the drawer front has turned the box, clockwise, and where to
      over: false, flips: 0, time: 0,
    });
  },
  start() {
    if (Maze.state === "idle") Maze.state = "rolling";
  },
  get byHand() { return Maze.turnTo !== 0; },
  /** Turn the box over, or back, from the drawer front. */
  turnOver() {
    Maze.turnTo = Maze.turnTo ? 0 : Math.PI;
    Sfx.click();
  },
  /** Back the right way up at once (stepping away from the drawer). */
  turnBack() {
    Maze.turn = Maze.turnTo = 0;
  },
  /** Which way down is: gx, gy in g, in the tray's frame. Only the part in the tray's plane pulls the marble.
   * Counting the turns over is just for the hints, with some give so one turn doesn't count twice. */
  setGravity(gx, gy) {
    Maze.gx = gx;
    Maze.gy = gy;
    const m = Math.hypot(gx, gy);
    if (m < 0.15) return;
    if (!Maze.over && gy / m < -OVER) {
      Maze.over = true;
      if (Maze.state === "rolling") Maze.flips++;
    } else if (Maze.over && gy / m > OVER) Maze.over = false;
  },
  /** The phone's gravity in screen coordinates (y down). */
  feel(sx, sy) {
    Maze.tilted = true;
    Maze.turnBack();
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
    if (!Maze.tilted) {
      // the drawer front turns the box at a steady pace; the lean turns the tray a little more either way
      const d = Maze.turnTo - Maze.turn;
      Maze.turn += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * dt);
      const a = Maze.turn + Maze.lean * LEAN;
      Maze.setGravity(Math.sin(a), Math.cos(a));
    }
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
