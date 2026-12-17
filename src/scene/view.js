// Puts a frame together: the camera for each close-up, the scene, particles, PixelFX effects, then light over color.

import { createFrame, clearFrame, createFx, composite } from "../../pixelfx/core/index.js";
import * as collectBurst from "../../pixelfx/fx/pickups/collect-burst.js";
import * as featherBurst from "../../pixelfx/fx/holy/feather-burst.js";
import * as sunburst from "../../pixelfx/fx/holy/sunburst.js";
import * as confetti from "../../pixelfx/fx/ui/confetti.js";
import { state, wick } from "../puzzle.js";
import { Fx } from "../fx.js";
import { Save } from "../save.js";
import { Cam } from "./draw.js";
import { drawRoom, drawBauble, drawLooseMarble } from "./room.js";
import { drawBox, BOX } from "./box.js";
import { drawRobot } from "./robot.js";
import { GOLD, FLAME, CREAM, BELL, RED, SNOW, WOOD, INK, WHITE } from "./palette.js";

const { sin, cos, PI, min, max, hypot, floor } = Math;

// where the camera goes: zoom, the room point in the middle, and how much of the room must fit (w, h)
const VIEWS = {
  slot: () => [4.2, 160, 109, 66, 40],
  door: () => [4.2, 241, 115, 60, 56],
  // pans down as the drawer comes out, so the tray and the front both stay in sight
  drawer: (P) => [3, 200, 155 + 47 * P.drawer, 92, 76],
  window: () => [2.7, 346, 55, 104, 72],
  lid: (P) => [2.3, 200, 84 - 5 * P.lidLift, 166, 74],
  bow: () => [2.5, 218, 64, 110, 70],
};

export const stage = { frame: null, g: null, img: null, w: 0, h: 0 };

export function resize(w, h) {
  if (stage.w === w && stage.h === h) return;
  Object.assign(stage, { w, h, frame: createFrame(w, h), img: new Uint8ClampedArray(w * h * 4) });
  stage.g = new Cam(stage.frame);
}

/** The camera now: [zoom, x, y] for the middle of the screen. */
export function camera(P = state()) {
  const { w, h } = stage;
  // the room shows the whole scene; a tall screen gives the extra to the wall and the table
  const q = min(w / 336, h / 240), k0 = q > 0.95 && q < 1.16 ? 1 : q, x0 = 200 + max(0, 1 - w / k0 / 400) * 145, y0 = 120 + max(0, h / k0 - 240) * 0.06;
  if (!P.shown || Math.abs(P.zoom) < 0.001) return [k0, x0, y0];
  const [want, x1, y1, nw, nh] = VIEWS[P.shown](P);
  const k1 = min(want * max(1, min(w / 400, h / 240)), w / nw, h / nh);
  const k = k0 * (k1 / k0) ** P.zoom;
  const u = Math.abs(k1 - k0) < 0.01 ? P.zoom : (1 - k0 / k) / (1 - k0 / k1);       // zooms straight at its target
  return [k, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u];
}

// ---------------------------------------------------------------- PixelFX effects

const live = [];
let seed = 3;
const BURST = ["#4a2410", "#7c4314", "#b87420", "#e7a833", "#ffd766", "#fff3bd", "#fffbe6", "#ffffff"];
const START = {
  solve: (x, y) => [[collectBurst, x, y, 30, { palette: BURST }]],
  feathers: (x, y) => [[featherBurst, x, y, 0, { palette: ["#4c3226", "#6f4b36", "#93694a", "#c9b8a6", "#f2e8d8", "#ffffff"], light: 0.3 }]],
  ending: (x, y) => [
    [confetti, x, y + 60, 0, { seed: 11 }],
    [sunburst, x, y - 34, 0, { light: 0.6 }],
  ],
};
/** Start an effect at a room point. It stays pinned there as the camera moves. */
export function playEffect(name, x, y) {
  if (Fx.calm && name !== "ending") return;
  for (const [mod, rx, ry, lift, opts] of START[name](x, y)) {
    if (Fx.calm && mod === confetti) continue;
    live.push({ rx, ry, lift, behind: mod === sunburst, fx: createFx(mod, { seed: (seed += 4), ...opts }) });
  }
}
export function updateEffects(dt) {
  for (let i = live.length - 1; i >= 0; i--) {
    live[i].fx.update(dt);
    if (live[i].fx.done()) live.splice(i, 1);
  }
}
export const clearEffects = () => { live.length = 0; };
function drawEffects(g, behind) {
  for (const e of live) {
    if (e.behind !== behind) continue;
    e.fx.options.x = Math.round(g.X(e.rx));
    e.fx.options.y = Math.round(g.Y(e.ry) + e.lift);
    e.fx.draw(stage.frame);
  }
}

// ---------------------------------------------------------------- particles

function drawParticles(g, P) {
  const [wx, wy] = wick(), o = g.hair;
  for (const p of P.particles) {
    const age = p.t / p.life, { x, y } = p;
    switch (p.kind) {
      case "z": {
        const s = p.s * (0.6 + 0.4 * min(1, age * 3)), pts = [[x, y], [x + s, y], [x, y + s], [x + s, y + s]];
        if (age > 0.85) break;
        g.path(pts, 1 + 2 * o, INK);
        g.path(pts, 1, SNOW[2]);
        break;
      }
      case "note": {
        const c = BELL[p.hi ? "hi" : "lo"], a = age > 0.8 ? 0.5 : 1;
        g.stroke(x + 2.2, y, x + 2.2, y - 9, 1 + 2 * o, INK, a);
        g.oval(x, y, 3.2 + o, 2.5 + o, INK, a);
        if (p.hi) g.stroke(x + 2.2, y - 9, x + 6, y - 5.5, 1.4 + 2 * o, INK, a);
        g.oval(x, y, 3.2, 2.5, c[3], a);
        g.stroke(x + 2.2, y, x + 2.2, y - 9, 1, c[3], a);
        if (p.hi) g.stroke(x + 2.2, y - 9, x + 6, y - 5.5, 1.4, c[3], a);
        else g.oval(x, y, 1.5, 1, c[0], a);
        g.lamp(x, y, 9, c[2], 0.35 * (1 - age));
        break;
      }
      case "spark":
        g.stroke(x, y, x - p.vx * 0.03, y - p.vy * 0.03, 0.8, FLAME[age < 0.4 ? 3 : age < 0.7 ? 2 : 1]);
        g.lamp(x, y, 7, FLAME[1], 0.6 * (1 - age));
        break;
      case "feather": {
        const tilt = sin(p.t * 5 + p.ph), a = age > 0.75 ? 0.5 : 1;
        g.stroke(x - 3, y + tilt, x + 3, y - tilt, 2.2, WOOD[4], a);
        g.stroke(x - 2.4, y + tilt * 0.8, x + 2.4, y - tilt * 0.8, 1, CREAM[2], a);
        break;
      }
      case "snow":
        g.disk(x, y, 1.1, age < 0.85 ? WHITE : SNOW[1]);
        break;
      case "dust":
      case "smoke":
        g.soft = (p.kind === "dust" ? 0.5 : 0.3) * (1 - age);
        g.disk(x, y, p.s, p.kind === "dust" ? CREAM[1] : SNOW[1]);
        g.soft = 0;
        break;
      case "mote": {
        const near = 1 - hypot(x - wx, y - wy + 8) / 60;
        if (near > 0 && sin(p.t * 6 + p.ph) > -0.2) {
          g.box(x, y, 0.8, 0.8, FLAME[2]);
          g.lamp(x, y, 3, FLAME[1], 0.5 * near);
        }
        break;
      }
      case "glint": {
        const r = p.s * sin(PI * age);
        if (r < 0.6) break;
        g.stroke(x - r, y, x + r, y, o, FLAME[2]);
        g.stroke(x, y - r, x, y + r, o, FLAME[2]);
        g.disk(x, y, max(0.7, r * 0.3), WHITE);
        g.lamp(x, y, r * 3, FLAME[2], 0.5);
        break;
      }
      case "bang":
        g.panel(x - 4, y - 2, 10, 16, INK, CREAM[4], 1);
        g.words("!", x + 1, y + 1.6, RED[1], { s: 1.2 });
        break;
    }
  }
}

// ---------------------------------------------------------------- the tag at the end

const time = (s) => (s === null ? "-:--" : `${floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`);
function drawEndTag(g, P, t) {
  if (P.endTag <= 0.01) return;
  const e = P.endTag, a = P.swing.endTag.a, ax = 200, ay = BOX.y - 4, L = 6 + 12 * e;
  const cx = ax + sin(a) * L, top = ay + cos(a) * L - (1 - min(1, e)) * 60;
  const w = 188, h = 88, l = cx - w / 2 + 14, r = l + w, b = top + h;
  g.stroke(ax, ay, cx, top + 5, 1 + 2 * g.hair, INK);
  g.stroke(ax, ay, cx, top + 5, 1, GOLD[3]);
  const shape = (m) => [[l - m, top + 9 - m], [cx - 10, top - m], [cx + 10, top - m], [r + m, top + 9 - m], [r + m, b + m], [l - m, b + m]];
  g.shape(shape(g.hair), INK);
  // it hangs in front of the glow, so the writing stays readable
  g.L.forEach((_, i) => { if (g.C[i] === INK >>> 0 && i >= g.Y(top - 2) * g.w) g.L[i] = 0; });
  g.shape(shape(0), (x, y) => (y > b - 3 ? CREAM[2] : CREAM[4]));
  g.path([[l + 4, top + 12], [l + 4, b - 5], [r - 4, b - 5], [r - 4, top + 12]], g.hair, RED[2]);
  g.disk(cx, top + 5, 2.4, GOLD[2]);
  g.disk(cx, top + 5, 1.3, INK);
  const s = max(1, Math.round(g.k)) / g.k;
  const px = max(1, Math.round(g.k));
  drawRobot(g, Math.round(g.X(l + 10)), Math.round(g.Y(b - 5)) - 71 * px, px, t, Fx.calm);        // standing on the red line
  const tx = l + 10 + 76 * s + (w - 20 - 76 * s) / 2 + 1;
  const row = (str, dy, c, font = "big") => g.words(str, tx, top + dy, c, { font });
  row("HAPPY HOLIDAYS", 20, RED[1]);
  row("FROM ROBODWYER!", 32, RED[1]);
  row(`OPENED IN ${time(P.elapsed)}`, 50, INK);
  row(`BEST ${time(Save.data.best)}`, 62, WOOD[4]);
}

// ---------------------------------------------------------------- frame

/** Draw the game at time t. The finished pixels are in stage.img. */
export function render(t) {
  const P = state(), { g, frame, w, h, img } = stage;
  clearFrame(frame);
  g.reset();
  g.unclip();
  const [k, x, y] = camera(P);
  g.look(k, x, y, Fx.ox, Fx.oy);

  drawRoom(g, P, t);
  g.reset();
  drawEffects(g, true);
  g.reset();
  drawBox(g, P, t);
  drawBauble(g, P, t);
  drawLooseMarble(g, P);
  drawParticles(g, P);
  drawEffects(g, false);
  g.reset();
  drawEndTag(g, P, t);

  composite(frame, img, INK);
  if (Fx.flash > 0.01) {
    const f = Fx.flash * 0.75;
    for (let i = 0; i < img.length; i += 4) {
      img[i] += (255 - img[i]) * f;
      img[i + 1] += (246 - img[i + 1]) * f;
      img[i + 2] += (214 - img[i + 2]) * f;
    }
  }
  if (Fx.iris) drawIris(img, w, h, g.X(200), g.Y(124));
}

// a lit circle closing on the box, after PixelFX's iris wipe
function drawIris(img, w, h, cx, cy) {
  const R = Fx.iris.r * (hypot(max(cx, w - cx), max(cy, h - cy)) + 6), inner = FLAME[2], outer = FLAME[0];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const d = hypot(x + 0.5 - cx, y + 0.5 - cy) - R;
    if (d < -3) continue;
    const c = d < -1.5 ? inner : d < 0 ? outer : INK;
    img[i] = c & 255;
    img[i + 1] = (c >> 8) & 255;
    img[i + 2] = (c >> 16) & 255;
  }
}
