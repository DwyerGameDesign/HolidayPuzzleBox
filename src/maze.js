// Marble maze in the drawer tray, seen side-on: gravity pulls the marble down, leaning the tray rolls it along
// the ledges. Coordinates are local to the tray (80 x 40, 4 px tiles).
//
// It's a switches-and-gates puzzle. Three buttons sit in the end walls (a, b, c); rolling the marble hard into one
// presses it, and that slides some of the gates (1, 2, 3) in the floors open or shut:
//   a: gates 1 and 3     b: gates 1 and 2     c: gate 2
// Gate 1 lets you down from the top ledge, gate 2 from the middle one, and gate 3 is the bridge over a pit on the
// bottom ledge, between you and the hole. There's no climbing back up, so the gates below have to be set right
// before you drop. Fall in the pit and the marble rattles back round to the start, gates as you left them.

import * as Anim from "./anim.js";
import { Sfx } from "./sfx.js";

const TILE = 4;
const MAP = [
  "#^##################",
  "a..................b",
  "a..................b",
  "#########11#########",
  "#..................c",
  "#..................c",
  "#22#################",
  "#..................#",
  "#..................#",
  "#########33#########",
];
const LINKS = { a: [1, 3], b: [1, 2], c: [2] };
const GATES_START = [false, false, true];   // open? the pit starts open
const FLOOR_ROWS = new Set([3, 6, 9]);
const R = 2.9;          // marble collision half-size
const GRAVITY = 420;    // px/s^2 per unit of tilt
const FALL = 300;       // constant downward pull
const MAXV = 110;
const FRICTION = 0.985; // per 1/30 s
const LEAN = 0.55;      // tilt of a fully leaned tray
const PRESS_V = 20;     // how hard the marble must hit a wall button to press it
const PRESS_COOL = 0.3;
const PIT_Y = 36.5;     // below the bottom ledge's floor: it went down the pit

const tile = (x, y) => MAP[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] ?? "#";
const gateOf = (ch) => (ch >= "1" && ch <= "9" ? +ch : 0);
function solidChar(ch) {
  if (ch === ".") return false;
  const g = gateOf(ch);
  return g ? !Maze.gates[g] : true;
}
// The first solid tile the marble's box overlaps, or null. Every tile it covers, not just the corners.
function hitTile(cx, cy) {
  const c0 = Math.floor((cx - R) / TILE), c1 = Math.floor((cx + R) / TILE);
  const r0 = Math.floor((cy - R) / TILE), r1 = Math.floor((cy + R) / TILE);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const ch = tile(c * TILE + 1, r * TILE + 1);
      if (solidChar(ch)) return ch;
    }
  return null;
}
// Sitting on a floor right over an open gate: the x to drop at (the gap's middle). It can't skip over the gap.
function openGateBelow(x, y) {
  const by = y + R + 1;
  if (!FLOOR_ROWS.has(Math.floor(by / TILE))) return null;
  const g = gateOf(tile(x, by));
  if (!g || !Maze.gates[g]) return null;
  const c = Math.floor(x / TILE);
  return gateOf(tile((c - 1) * TILE + 1, by)) === g ? c * TILE : (c + 1) * TILE;
}

export const Maze = {
  TILE, MAP, LINKS, GATES_START, W: 80, H: 40,
  START: { x: 8, y: 8 },
  GOAL: { x: 72, y: 32 },
  tile,
  lean: 0,       // how far the tray is leaning now, -1..1
  want: 0,       // how far the player is asking it to lean

  reset() {
    Object.assign(Maze, {
      x: Maze.START.x, y: Maze.START.y, vx: 0, vy: 0, state: "idle", size: 1, onGoal: null, lean: 0, want: 0, spin: 0,
      gates: [null, ...GATES_START], gateAnim: [0, ...GATES_START.map((o) => (o ? 1 : 0))],
      pressed: {}, cool: 0, last: null, losses: 0,
    });
  },
  start() {
    if (Maze.state === "idle") Maze.state = "rolling";
  },
  /** A wall button pressed: its gates slide over. */
  press(button) {
    if (!LINKS[button]) return;
    Maze.pressed[button] = 1;
    Anim.tween(Maze.pressed, button, 0, 0.35, null, "out");
    Sfx.click();
    for (const g of LINKS[button]) {
      Maze.gates[g] = !Maze.gates[g];
      Anim.tween(Maze.gateAnim, g, Maze.gates[g] ? 1 : 0, 0.25, null, "out");
    }
    Anim.after(0.08, () => Sfx.unlock());
  },
  /** Move the marble with an explicit tilt. */
  step(dt, gx) {
    if (Maze.state !== "rolling") return;
    Maze.cool -= dt;
    Maze.vx = (Maze.vx + gx * GRAVITY * dt) * FRICTION ** (dt * 30);
    Maze.vy += FALL * dt;
    Maze.vx = Math.max(-MAXV, Math.min(MAXV, Maze.vx));
    Maze.vy = Math.max(-MAXV, Math.min(MAXV, Maze.vy));
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const nx = Maze.x + (Maze.vx * dt) / steps, hit = hitTile(nx, Maze.y);
      if (hit) {
        if (LINKS[hit] && Math.abs(Maze.vx) > PRESS_V && Maze.cool <= 0 && Maze.last !== hit) {
          Maze.cool = PRESS_COOL;
          Maze.last = hit;
          Maze.press(hit);
          Maze.vx *= -0.45;
        } else {
          if (Math.abs(Maze.vx) > 25) Sfx.bump();
          Maze.vx *= -0.25;
        }
      } else {
        Maze.spin += (nx - Maze.x) / R;
        Maze.x = nx;
      }
      const gx0 = openGateBelow(Maze.x, Maze.y);
      if (gx0 !== null) {
        Maze.x = gx0;
        Maze.vx = 0;
      }
      const ny = Maze.y + (Maze.vy * dt) / steps;
      if (hitTile(Maze.x, ny)) {
        const hard = Math.abs(Maze.vy) > 25;
        if (hard) Sfx.bump();
        Maze.vy = hard ? -Maze.vy * 0.25 : 0;
      } else Maze.y = ny;
    }
    // a button re-arms once the marble has rolled well clear of its wall
    if (Maze.x > 16 && Maze.x < 64) Maze.last = null;
    if (Maze.y > PIT_Y) return void Maze.lose();
    if ((Maze.x - Maze.GOAL.x) ** 2 + (Maze.y - Maze.GOAL.y) ** 2 < 2.6 ** 2) Maze.fallIntoGoal();
  },
  /** Down the pit: it rattles back round through the works and drops in at the top again. */
  lose() {
    Maze.state = "lost";
    Maze.losses++;
    Maze.vx = Maze.vy = 0;
    Sfx.rattle();
    for (let i = 1; i <= 4; i++) Anim.after(0.5 + i * 0.12, () => Sfx.roll());
    Anim.after(1.2, () => {
      if (Maze.state !== "lost") return;
      Object.assign(Maze, { x: Maze.START.x, y: Maze.START.y, vx: 0, vy: 0, state: "rolling" });
      Sfx.plink();
    });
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
