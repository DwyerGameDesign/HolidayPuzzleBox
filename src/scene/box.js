// The present and everything built into it.

import { clamp, scale } from "../../pixelfx/core/index.js";
import { SYMBOLS, MOUSEHOLE, SIDEPORT } from "../puzzle.js";
import { Maze } from "../maze.js";
import { bayer } from "./draw.js";
import { drawSymbol } from "./symbols.js";
import { drawRobin, drawRibbonPull, ribbonLine } from "./robin.js";
import { PAPER, PRINT, GOLD, BRASS, GREEN, RED, CREAM, WOOD, SNOW, FLAME, BELL, INK, WHITE, SHADE } from "./palette.js";

const { sin, cos, floor, abs, min, max, round, PI } = Math;

export const BOX = { x: 125, y: 88, w: 150, h: 90 };
export const SHUTTER = { x: 133, y: 98, w: 42, h: 23 };
export const CHECK = { x: 186, y: 109.5, r: 5 };
export const DOOR = { x: 220, y: 93, w: 42, h: 38 };
export const DIAL = { x: 241, y: 115, r: 14 };
export const DRAWER = { x: 160, y: 140, w: 80, h: 30 };
export const KEY = { x: 285, y: 108 };
export const FLINT = { x: 117.5, y: 124, w: 7.5, h: 12 };
export const KNOB = { lo: { x: 143, y: 158 }, hi: { x: 257, y: 158 } };
const RIBBON = { x: 193, w: 14 };

/** How far the lid sits above its seam. */
export const lidLift = (P) => (P.lid > 0.2 ? 5 : min(P.lid, 0.12) * 25) + 11 * P.lidLift;
/** The top of the drawer front. */
export const drawerTop = (P) => DRAWER.y + 70 * P.drawer + 2.2 * P.give;

// a beam of light, fading out along its length
const BEAM = [0.12, 0.25, 0.42, 0.6, 0.8, 1].map((k) => scale(FLAME[2], k));
let candle = 0;       // how much candlelight falls on the left of the box this frame

// ---------------------------------------------------------------- materials

// wrapping paper: little cream stars in staggered rows. The print is anchored to (px, py), so it moves with the box
// and carries on across the drawer front.
function paper(g, x, y, w, h, lift = 0, px = x, py = y, pw = w, ph = h) {
  const x0 = max(g.c0, round(g.X(x))), x1 = min(g.c1, round(g.X(x + w))), y0 = max(g.r0, round(g.Y(y))), y1 = min(g.r1, round(g.Y(y + h)));
  for (let sx = x0; sx < x1; sx++) {
    const u = g.roomX(sx + 0.5) - px, col = floor(u / 9), f = 1 - u / pw;
    DU[sx] = abs(u - col * 9 - 4.5);
    ODD[sx] = col & 1;
    LIT[sx] = 2.5 + lift + candle * 1.5 * f * f - 0.8 * (1 - f) ** 3;
  }
  for (let sy = y0; sy < y1; sy++) {
    const v = g.roomY(sy + 0.5) - py, sh = (1.1 * v) / ph;
    const a = abs(((v % 10) + 10) % 10 - 4.5), b = abs((((v + 5) % 10) + 10) % 10 - 4.5);
    for (let sx = x0, i = sy * g.w + x0; sx < x1; sx++, i++) {
      const du = DU[sx], dv = ODD[sx] ? b : a, n = (LIT[sx] - sh + bayer(sx, sy) * 0.7) | 0;
      g.C[i] = du + dv < 1.15 || (du < 0.5 && dv < 2.1) || (dv < 0.5 && du < 2.1) ? PRINT[n < 1 ? 0 : n > 4 ? 3 : n - 1] : PAPER[n < 0 ? 0 : n > 5 ? 5 : n];
    }
  }
}
const DU = new Float32Array(2048), ODD = new Uint8Array(2048), LIT = new Float32Array(2048);
function paperBox(g, x, y, w, h, lift) {
  g.box(x - g.hair, y - g.hair, w + 2 * g.hair, h + 2 * g.hair, INK);
  paper(g, x, y, w, h, lift);
}
// a satin band, lit down one side
const SATIN = [1, 3, 4, 5, 4, 3, 3, 2, 2, 1];
function ribbon(g, x, y, w, h) {
  g.box(x - g.hair * 0.8, y, w + g.hair * 1.6, h, GOLD[0]);
  g.box(x, y, w, h, (px) => GOLD[SATIN[clamp(floor(((px - x) / w) * 10), 0, 9)]]);
}
const brassRing = (g, x, y, r, face, lw = 1.6) => {
  g.disk(x, y, r + g.hair, INK);
  g.disk(x, y, r, (px, py) => BRASS[(px - x) + (py - y) < -r * 0.5 ? 5 : (px - x) + (py - y) < r * 0.4 ? 3 : 2]);
  g.disk(x, y, r - lw, INK);
  g.disk(x, y, r - lw - g.hair * 0.6, face);
};
// a raised brass-edged frame around a fitting
function bezel(g, x, y, w, h, m = 3) {
  g.box(x - m - g.hair, y - m - g.hair, w + 2 * (m + g.hair), h + 2 * (m + g.hair), INK);
  g.box(x - m, y - m, w + 2 * m, h + 2 * m, BRASS[2]);
  g.box(x - m, y - m, w + 2 * m, max(g.hair, m * 0.35), BRASS[4]);
  g.box(x - m, y - m, max(g.hair, m * 0.35), h + 2 * m, BRASS[4]);
  g.box(x - m, y + h + m * 0.65, w + 2 * m, m * 0.35, BRASS[1]);
  if (g.k > 1.6) for (const [sx, sy] of [[x - m / 2, y - m / 2], [x + w + m / 2, y - m / 2], [x - m / 2, y + h + m / 2], [x + w + m / 2, y + h + m / 2]]) {
    g.disk(sx, sy, 0.9, BRASS[1]);
    g.box(sx - 0.7, sy - 0.15, 1.4, 0.3, INK);
  }
}

// ---------------------------------------------------------------- slot

function drawSlot(g, P, t) {
  const { w, h } = SHUTTER, x = SHUTTER.x + P.slotShake * sin(t * 71) * 1.2, y = SHUTTER.y, sw = w / 3, n = SYMBOLS.length;
  bezel(g, x, y, w, h);
  g.box(x, y, w, h, INK);
  for (let i = 0; i < 3; i++) {
    const rx = x + i * sw + 0.7, rw = sw - 1.4, base = floor(P.reel[i]), frac = P.reel[i] - base;
    g.clip(rx, y + 0.7, rw, h - 1.4);
    // a drum: bright where it faces us, dark where it curves away
    g.box(rx, y, rw, h, (px, py, sx, sy) => {
      const v = abs((py - y) / h - 0.5) * 2;
      return CREAM[clamp(floor(4.5 - v * v * 3.4 + bayer(sx, sy) * 0.7), 0, 4)];
    });
    for (let j = -1; j < 2; j++) {
      const off = j - frac, yy = y + h / 2 + off * h;
      if (off > -1.1 && off < 1.1) drawSymbol(g, SYMBOLS[(((base + j) % n) + n) % n], rx + rw / 2, yy, 5.6);
      g.box(rx, yy + h / 2 - g.hair / 2, rw, g.hair, CREAM[1]);
    }
    g.unclip();
  }
  if (P.drawerUnlocked) for (const sy of [y, y + h]) g.lamp(x + w / 2, sy, 14, BELL.hi[3], 0.25);
  // the roller shutter: slats, and a lip with a finger grip along its bottom edge
  const cover = h * (1 - P.shutter);
  if (cover > 0.3) {
    const by = y + cover;
    g.clip(x, y, w, cover);
    g.box(x, y, w, cover, (px, py) => {
      const s = (((by - py) % 3.4) + 3.4) % 3.4;
      return s < 0.5 ? GREEN[0] : s < 1.4 ? GREEN[1] : s < 2.7 ? GREEN[2] : GREEN[3];
    });
    const lip = min(4, cover);
    g.box(x, by - lip, w, lip, BRASS[1]);
    g.box(x, by - lip, w, lip * 0.75, BRASS[3]);
    g.box(x, by - lip, w, lip * 0.25, BRASS[5]);
    g.box(x + w / 2 - 6, by - lip * 0.6, 12, lip * 0.4, BRASS[1]);
    g.unclip();
  }
  // the check button: raised, pushes in, and stays in and lit once the code is right
  const b = CHECK, down = P.drawerUnlocked || P.press.check, r = b.r - (down ? 0.6 : 0);
  g.disk(b.x, b.y + 0.4, b.r + 0.8, INK);
  g.disk(b.x, b.y, b.r + 0.4, BRASS[2]);
  g.disk(b.x, b.y, r - 0.5, P.drawerUnlocked ? GREEN[4] : down ? GREEN[2] : GREEN[3]);
  if (!down) g.oval(b.x, b.y - 1.9, 2.9, 1.2, GREEN[4]);
  const m = down ? 0.9 : 1;
  g.path([[b.x - 2.3 * m, b.y + 0.2], [b.x - 0.6 * m, b.y + 1.9 * m], [b.x + 2.4 * m, b.y - 1.7 * m]], 1.2, WHITE);
  if (P.drawerUnlocked) g.lamp(b.x, b.y, 12, GREEN[4], 0.5);
}

// ---------------------------------------------------------------- door with the dial

function drawDoor(g, P, t) {
  const d = DOOR;
  bezel(g, d.x, d.y, d.w, d.h, 2);
  // the hollow she sleeps in, lined with straw
  if (P.door > 0.01) {
    g.box(d.x, d.y, d.w, d.h, (x, y, sx, sy) => WOOD[clamp(floor(0.4 + ((y - d.y) / d.h) * 2 + bayer(sx, sy) * 0.6), 0, 3)]);
    g.clip(d.x, d.y, d.w, d.h);
    g.oval(d.x + 19, d.y + d.h + 1, 24, 7, GOLD[1]);
    // loose stalks, lying every which way
    for (let i = 0; i < 20; i++) {
      const sx = d.x + 1 + ((i * 13) % 37), up = 1 + ((i * 7) % 5), run = ((i % 2 ? -1 : 1) * (5 + ((i * 3) % 4)));
      g.stroke(sx, d.y + d.h - 1, sx + run, d.y + d.h - 1 - up, g.hair, GOLD[2 + (i % 3)]);
    }
    if (P.birdState === "inside") {
      drawRobin(g, P, t);
      g.oval(d.x + 19, d.y + d.h + 1, 20, 3.4, GOLD[2]);
      g.lamp(d.x + 20, d.y + 22, 30, FLAME[1], 0.22 * P.door);
    }
    g.unclip();
  } else g.box(d.x, d.y, d.w, d.h, INK);

  // the door, hinged on its right side, turning away as it opens
  const a = max(0, P.door) * 1.95, hx = d.x + d.w + P.doorShake * sin(t * 70) * 1.5, fx = hx - d.w * cos(a), bulge = 5 * sin(a);
  const y0 = d.y, y1 = d.y + d.h, quad = [[hx, y0], [fx, y0 - bulge], [fx, y1 + bulge], [hx, y1]], back = a > PI / 2;
  g.shape(quad, back ? WOOD[4] : GREEN[2]);
  g.path(quad, 1.2, INK, 1, true);
  for (const hy of [y0 + 8, y1 - 8]) {
    g.box(hx - 2.4, hy - 3.6, 4.8, 7.2, INK);
    g.box(hx - 1.8, hy - 3, 3.6, 6, BRASS[3]);
  }
  const sq = cos(a);
  if (sq >= 0.15) {
    // inset panel, then the dial, squashed as the door turns
    const mx = (p) => hx - (hx - p) * sq, ins = 2.6;
    if (sq > 0.95) {
      g.path([[d.x + ins, y0 + ins], [d.x + d.w - ins - 1.5, y0 + ins]], g.hair, GREEN[4]);
      g.path([[d.x + ins, y0 + ins], [d.x + ins, y1 - ins]], g.hair, GREEN[4]);
      g.path([[d.x + ins, y1 - ins], [d.x + d.w - ins - 1.5, y1 - ins], [d.x + d.w - ins - 1.5, y0 + ins]], g.hair, GREEN[1]);
    }
    const cx = mx(DIAL.x), cy = DIAL.y, r = DIAL.r;
    const disc = (q, c) => g.oval(cx, cy, q * sq, q, c);
    disc(r + 0.9, INK);
    disc(r, (x, y) => BRASS[(x - cx) / sq + (y - cy) < -6 ? 5 : (x - cx) / sq + (y - cy) < 6 ? 3 : 2]);
    disc(r - 1.8, INK);
    disc(r - 2.2, (x, y) => CREAM[y - cy > 6 ? 2 : 3]);
    const spoke = (deg, r0, r1, w, c) => {
      const q = (deg * PI) / 180;
      g.stroke(cx + sin(q) * r0 * sq, cy - cos(q) * r0, cx + sin(q) * r1 * sq, cy - cos(q) * r1, w, c);
    };
    for (let i = 0; i < 8; i++) spoke(i * 45, r - 5, r - 2.8, i ? 0.9 : 1.4, i ? INK : RED[1]);
    // a small 1 above the top mark, so it's clear where the numbers start
    if (sq > 0.95) g.words("1", cx, y0 + 0.2 + (g.k > 2 ? 0.4 : 0), CREAM[4], { s: 0.8, font: "mini" });
    spoke(P.dial, -4, r - 5.4, 2.6, INK);
    spoke(P.dial, -3.4, r - 6, 1.3, RED[2]);
    disc(3.4, INK);
    disc(2.6, BRASS[3]);
    disc(1.2, BRASS[5]);
  }
  // three lamps under the door, one lighting for each number of the combination
  for (let i = 0; i < 3; i++) {
    const x = d.x + d.w / 2 + (i - 1) * 9, y = y1 + 5.6, on = i < P.dialIn;
    g.disk(x, y, 2.4, INK);
    g.disk(x, y, 1.7, on ? FLAME[2] : WOOD[2]);
    if (on) g.lamp(x, y, 9, FLAME[1], 0.8);
    else g.box(x - 0.8, y - 1, 0.7, 0.7, WOOD[5]);
  }
}

// ---------------------------------------------------------------- the side window and its marble

/** A small silver ball with a shine. */
export function silverBall(g, x, y, r) {
  g.disk(x, y, r + g.hair, INK);
  g.disk(x, y, r, (px, py) => {
    const d = (px - x + r * 0.3) ** 2 + (py - y + r * 0.3) ** 2;
    return d < r * 0.6 ? SNOW[3] : d < r * 2.2 ? SNOW[2] : d < r * 5 ? SNOW[1] : SNOW[0];
  });
  g.disk(x - r * 0.35, y - r * 0.4, Math.max(0.6, r * 0.22), WHITE);
}

// The little round window in the box's right side. After the maze the marble sits behind it; touched, a brass magnet
// comes down onto it.
function drawSideport(g, P, ox) {
  const x = SIDEPORT.x + ox, y = SIDEPORT.y, r = SIDEPORT.r;
  brassRing(g, x, y, r + 1.6, BRASS[3], 1.5);
  g.disk(x, y, r, WOOD[0]);
  if (P.marble === "side" || P.marble === "hooked") {
    silverBall(g, x, y + 1, 3.4);
    if (P.marble === "hooked") {
      g.box(x - 1.4, y - r, 2.8, 2.8, INK);
      g.box(x - 0.9, y - r, 1.8, 2.2, RED[2]);
    }
  }
  g.soft = 0.25;
  g.disk(x, y, r, SNOW[1]);
  g.soft = 0;
  g.stroke(x - 3, y - 0.5, x - 1, y - 2.6, 0.8, WHITE);
}

// ---------------------------------------------------------------- key, knobs, bells

function drawKey(g, P) {
  // the shaft comes out of the box's side; the butterfly turns about it, so it seems to open and close
  const { x, y } = KEY, s = cos(P.keyAngle), front = sin(P.keyAngle) > 0, spread = 4 + 6 * abs(s);
  g.box(BOX.x + BOX.w, y - 4, 3.4, 8, INK);
  g.box(BOX.x + BOX.w, y - 3.2, 2.6, 6.4, BRASS[3]);
  g.box(BOX.x + BOX.w + 2, y - 1.8, 8, 3.6, INK);
  g.box(BOX.x + BOX.w + 2, y - 1, 8, 2, BRASS[4]);
  for (const side of [-1, 1]) {
    const cy = y + side * spread * 0.55, rr = max(2, 4.6 * abs(s) + 1.2), c = (side > 0) === front ? BRASS[4] : BRASS[3];
    g.oval(x + 4, cy, 4.6, rr + 0.8, INK);
    g.oval(x + 4, cy, 3.8, rr, c);
    if (rr > 3.4) {
      g.oval(x + 4, cy, 2, rr - 2.4, INK);
      g.oval(x + 4, cy, 1.4, rr - 3, PAPER[1]);
    }
  }
  g.box(x + 1, y - 1.6, 5, 3.2, INK);
  g.box(x + 1.4, y - 1, 4, 2, BRASS[5]);
}

// The flint button, sticking out of the side that faces the candle. It clicks in when pressed.
function drawFlint(g, P, bx) {
  const { y, w, h } = FLINT, out = w - (P.press.flint ? 3.4 : 0), x = bx - out;
  g.box(bx - 2.6, y - 1.6, 2.6, h + 3.2, INK);
  g.box(bx - 1.8, y - 0.8, 1.8, h + 1.6, BRASS[2]);
  g.box(x, y, out, h, INK);
  g.box(x + 0.8, y + 0.8, out - 0.8, h - 1.6, BRASS[3]);
  g.box(x + 0.8, y + 0.8, out - 0.8, 1.6, BRASS[5]);
  g.box(x + 0.8, y + 0.8, 1.4, h - 1.6, BRASS[5]);       // the face catches the light
  g.box(x + 0.8, y + h - 2.4, out - 0.8, 1.6, BRASS[2]);
}

function drawKnob(g, P, which) {
  const { x, y } = KNOB[which], down = P.press[which], c = BELL[which];
  brassRing(g, x, y, 7.4, c[1], 1.5);
  g.disk(x, y + (down ? 0 : -0.6), down ? 4.6 : 5, down ? c[1] : c[2]);
  if (!down) g.oval(x - 1.2, y - 2.4, 2.2, 1.2, c[4]);
  // a bell on each, so it's clear what it rings
  g.disk(x, y - 0.2, 1.9, c[0]);
  g.box(x - 2.4, y + 0.4, 4.8, 1.4, c[0]);
  g.disk(x, y + 2.4, 0.8, c[0]);
}

export const BELLS = { lo: { dx: 19, dy: -6, r: 7 }, hi: { dx: 141, dy: -5, r: 5 } };
function sleighBell(g, x, y, r, angle, c) {
  const L = r + 6, px = x, py = y - L, bx = px + sin(angle) * L, by = py + cos(angle) * L;
  // a little brass arch holds it off the lid
  g.path([[x - r - 2, y + r], [x - r - 1.4, py + 2], [x, py - 0.5], [x + r + 1.4, py + 2], [x + r + 2, y + r]], 2.2, INK);
  g.path([[x - r - 2, y + r], [x - r - 1.4, py + 2], [x, py - 0.5], [x + r + 1.4, py + 2], [x + r + 2, y + r]], 1, BRASS[3]);
  g.stroke(px, py, bx, by - r, g.hair, INK);
  g.disk(bx, by, r + g.hair, INK);
  g.disk(bx, by, r, (x1, y1) => {
    const q = (x1 - bx + y1 - by) / r;
    return c[q < -0.7 ? 3 : q < 0.5 ? 2 : 1];
  });
  g.stroke(bx - r * 0.6, by + r * 0.25, bx + r * 0.6, by + r * 0.25, g.hair, c[0]);
  for (const s of [-1, 1]) g.disk(bx + s * r * 0.6, by + r * 0.25, r * 0.17, c[0]);
  g.oval(bx - r * 0.35, by - r * 0.45, r * 0.26, r * 0.2, c[4]);
}

// ---------------------------------------------------------------- bow

// k = how full the loops are (1 = neatly tied). pulled = the robin has the right-hand end, which is drawn with her.
function drawBow(g, cx, y, k, t, s = 1, pulled = false) {
  if (k < 0.04) return;                  // all pulled out: she's taken it
  const u = 1 - k;
  // loose ends: tidy tails when tied, flopping down over the lid when undone
  if (pulled) {
    // the other end shortens as it's drawn in through the knot
    const q = min(1, k * 1.2);
    ribbonLine(g, cx - 2, y + 2, cx - 2 - 6 * q, y + 2 + 4 * q, 3);
    ribbonLine(g, cx - 2 - 6 * q, y + 2 + 4 * q, cx - 2 - 9 * q, y + 2 + 10 * q, 3);
  } else for (const d of [-1, 1]) {
    const mx = cx + d * (8 + 30 * u) * s, my = y + (6 + 1.5 * u + sin(t * 3 + d) * u * 0.4) * s;
    ribbonLine(g, cx + d * 2 * s, y + 2 * s, mx, my, 3 * s);
    ribbonLine(g, mx, my, cx + d * (11 + 60 * u) * s, y + (12 - 2.5 * u) * s, 3 * s);
  }
  if (k > 0.05) for (const d of [-1, 1]) {
    const lw = 10 * k * s, lh = 6.6 * k * s, ex = cx + d * (4 * s + lw), ey = y - 4.4 * k * s;
    g.oval(ex, ey, lw + g.hair, lh + g.hair, GOLD[0]);
    g.oval(ex, ey, lw, lh, (px, py) => GOLD[py < ey - lh * 0.35 ? 4 : py < ey + lh * 0.3 ? 3 : 2]);
    g.oval(ex + d * lw * 0.08, ey + lh * 0.12, lw * 0.55, lh * 0.46, GOLD[0]);
    g.oval(ex + d * lw * 0.14, ey + lh * 0.2, lw * 0.46, lh * 0.36, GOLD[1]);
  }
  g.panel(cx - 5 * s, y - 4 * s, 10 * s, 9 * s, GOLD[0], (px) => GOLD[px < cx - 1.5 * s ? 4 : px < cx + 2 * s ? 3 : 2]);
}

// ---------------------------------------------------------------- drawer and maze

function drawTray(g, P, ox, oy) {
  const T = Maze.TILE, ang = Maze.lean * 0.06;
  g.box(ox, oy, 80, 40, WOOD[1]);
  g.turn(ang, ox + 40, oy + 20);
  const felt = (x, y, sx, sy) => GREEN[bayer(sx, sy) > 0.75 ? 1 : 0];
  g.box(ox + 3, oy + 3, 74, 34, ang ? GREEN[0] : felt);
  const hole = Maze.GOAL;
  g.disk(ox + hole.x, oy + hole.y, 3.9, BRASS[3]);
  g.disk(ox + hole.x, oy + hole.y, 3.1, INK);
  drawSymbol(g, "star", ox + hole.x - 8, oy + hole.y, 2, { flat: GOLD[4] });
  const isWall = (ch) => ch === "#" || ch === "^" || (ch >= "a" && ch <= "z");
  Maze.MAP.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (!isWall(row[c])) continue;
      let e = c;
      while (isWall(row[e + 1])) e++;
      const x = ox + c * T, y = oy + r * T, w = (e - c + 1) * T;
      g.box(x, y, w, T, WOOD[3]);
      const open = Maze.MAP[r - 1]?.[c + (e > c ? 1 : 0)] === "." || Maze.MAP[r - 1]?.[e] === ".";
      if (open) g.box(x, y, w, 1.1, WOOD[6]);
      if (Maze.MAP[r + 1]?.[c] === "." || Maze.MAP[r + 1]?.[e] === ".") g.box(x, y + T - 0.7, w, 0.7, WOOD[1]);
      c = e;
    }
    for (let c = 0; c < row.length; c++) {
      const ch = row[c], x = ox + c * T, y = oy + r * T;
      if (ch === "^") {
        // where the marble drops in from the works: a dark chute in the ceiling
        g.box(x + 1, y, 2, 3.2, INK);
      } else if (Maze.LINKS[ch]) {
        // a wall button: brass, pushed into the wall while it's pressed
        const dir = c === 0 ? -1 : 1, push = (Maze.pressed[ch] || 0) * 1.6 * dir;
        const bx = dir < 0 ? x + 1.2 + push : x + push;
        g.box(bx, y + 0.5, 2.8, T - 1, INK);
        g.box(bx + 0.4, y + 0.9, 2, T - 1.8, BRASS[r % 3 === 1 ? 4 : 3]);
      } else if (ch >= "1" && ch <= "9" && row[c - 1] !== ch) {
        // a gate: a brass bar across the gap that slides away into the floor on its right
        const gate = +ch, w = 2 * T, bw = w * (1 - Maze.gateAnim[gate]);
        g.box(x, y, w, T, INK);
        if (bw > 0.3) {
          g.box(x + w - bw, y, bw, T, BRASS[2]);
          g.box(x + w - bw, y, bw, 1, BRASS[4]);
        }
        // little rivets beside it, one per gate number, so the gates can be told apart
        for (let i = 1; i <= gate; i++) g.disk(x + w + 1.2 * i, y - 0.9, 0.45, GOLD[4]);
      }
    }
  });
  if (Maze.state === "rolling" || Maze.state === "falling") {
    const r = 2.9 * Maze.size, x = ox + Maze.x, y = oy + Maze.y;
    if (r > 0.4) {
      g.disk(x, y, r + g.hair * 0.5, INK);
      g.disk(x, y, r, (px, py) => {
        const s = sin(Maze.spin + (px - x) * 0.9 + (py - y) * 0.7);
        return s > 0.35 ? BELL.lo[3] : s < -0.5 ? BELL.lo[1] : BELL.lo[2];
      });
      g.disk(x - r * 0.35, y - r * 0.4, r * 0.28, WHITE);
    }
  }
  g.turn(0);
}

// the slip the marble pushes up, with the combination on it
function drawSlip(g, P, ox, oy) {
  if (P.slip <= 0.01) return;
  const x = ox + 7, y = oy + 4 + (1 - P.slip) * 38, w = 66, h = 32;
  g.box(x + 1.2, y + 1.2, w, h, SHADE);
  g.panel(x, y, w, h, CREAM[0], CREAM[4], g.hair);
  g.box(x + 3, y + 3, w - 6, g.hair, RED[2]);
  g.box(x + 3, y + h - 3 - g.hair, w - 6, g.hair, RED[2]);
  P.combo.forEach((n, i) => {
    g.words(String(n), x + ((i + 0.5) * w) / 3, y + h / 2 - 8.4, INK, { s: 2.4 });
    if (i) g.box(x + (i * w) / 3, y + 7, g.hair, h - 14, CREAM[1]);
  });
}

function drawDrawer(g, P, t) {
  const d = DRAWER, sx = P.drawerShake * sin(t * 66) * 1.5, top = drawerTop(P), x = d.x + sx;
  g.box(d.x - g.hair, d.y - g.hair, d.w + 2 * g.hair, d.h + 2 * g.hair, INK);
  if (P.drawer > 0.01) {
    g.box(d.x, d.y, d.w, d.h, (px, py) => WOOD[py < d.y + 8 ? 0 : 1]);
    const trayH = top - (d.y + d.h);
    if (trayH > 0) {
      g.box(d.x - 1.5, d.y + d.h, d.w + 3, trayH, INK);
      g.clip(d.x, d.y + d.h, d.w, trayH);
      drawTray(g, P, d.x, top - Maze.H);
      drawSlip(g, P, d.x, top - Maze.H);
      g.unclip();
    }
    g.box(d.x - 1, top + d.h, d.w + 4, 3, SHADE, 0.5);
  }
  // the front: the box's own paper and ribbon carry on across it
  g.box(x - g.hair, top - g.hair, d.w + 2 * g.hair, d.h + 2 * g.hair, INK);
  paper(g, x, top, d.w, d.h, 0.35, x - 35, top - 52, 150, 90);
  g.box(x, top, d.w, 1, PAPER[4]);
  ribbon(g, RIBBON.x + sx, top, RIBBON.w, d.h);
  // a brass pull on each side of the ribbon
  for (const hx of [x + 17, x + 63]) {
    const hy = top + 17;
    for (const p of [-7, 7]) {
      g.disk(hx + p, hy - 2, 2.5, INK);
      g.disk(hx + p, hy - 2, 1.8, BRASS[3]);
    }
    g.path([[hx - 7, hy - 1], [hx - 5, hy + 3.5], [hx + 5, hy + 3.5], [hx + 7, hy - 1]], 3, INK);
    g.path([[hx - 7, hy - 1], [hx - 5, hy + 3.5], [hx + 5, hy + 3.5], [hx + 7, hy - 1]], 1.6, BRASS[4]);
  }
  // the turn latch: upright it holds the drawer to the box; the right code swings it flat
  const px = x + 62, py = top + 5.5, a = P.latch * (PI / 2), s = sin(a), c = cos(a);
  g.stroke(px + s * 2.6, py + c * 2.6, px - s * 9, py - c * 9, 3.4, INK);
  g.stroke(px + s * 2.6, py + c * 2.6, px - s * 9, py - c * 9, 2, P.latch > 0.5 ? BRASS[3] : RED[2]);
  g.disk(px, py, 2.2, INK);
  g.disk(px, py, 1.5, BRASS[5]);
}

// ---------------------------------------------------------------- lid and what's inside

function drawRays(g, P, t) {
  if (P.rays <= 0.01) return;
  for (let i = 0; i < 9; i++) {
    const a = ((-64 + i * 16 + sin(t * 0.8 + i) * 4) * PI) / 180, L = (135 + 40 * sin(t * 2 + i * 1.7)) * P.rays, w = 0.07;
    g.shine = i % 2 ? 0.2 : 0.36;
    g.shape([[200, 88], [200 + sin(a - w) * L, 88 - cos(a - w) * L], [200 + sin(a + w) * L, 88 - cos(a + w) * L]], (x, y) => {
      const q = 1 - Math.hypot(x - 200, y - 88) / L;
      return q > 0 ? BEAM[min(5, floor(q * 7))] : 0;
    });
  }
  g.shine = 0;
  g.lamp(200, 80, 130 * P.rays, FLAME[1], 0.45);
}

function drawOpenLid(g, P, bx, t) {
  const hgt = 70 * P.lid, lx = bx - 4, LW = BOX.w + 8, top = BOX.y - hgt;
  g.box(lx - g.hair, top - g.hair, LW + 2 * g.hair, hgt + g.hair, INK);
  g.box(lx, top, LW, hgt, (x, y, sx, sy) => PAPER[clamp(floor(0.6 + ((y - top) / hgt) * 2.6 + bayer(sx, sy) * 0.6), 0, 3)]);
  g.box(lx + 3, top + 3, LW - 6, g.hair, GOLD[2]);
  if (P.popCard > 0.02) {
    const ch = 60 * P.popCard, cx = bx + 15, cy = BOX.y - ch;
    g.panel(cx, cy, 120, ch, INK, (x, y, sx, sy) => SNOW[clamp(floor(0.8 + ((y - cy) / 60) * 1.8 + bayer(sx, sy) * 0.5), 0, 3)]);
    g.clip(cx + 1, cy + 1, 118, max(0, ch - 1));
    g.oval(bx + 45, BOX.y + 6, 50, 20, WHITE);
    g.oval(bx + 115, BOX.y + 8, 44, 18, SNOW[2]);
    g.unclip();
    drawSymbol(g, "star", bx + 75, BOX.y - 50 * P.popCard, 8.5 * P.popCard);
    g.lamp(bx + 75, BOX.y - 50 * P.popCard, 26, FLAME[2], 0.35);
    for (const x of [36, 114]) drawSymbol(g, "flake", bx + x, BOX.y - 44 * P.popCard, 6 * P.popCard);
  }
  if (P.inner > 0) {
    const iy = BOX.y - 30 * P.inner, w = 40;
    g.clip(0, -400, 400, 400 + BOX.y);
    g.box(bx + 55 - g.hair, iy - g.hair, w + 2 * g.hair, 40, INK);
    g.box(bx + 55, iy, w, 40, (x, y) => GREEN[(floor((x - bx + y) / 5) & 1) + 2]);
    ribbon(g, bx + 71, iy, 8, 40);
    g.unclip();
    drawBow(g, bx + 75, iy - 1, 1, t, 0.62);
  }
  if (P.popTrees > 0.02) for (const tx of [bx + 32, bx + 118]) {
    const s = 14 * P.popTrees;
    drawSymbol(g, "tree", tx, BOX.y - s * 0.95, s + g.hair, { flat: INK });
    drawSymbol(g, "tree", tx, BOX.y - s * 0.95, s);
  }
}

function drawLid(g, P, bx, t) {
  const lx = bx - 4 + P.lidShake * sin(t * 60) * 1.5, LW = BOX.w + 8, lift = lidLift(P), ly = BOX.y - 12 - lift;
  if (lift > 0.2) {
    g.box(lx + 2, BOX.y - lift, LW - 4, lift + 0.6, INK);
    g.box(lx + 4, BOX.y - lift, LW - 8, lift, (x, y, sx, sy) => FLAME[clamp(floor(1.2 + sin(t * 11 + x * 0.05) * 0.6 + bayer(sx, sy) * 1.4), 0, 3)]);
  }
  if (P.leak > 0.02) {
    for (let i = 0; i < 7; i++) {
      const x = lx + 14 + i * 22, L = (8 + 13 * P.leak) * (0.7 + 0.3 * sin(t * 17 + i * 2.3));
      g.shine = min(0.6, 0.35 * P.leak + 0.15);
      g.shape([[x - 2, BOX.y - lift], [x + 3, BOX.y - lift], [x + 6, ly - L], [x - 5, ly - L]], (px, py) => BEAM[clamp(floor((1 - (ly - py) / L) * 5), 0, 5)]);
    }
    g.shine = 0;
    g.lamp(200, BOX.y - lift / 2, 110, FLAME[1], 0.3 * P.leak);
  }
  paperBox(g, lx, ly, LW, 12, 0.8);
  g.box(lx, ly, LW, 1, PAPER[5]);
  ribbon(g, RIBBON.x + (lx - BOX.x + 4), ly, RIBBON.w, 12);
  const { lo, hi } = BELLS;
  sleighBell(g, lx + lo.dx, ly + lo.dy, lo.r, P.swing.lo.a, BELL.lo);
  sleighBell(g, lx + hi.dx, ly + hi.dy, hi.r, P.swing.hi.a, BELL.hi);
  drawBow(g, 200 + (lx - BOX.x + 4), ly, P.bow, t, 1, !!P.ribbon);
}

export function drawBox(g, P, t) {
  candle = min(1.1, P.light);
  const ox = P.boxShake * sin(t * 70) * 2, bx = BOX.x + ox;
  drawRays(g, P, t);
  if (P.lid > 0.21) drawOpenLid(g, P, bx, t);
  paperBox(g, bx, BOX.y, BOX.w, BOX.h, 0);
  g.box(bx, BOX.y, BOX.w, 2.4, SHADE, 0.55);            // the lid's shadow
  ribbon(g, RIBBON.x + ox, BOX.y, RIBBON.w, BOX.h);
  if (P.lid <= 0.21) drawLid(g, P, bx, t);
  drawSlot(g, P, t);
  drawDoor(g, P, t);
  drawKey(g, P);
  drawFlint(g, P, bx);
  drawKnob(g, P, "lo");
  drawKnob(g, P, "hi");
  drawSideport(g, P, ox);
  // a little arch at the foot of the box front, where a marble could roll in
  const mh = MOUSEHOLE.x + ox;
  g.oval(mh, MOUSEHOLE.y - 6, 6.6, 6.6, INK);
  g.box(mh - 6.6, MOUSEHOLE.y - 6, 13.2, 6, INK);
  g.oval(mh, MOUSEHOLE.y - 6, 5.4, 5.4, SHADE);
  g.box(mh - 5.4, MOUSEHOLE.y - 6, 10.8, 6, SHADE);
  drawDrawer(g, P, t);
  if (P.lid > 0.21) g.lamp(200, BOX.y, 90, FLAME[1], 0.3 * P.rays);
  if (P.birdState !== "inside") {
    drawRibbonPull(g, P, "back");
    drawRobin(g, P, t);
    drawRibbonPull(g, P, "front");
  }
}
