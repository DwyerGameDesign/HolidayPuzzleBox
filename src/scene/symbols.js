// The five signs: star, snowflake, tree, bell and candy cane. The same shapes are painted on the reels and cast
// as shadows on the wall, so what you read is what you match.

import { GOLD, GREEN, RED, SNOW, WOOD, INK, WHITE } from "./palette.js";

const TAU = Math.PI * 2;
const star = (r0, r1) => Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? r1 : r0, a = -Math.PI / 2 + (i * Math.PI) / 5;
  return [Math.cos(a) * r, Math.sin(a) * r];
});
// the cane as a string of points: up the shaft, over the hook, down its short end
const CANE = [[0.32, 1], [0.32, 0.6], [0.32, 0.2], [0.32, -0.15], [0.32, -0.45]];
for (let i = 1; i <= 8; i++) CANE.push([-0.1 + 0.42 * Math.cos((i / 8) * Math.PI), -0.45 - 0.42 * Math.sin((i / 8) * Math.PI)]);
CANE.push([-0.52, -0.15]);

// each part: a polygon (pts), an ellipse (oval) or a line (from, to, w), in units of the sign's size, with its color
const tri = (a, b, c, d, e, f, color) => ({ pts: [[a, b], [c, d], [e, f]], color });
const line = (x0, y0, x1, y1, w, color) => ({ line: [x0, y0, x1, y1, w], color });
const PARTS = {
  star: [{ pts: star(1, 0.45), color: GOLD[2] }, { pts: star(0.72, 0.32), color: GOLD[3], fine: true }],
  tree: [
    { pts: [[-0.16, 0.45], [0.16, 0.45], [0.16, 0.95], [-0.16, 0.95]], color: WOOD[4] },
    tri(0, -0.55, -0.8, 0.5, 0.8, 0.5, GREEN[2]),
    tri(0, -1, -0.55, -0.15, 0.55, -0.15, GREEN[3]),
    { oval: [-0.25, 0.28, 0.1, 0.1], color: RED[2], fine: true },
    { oval: [0.28, 0.2, 0.1, 0.1], color: GOLD[4], fine: true },
    { oval: [0.02, -0.4, 0.1, 0.1], color: GOLD[4], fine: true },
  ],
  cane: CANE.slice(1).map(([x, y], i) => line(...CANE[i], x, y, 0.36, i % 2 ? WHITE : RED[1])),
  flake: [
    ...[0, 1, 2].map((i) => {
      const a = (i * Math.PI) / 3 + Math.PI / 6, x = Math.cos(a), y = Math.sin(a);
      return line(-x, -y, x, y, 0.17, SNOW[0]);
    }),
    ...Array.from({ length: 6 }, (_, i) => {
      const a = (i * TAU) / 6 + Math.PI / 6, c = Math.cos(a) * 0.6, s = Math.sin(a) * 0.6;
      return [-0.55, 0.55].map((b) => line(c, s, c + Math.cos(a + b) * 0.36, s + Math.sin(a + b) * 0.36, 0.13, SNOW[0]));
    }).flat(),
  ],
  bell: [
    { oval: [0, 0.8, 0.22, 0.22], color: INK },
    { oval: [0, -0.2, 0.55, 0.58], color: GOLD[2] },
    { pts: [[-0.55, -0.2], [0.55, -0.2], [0.62, 0.4], [-0.62, 0.4]], color: GOLD[2] },
    { pts: [[-0.85, 0.36], [0.85, 0.36], [0.85, 0.62], [-0.85, 0.62]], color: GOLD[1] },
    { oval: [0, -0.86, 0.14, 0.14], color: GOLD[1] },
    { pts: [[-0.32, -0.45], [-0.16, -0.45], [-0.2, 0.3], [-0.4, 0.3]], color: GOLD[4], fine: true },
  ],
};

/** Draw a sign of size s centered on a room point. flat paints it all one color; kx, ky stretch it. */
export function drawSymbol(g, kind, cx, cy, s, { flat = 0, kx = 1, ky = 1 } = {}) {
  const at = ([x, y]) => [cx + x * s * kx, cy + y * s * ky], small = s * g.k < 7;
  for (const p of PARTS[kind]) {
    if (p.fine && (small || flat)) continue;
    const c = flat || p.color;
    if (p.pts) g.shape(p.pts.map(at), c);
    else if (p.oval) g.oval(...at(p.oval), p.oval[2] * s * kx, p.oval[3] * s * ky, c);
    else {
      const [x0, y0, x1, y1, w] = p.line;
      g.stroke(...at([x0, y0]), ...at([x1, y1]), Math.max(w * s * kx, 1 / g.k), c);
    }
  }
}
