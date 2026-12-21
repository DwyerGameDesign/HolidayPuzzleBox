// The room behind the present: the wall with its candlelight and shadows, table, fairy lights, window and candle.

import { clamp, mix, createFrame, clearFrame, painterFor } from "../../pixelfx/core/index.js";
import * as snow from "../../pixelfx/fx/weather/snow.js";
import { wick, speck, shadowFocus, flameTip, baublePos, CODE, CANDLE_OK, TABLE_Y, THREAD, BAUBLE_R } from "../puzzle.js";
import { WallRun } from "../wallrun.js";
import { silverBall } from "./box.js";
import { bayer } from "./draw.js";
import { drawSymbol } from "./symbols.js";
import { WALL, WOOD, BRASS, GREEN, RED, CREAM, SNOW, NIGHT, FLAME, BELL, BULBS, INK, WHITE } from "./palette.js";

const { sin, cos, floor, hypot, PI } = Math;
const CANDLE_X = 80;
export const WINDOW = { x: 316, y: 26, w: 68, h: 48 };

// ---------------------------------------------------------------- wall

// How much candlelight each pixel of wall loses to the shadows of the signs. A blurry shadow really is one: many
// faint copies spread apart, pulled together as the candle comes to the right height.
const COPIES = 18;
let level = new Float32Array(0), mark = new Uint16Array(0);
const max0 = (v) => Math.max(0, v);
function castShadows(g, P, t) {
  if (level.length !== g.w * g.h) {
    level = new Float32Array(g.w * g.h);
    mark = new Uint16Array(g.w * g.h);
  }
  level.fill(0);
  if (P.light < 0.05) return;
  const focus = shadowFocus(), blur = 1 - focus;
  const d = P.candleH - (CANDLE_OK[0] + CANDLE_OK[1]) / 2;
  if (d > 0 && focus <= 0.02) return;
  mark.fill(0);
  const sz = Math.max(0.5, 1 - d * 1.2);                                        // low flame, big shadow
  const sway = (sin(t * 13) * 0.5 + sin(t * 7) * 0.4) * (1 + blur * 2);
  const breathe = 1 + sin(t * 9) * 0.015;
  const dark = (d < 0 ? 0.9 + 0.1 * focus : Math.min(1, focus * 1.4));
  let id = 0;
  CODE.forEach((sym, i) => {
    const cx = CANDLE_X - 5 + ((i - 1) * 29 - sway * (i - 1) * 0.5) * sz - sway;
    const cy = 86 + d * (d < 0 ? 20 : 25) - (i === 1 ? 7 : 0) * sz;
    for (let n = 0; n < COPIES; n++) {
      const a = n * 2.4, r = (0.8 + 3 * blur + 6.5 * blur * blur) * Math.sqrt((n + 0.3) / COPIES) * (0.4 + 0.6 * sz);
      g.shadeMap = { level, mark, id: ++id, amount: dark / COPIES };
      drawSymbol(g, sym, cx + cos(a) * r, cy + sin(a) * r * 2, 12 * sz * breathe, { flat: 1, kx: 1.05, ky: 1.3 + max0(-d) * 0.9 });
    }
  });
  g.shadeMap = null;
}

function drawWall(g, P, t) {
  castShadows(g, P, t);
  const [fx, wy] = wick(), fy = wy - 12, lit = P.light;
  const R = 112 * (1 + sin(t * 9) * 0.012 + sin(t * 23) * 0.008) * Math.sqrt(Math.max(0, lit)), K = 7.4 * Math.min(1.15, lit);
  const yEnd = Math.min(g.h, Math.ceil(g.Y(TABLE_Y))), C = g.C, w = g.w, R2 = R * R;
  // the paper's broad stripes, and how far each column is from the middle of one, worked out once per column
  if (cols.length !== w) cols = Array.from({ length: w }, () => ({}));
  for (let sx = 0; sx < w; sx++) {
    const x = g.roomX(sx + 0.5), u = ((x % 24) + 24) % 24;
    Object.assign(cols[sx], { v: -Math.abs(x - 210) * 0.0022 + (u < 12 ? 0.42 : 0), low: u < 1 ? -0.5 : u < 12 ? -0.42 : 0, m: Math.abs(u - 6), odd: floor(x / 24) & 1, dx2: (x - fx) ** 2 });
  }
  for (let sy = 0; sy < yEnd; sy++) {
    const y = g.roomY(sy + 0.5), dy2 = (y - fy) ** 2, below = y > 163;
    // dimmer toward the ceiling and the table, with a rail across
    const base = 1.47 - Math.abs(y - 96) * 0.0065 + (y > 160 && y < 162.2 ? 0.8 : y > 162.2 && y < 163.4 ? -0.8 : 0);
    const m0 = Math.abs(((y % 18) + 18) % 18 - 9), m1 = Math.abs((((y + 9) % 18) + 18) % 18 - 9);
    for (let sx = 0, i = sy * w; sx < w; sx++, i++) {
      const c = cols[sx], d2 = c.dx2 + dy2;
      let v = base + c.v;
      if (below) v += c.low;
      else if (c.m + (c.odd ? m1 : m0) < 2) v += 0.55;
      if (d2 < R2) {
        const s = level[i];
        v += K * FALLOFF[(d2 / R2) * 256 | 0] * (1 - 0.93 * s) - (lit > 1 ? 1 : lit) * 1.3 * s;
      }
      const n = floor(v + bayer(sx, sy) * 0.75);
      C[i] = WALL[n < 0 ? 0 : n > 10 ? 10 : n];
    }
  }
}
let cols = [];
const FALLOFF = Float32Array.from({ length: 257 }, (_, i) => (1 - Math.sqrt(i / 256)) ** 1.25);

// ---------------------------------------------------------------- table

const hash = (a, b) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5; return s - floor(s); };
const PLANKS = [0, 5, 13, 24, 39, 60, 90, 130, 190, 400];           // board edges below the table's far side
function drawTable(g, P) {
  const lit = Math.min(1.15, P.light), y0 = Math.max(0, Math.round(g.Y(TABLE_Y))), C = g.C, w = g.w;
  for (let sy = y0; sy < g.h; sy++) {
    const y = g.roomY(sy + 0.5), d = y - TABLE_Y;
    let p = 0;
    while (PLANKS[p + 1] <= d) p++;
    const seam = d - PLANKS[p] < g.hair && p > 0, edge = d < 1.6;
    const base = 1.6 + hash(p, 3) * 0.7 + Math.min(0.8, d * 0.012);
    for (let sx = 0, i = sy * w; sx < w; sx++, i++) {
      const x = g.roomX(sx + 0.5);
      let v = base;
      const len = 90 + p * 14, cell = floor((x + p * 37) / len), off = (x + p * 37) - cell * len;
      v += hash(cell, p) * 0.6 - 0.3;
      if (hash(floor(x / (5 + p)), floor(d / 1.5)) > 0.8) v -= 0.45;   // grain
      if (off < g.hair && p) v -= 1;
      if (lit > 0.02) v += 4.2 * lit * Math.max(0, 1 - hypot((x - CANDLE_X) / 105, d / 46)) ** 1.3;
      // the present and the candle rest on it
      if (d < 7) {
        const s = Math.max(x > 119 ? 0 : 1 - (119 - x) / 10, x < 281 ? 0 : 1 - (x - 281) / 14);
        if (x > 119 && x < 281) v -= 1.6 * (1 - d / 7);
        else if (s > 0) v -= 1.2 * s * (1 - d / 7);
      }
      if (edge) v += 1.3;
      else if (seam) v -= 1.2;
      const n = floor(v + bayer(sx, sy) * 0.6);
      C[i] = WOOD[n < 0 ? 0 : n > 7 ? 7 : n];
    }
  }
}

// ---------------------------------------------------------------- fairy lights

const HOOKS = [-160, -60, 0, 110, 220, 300, 400, 500, 600];
function stringY(x) {
  for (let i = 0; i < HOOKS.length - 1; i++) {
    const a = HOOKS[i], b = HOOKS[i + 1];
    if (x < a || x > b) continue;
    const u = (x - a) / (b - a);
    return 6 + 40 * u * (1 - u) * ((b - a) / 110);
  }
  return 6;
}
// which bell a bulb hangs over, if it's close enough to flash for it
const bellOver = (x) => (Math.abs(x - 262) <= 22 ? "hi" : Math.abs(x - 140) <= 22 ? "lo" : null);

function drawFairyLights(g, P, t) {
  for (let x = -120; x < 520; x += 4) g.stroke(x, stringY(x), x + 4, stringY(x + 4), 1, GREEN[1]);
  // while the robin sings, the string goes quiet and only the bulbs over the matching bell flash
  const song = P.singT > 0 && P.birdState === "lid";
  let n = -7;
  for (let x = 10 - 18 * 7; x < 520; x += 18) {
    n++;
    const y = stringY(x) + 2, bell = bellOver(x);
    const flash = song && P.bulbT > 0 && P.bulb === bell;
    const lit = song ? flash
      : P.solved && P.cheerT > 0 ? sin(t * 8 - n * 0.9) > -0.2                 // solved: a happy chase forever
      : P.cheerT > 0 ? Math.abs(n - ((1.2 - P.cheerT) / 1.2) * 26) < 3       // one chase across
      : sin(t * 1.3 + n * 2.1) > 0.2;                                      // slow random twinkle
    const c = bell ? BELL[bell][2] : BULBS[(n * 2 + 70) % 5];
    g.box(x - 1.5, y - 1, 3, 3, GREEN[2]);
    const r = flash ? 1.35 : 1;
    g.oval(x, y + 5.5, 3.2 * r, 4.2 * r, INK);
    g.oval(x, y + 5.5, 2.4 * r, 3.4 * r, lit ? c : mix(c, WALL[1], 0.62));
    if (lit) {
      g.oval(x - 0.6, y + 4.4, 1 * r, 1.3 * r, mix(c, WHITE, 0.75));
      g.lamp(x, y + 6, flash ? 30 : 15, c, flash ? 1 : 0.55);
    }
  }
}

// ---------------------------------------------------------------- window

function drawWindow(g, P, t) {
  const w = WINDOW, shake = P.windowShake * sin(t * 70) * 1.2;
  g.box(w.x - 5, w.y - 5, w.w + 10, w.h + 10, INK);
  g.box(w.x - 4, w.y - 4, w.w + 8, w.h + 8, CREAM[1]);
  g.box(w.x - 4, w.y - 4, w.w + 8, 1.4, CREAM[3]);
  g.box(w.x - 1, w.y - 1, w.w + 2, w.h + 2, INK);

  g.clip(w.x, w.y, w.w, w.h);
  g.box(w.x, w.y, w.w, w.h, (x, y, sx, sy) => NIGHT[clamp(floor(((y - w.y) / w.h) * 3.6 + bayer(sx, sy) * 0.8), 0, 4)]);
  for (let i = 0; i < 16; i++) {                                   // stars
    const x = w.x + hash(i, 1) * w.w, y = w.y + hash(i, 2) * 26;
    if (sin(t * (1 + hash(i, 3)) + i) > -0.5) g.box(x, y, 0.6, 0.6, SNOW[hash(i, 4) > 0.6 ? 3 : 1]);
  }
  g.disk(w.x + 48, w.y + 14, 7, CREAM[4]);
  g.disk(w.x + 51, w.y + 11.5, 6, NIGHT[1]);
  g.lamp(w.x + 46, w.y + 15, 22, SNOW[1], 0.35);
  // a village under the snow
  g.oval(w.x + 8, w.y + 50, 34, 14, NIGHT[3]);
  g.oval(w.x + 58, w.y + 52, 38, 13, NIGHT[4]);
  for (const [hx, hy, s] of [[12, 37, 1], [26, 39, 0.8], [52, 41, 1.1]]) {
    const x = w.x + hx, y = w.y + hy;
    g.box(x - 3 * s, y - 3 * s, 6 * s, 5 * s, NIGHT[0]);
    g.shape([[x - 4.4 * s, y - 2.8 * s], [x, y - 7 * s], [x + 4.4 * s, y - 2.8 * s]], SNOW[2]);
    g.box(x - 0.9 * s, y - 1.6 * s, 1.8 * s, 1.8 * s, FLAME[2]);
    g.lamp(x, y - 0.6 * s, 6 * s, FLAME[1], 0.5);
  }
  for (const [tx, ty, s] of [[3, 41, 4], [37, 43, 5], [64, 43, 4.5]]) drawSymbol(g, "tree", w.x + tx, w.y + ty - s, s, { flat: NIGHT[1] });
  // PixelFX snow, falling onto the sill
  drawSnow(g, w, t);
  // the robin, a speck flying off over the snow
  if (P.birdState === "gone" && P.goneT < 2.5) {
    const u = P.goneT / 2.5, [bx, by] = speck(), s = 3 - u * 1.6;
    const up = sin(P.goneT * 30) * s;
    g.oval(bx, by, s, s * 0.6, RED[2]);
    g.stroke(bx, by, bx - s, by - up, 1, WOOD[4]);
    g.stroke(bx, by, bx + s * 0.6, by - up, 1, WOOD[4]);
  }
  g.unclip();

  // two panes on side hinges, swinging in toward the room; open, they fold to slim strips at the sides
  const ang = clamp(P.window) * 1.4, pw = (w.w / 2) * cos(ang), bulge = 6 * sin(ang);
  for (const side of [-1, 1]) {
    const hx = side < 0 ? w.x : w.x + w.w, fx = hx - side * pw + shake, y0 = w.y, y1 = w.y + w.h, mid = (y0 + y1) / 2;
    const quad = [[hx, y0], [fx, y0 - bulge], [fx, y1 + bulge], [hx, y1]];
    g.soft = 0.34;
    g.shape(quad, SNOW[1]);
    g.soft = 0.2;
    g.shape([[hx - side * pw * 0.2, y0], [hx - side * pw * 0.5, y0], [hx - side * pw * 0.85, y1], [hx - side * pw * 0.55, y1]], WHITE);
    g.soft = 0;
    // frost gathered in the corners
    if (P.window < 0.5) for (const [qx, qy, qs] of [[hx, y1, 13], [hx, y0, 8], [fx, y1, 7]]) {
      const inx = qx === hx ? -side : side, iny = qy === y1 ? -1 : 1;
      g.shape([[qx, qy], [qx + inx * qs, qy], [qx, qy + iny * qs * 0.7]], SNOW[2], 0.55);
    }
    const bar = (a, b, c, d) => {
      g.stroke(a, b, c, d, 3.4, INK);
      g.stroke(a, b, c, d, 2.2, CREAM[2]);
    };
    bar(hx, mid, fx, mid);
    bar((hx + fx) / 2, y0 - bulge / 2, (hx + fx) / 2, y1 + bulge / 2);
    g.path(quad, 4, INK, 1, true);
    g.path(quad, 2.4, CREAM[3], 1, true);
    for (const hy of [y0 + 7, y1 - 7]) g.box(hx - 1.5, hy - 2.5, 3, 5, BRASS[3]);
    // a little brass pull on the free edge
    g.disk(fx + side * 4.5, mid + 9, 2, INK);
    g.disk(fx + side * 4.5, mid + 9, 1.3, BRASS[4]);
  }
  // the catch: across both panes when it's fast, upright when it's free
  if (P.window < 0.06) {
    const cx = w.x + w.w / 2 - 3, cy = w.y + w.h / 2 - 9, a = P.latchTurn * (PI / 2);
    const ex = cx + cos(a) * 8, ey = cy - sin(a) * 8;
    g.disk(cx, cy, 3, INK);
    g.stroke(cx, cy, ex, ey, 3.6, INK);
    g.stroke(cx, cy, ex, ey, 2, BRASS[4]);
    g.disk(cx, cy, 2, BRASS[3]);
  }
  // sill, with snow blown in once it has been open
  g.panel(w.x - 10, w.y + w.h + 4, w.w + 20, 6, INK, CREAM[2]);
  g.box(w.x - 9, w.y + w.h + 5, w.w + 18, 1.2, CREAM[4]);
  if (P.windowOpen) for (const [x, r] of [[12, 10], [30, 13], [52, 11]]) g.oval(w.x + x, w.y + w.h + 5, r, 2, SNOW[3]);
  drawHook(g, P, t, pw);
}

// The iron hook that holds the panes shut, whatever the catch says: a bar across their meeting edges, pinned to the
// left pane and hooked over a pin on the right. A rod runs from it down through the sill to a trigger tab underneath,
// right at the top of the wall run. Knock the tab and the bar flips up off its pin.
function drawHook(g, P, t, pw) {
  const w = WINDOW, up = P.hookUp, jig = P.windowShake * sin(t * 70) * 1.2 * (1 - up);
  const lx = w.x + pw - 8, rx = w.x + w.w - pw + 8, y = w.y + w.h - 14;
  const a = up * (100 * PI / 180), ex = lx + cos(a) * 18, ey = y - sin(a) * 18 + jig;
  const sill = w.y + w.h + 4, tx = w.x + w.w / 2 + 2;
  if (up < 0.5) {
    g.stroke(tx, y + 2, tx, sill, 2.2, INK);
    g.stroke(tx, y + 2, tx, sill, 1, NIGHT[3]);
  }
  for (const px of [lx, rx]) {
    g.disk(px, y, 2.4, INK);
    g.disk(px, y, 1.6, BRASS[2]);
  }
  g.stroke(lx, y, ex, ey, 3.2, INK);
  g.stroke(lx, y, ex, ey, 1.8, NIGHT[2]);
  g.box(ex - 1.2, ey - 1, 2.4, 4 - 2 * up, INK);
  // the trigger tab under the sill, knocked aside once the marble's hit it
  const ta = up * (55 * PI / 180), bx = tx, by = sill + 6;
  g.stroke(bx, by, bx + sin(ta) * 9, by + cos(ta) * 9, 3, INK);
  g.stroke(bx, by, bx + sin(ta) * 9, by + cos(ta) * 9, 1.6, NIGHT[2]);
  g.disk(bx, by, 1.8, INK);
  g.disk(bx, by, 1.1, BRASS[3]);
}

// ---------------------------------------------------------------- the wall run

// A little wooden zig-zag ball track on the wall between the box and the window, with hairpin cups at the turns.
function drawWallRun(g, P) {
  const R = WallRun.RAILS, plank = (x1, y1, x2, y2) => {
    g.stroke(x1, y1 + 1.2, x2, y2 + 1.2, 4.6, INK);
    g.stroke(x1, y1 + 1, x2, y2 + 1, 2.8, WOOD[2]);
    g.stroke(x1, y1 + 0.2, x2, y2 + 0.2, 1, WOOD[4]);
  };
  R.forEach((r, i) => {
    for (const u of [0.2, 0.8]) {
      const px = r.x1 + (r.x2 - r.x1) * u, py = r.y1 + (r.y2 - r.y1) * u;
      g.box(px - 1, py + 2, 2, 4, INK);
      g.box(px - 0.5, py + 2, 1, 3.4, BRASS[3]);
    }
    plank(r.x1, r.y1, r.x2, r.y2);
    const nx = R[i + 1];
    if (nx) {
      // the hairpin cup: a curved lip round the outside of the turn
      const side = r.x2 > r.x1 ? 1 : -1, cy = (r.y2 + nx.y1) / 2, rr = (r.y2 - nx.y1) / 2 + 2, pts = [];
      for (let k = 0; k <= 10; k++) {
        const q = -PI / 2 + (k / 10) * PI;
        pts.push([r.x2 + side * cos(q) * rr * 0.9, cy + sin(q) * rr + 1]);
      }
      g.path(pts, 4.6, INK);
      g.path(pts, 2.8, WOOD[2]);
    }
  });
  // the cup at the foot
  const f = R[0], pts = [];
  for (let k = 0; k <= 8; k++) {
    const q = PI / 2 + (k / 8) * PI;
    pts.push([f.x1 + cos(q) * 6, f.y1 - 3 + sin(q) * 6]);
  }
  g.path(pts, 4.6, INK);
  g.path(pts, 2.8, WOOD[2]);
}

/** The marble once it's out of the box: falling to the table, on the wall run, or resting at the top. */
export function drawLooseMarble(g, P) {
  if (P.marble === "out" || P.marble === "held") silverBall(g, P.mx, P.my, WallRun.R);
  else if (P.marble === "run" || P.marble === "sill") {
    const [x, y] = WallRun.pos();
    silverBall(g, x, y, WallRun.R);
  }
}
// the effect writes straight to its frame, past any clip, so it gets a frame the size of the glass, then a copy over
let glass = createFrame(1, 1);
function drawSnow(g, w, t) {
  const x0 = Math.round(g.X(w.x)), y0 = Math.round(g.Y(w.y)), W = Math.round(g.X(w.x + w.w)) - x0, H = Math.round(g.Y(w.y + w.h)) - y0;
  if (x0 >= g.w || y0 >= g.h || x0 + W <= 0 || y0 + H <= 0) return;
  if (glass.w !== W || glass.h !== H) glass = createFrame(W, H);
  const p = painterFor(clearFrame(glass)).place(W / 2, H), at = t % snow.meta.duration;
  snow.drawBack(p, at, SNOWFALL);
  snow.draw(p, at, SNOWFALL);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const c = glass.color[i], l = glass.light[i];
    if (c) g.blendPx(x0 + x, y0 + y, c, (c >>> 24) / 255);
    if (l) g.add(x0 + x, y0 + y, l, 1);
  }
}
const SNOWFALL = { palette: ["#101b4c", "#1a2c68", "#2c4684", "#4c6aa4", "#7d9ccc", "#a9c4e6", "#dceafa", "#ffffff"], seed: 6 };

// ---------------------------------------------------------------- candle

function hollyLeaf(g, x, y, dir, c) {
  const pts = [[0, 0], [4, -3], [6, -1], [9, -4], [11, -1], [14, -3], [13, 1], [10, 2], [7, 4], [4, 2]].map(([a, b]) => [x + dir * a, y + b]);
  g.shape(pts, c);
  g.stroke(x + dir * 2, y, x + dir * 11, y - 0.5, g.hair * 0.6, GREEN[4]);
}

function drawCandle(g, P, t) {
  const cx = CANDLE_X, top = wick()[1] + 4, lit = P.light;
  // the brass holder: a cup the candle slides up and down in
  g.oval(cx, 176.5, 17, 3.6, INK);
  g.oval(cx, 176, 16, 2.8, BRASS[2]);
  g.oval(cx - 3, 175.4, 10, 1.3, BRASS[4]);
  const wax = (x) => {
    const u = (x - cx) / 6;
    return u < -0.7 ? CREAM[2] : u < 0.3 ? CREAM[4] : u < 0.7 ? CREAM[3] : CREAM[1];
  };
  g.box(cx - 6.5 - g.hair, top - g.hair, 13 + 2 * g.hair, 176 - top, INK);
  // candy stripes fixed to the candle, so the whole of it is seen to slide
  g.box(cx - 6.5, top, 13, 175 - top, (x, y) => {
    const s = (((y - top - (x - cx) * 0.45) % 11) + 11) % 11;
    return s > 6 && y > top + 3 ? (x < cx + 2 ? RED[2] : RED[1]) : wax(x);
  });
  g.oval(cx, top + 0.3, 6.5, 1.6, lit > 0.3 ? FLAME[2] : CREAM[4]);
  if (lit > 0.1) g.shape([[cx - 6.5, top], [cx - 4, top], [cx - 4, top + 7], [cx - 5.4, top + 8], [cx - 6.5, top + 6]], CREAM[4]);   // a drip
  g.box(cx - 9, 163, 18, 12, INK);
  g.box(cx - 8, 164, 16, 11, (x) => BRASS[x < cx - 5 ? 3 : x < cx - 1 ? 5 : x < cx + 4 ? 3 : 2]);
  g.box(cx - 9.5, 162, 19, 2.6, INK);
  g.box(cx - 8.7, 162.6, 17.4, 1.5, BRASS[4]);
  hollyLeaf(g, cx - 3, 174, -1, GREEN[2]);
  hollyLeaf(g, cx + 3, 174, 1, GREEN[2]);
  hollyLeaf(g, cx - 1, 177, -1, GREEN[3]);
  hollyLeaf(g, cx + 1, 177, 1, GREEN[3]);
  for (const [bx, by] of [[-3, 173], [3, 172.5], [0, 176]]) {
    g.disk(cx + bx, by, 2.7, RED[0]);
    g.disk(cx + bx, by, 2, RED[2]);
    g.disk(cx + bx - 0.6, by - 0.6, 0.7, WHITE);
  }
  g.stroke(cx, top, cx + 0.4, top - 5, Math.max(1.2, g.hair), INK);
  if (lit <= 0.1) return;
  g.box(cx - 0.5, top - 6, 1.4, 1.4, FLAME[0]);
  // the flame: four tongues inside each other, leaning together, taller as it flares
  const H = 20 * lit, W = 4.4 * Math.min(1.25, lit), lean = sin(t * 13) * 0.9 + sin(t * 7) * 0.8, foot = top - 3;
  FLAME.forEach((c, i) => {
    const h = H * [1, 0.84, 0.62, 0.38][i] * (1 + 0.05 * sin(t * 17 + i)), r = W * [1, 0.78, 0.55, 0.32][i], pts = [];
    for (let s = -8; s <= 8; s++) {
      const u = 1 - Math.abs(s) / 8, half = r * Math.sqrt(Math.min(1, u * 3.2 + 0.05)) * (1 - u) ** 0.65;
      pts.push([cx + Math.sign(s) * half + lean * u * u * 2 + sin(t * 11 + u * 4) * u * 0.6, foot - h * u]);
    }
    g.shape(pts, c);
  });
  g.lamp(cx, foot - H * 0.5, 34 * lit, FLAME[1], 0.6);
  g.lamp(cx, foot - H * 0.5, 100 * lit, FLAME[0], 0.13);
}

/** The silver bauble on its thread from the fairy lights; later, dropping and rolling for the box. */
export function drawBauble(g, P, t) {
  const r = BAUBLE_R;
  let bx, by;
  if (P.marble === "hanging") {
    let ex, ey;
    [bx, by, ex, ey] = baublePos();
    g.stroke(THREAD.x, THREAD.top, ex, ey, Math.max(0.8, g.hair), CREAM[2]);
    if (P.thread > 0.02) {
      // scorched where the flame has been at it, and glowing
      const sy = Math.max(THREAD.top + 4, Math.min(ey - 1, flameTip()[1] + 2)), sx = THREAD.x + (sy - THREAD.top) * Math.tan(P.swingA);
      g.box(sx - 1, sy - 2, 2, 4, INK);
      g.lamp(sx, sy, 6 + 6 * P.thread, FLAME[1], 0.5 * P.thread * (0.7 + 0.3 * sin(t * 30)));
      g.disk(sx, sy, 0.8 + P.thread, FLAME[2]);
    }
  } else {
    // the stub of burnt thread still hangs from the lights
    g.stroke(THREAD.x, THREAD.top, THREAD.x + sin(t * 1.3), THREAD.top + THREAD.len - 30, Math.max(0.8, g.hair), CREAM[1]);
    if (P.marble !== "falling" && P.marble !== "rolling") return;
    bx = P.bx;
    by = P.by;
  }
  // cap and loop, then the ball: silver, with a highlight
  g.box(bx - 2.2, by - r - 2.2, 4.4, 3, INK);
  g.box(bx - 1.6, by - r - 1.6, 3.2, 2, BRASS[4]);
  g.disk(bx, by, r + g.hair, INK);
  g.disk(bx, by, r, (px, py) => {
    const d = (px - bx + 1.5) ** 2 + (py - by + 1.5) ** 2;
    return d < 4 ? SNOW[3] : d < 14 ? SNOW[2] : d < 30 ? SNOW[1] : SNOW[0];
  });
  g.disk(bx - 1.6, by - 1.8, 1, WHITE);
  if (P.candleLit) g.lamp(bx, by, 9, FLAME[2], 0.12 * P.light);
}

export function drawRoom(g, P, t) {
  drawWall(g, P, t);
  drawTable(g, P);
  drawFairyLights(g, P, t);
  drawWindow(g, P, t);
  drawWallRun(g, P);
  drawCandle(g, P, t);
}
