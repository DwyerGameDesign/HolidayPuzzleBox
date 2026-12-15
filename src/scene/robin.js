// The robin, and the ribbon end she takes in her beak. (P.birdX, P.birdY) is where her feet are.

import { ROBIN, GOLD, WHITE } from "./palette.js";

const { sin, max } = Math;

export function ribbonLine(g, x0, y0, x1, y1, w) {
  g.stroke(x0, y0, x1, y1, w + 2 * g.hair, GOLD[0]);
  g.stroke(x0, y0, x1, y1, w, GOLD[3]);
  g.stroke(x0, y0 - w * 0.2, x1, y1 - w * 0.2, max(g.hair, w * 0.25), GOLD[4]);
}

/** The ribbon she has hold of (see ribbon.js). "back" is all of it, running behind her up to her beak; "front" is
 *  the loose end hanging out of it. */
export function drawRibbonPull(g, P, layer) {
  const r = P.ribbon, w = 2.4;
  if (!r) return;
  if (layer === "front") {
    if (P.birdState !== "gone") ribbonLine(g, r.hx, r.hy, r.hx + 3, r.hy + 7, 2);
    return;
  }
  // each layer runs the whole length before the next, so the joints don't show
  const line = (up) => r.pts.map((p) => [p.x, p.y - up]);
  g.path(line(0), w + 2 * g.hair, GOLD[0]);
  g.path(line(0), w, GOLD[3]);
  g.path(line(w * 0.2), max(g.hair, w * 0.25), GOLD[4]);
}

export function drawRobin(g, P, t) {
  if (P.birdState === "gone") return;
  const { ink, back, breast, belly, beak } = ROBIN;
  const asleep = !P.birdAwake, c = P.crouch, o = g.hair;
  const breath = asleep ? sin(t * 2.2) * 0.35 : sin(t * 4) * 0.12;
  const x = P.birdX + P.birdWobble * sin(t * 50) * 1.5, feet = P.birdY, y = feet + c * 3;
  const flying = P.flap;
  // legs
  if (!flying) for (const dx of [-3, 2]) {
    g.stroke(x + dx, y - 5, x + dx, feet - 0.5, g.hair, beak);
    g.stroke(x + dx, feet - 0.5, x + dx + 2, feet - 0.5, g.hair, beak);
  }
  const bw = 11 + c * 2, bh = 7.6 - c * 1.5 + breath, by = y - 3 - bh;
  const hx = x + 8 + 3 * P.peck, hy = y - 19.5 + 12 * P.peck + (asleep ? 2 + breath : 0), hr = 6.2;
  // dark outline first, then the colors inside it
  g.shape([[x - 7, y - 12], [x - 20, y - 22 - o], [x - 15, y - 5]], ink);
  g.oval(x, by, bw + o, bh + o, ink);
  g.disk(hx, hy, hr + o, ink);
  g.shape([[x - 8, y - 11], [x - 18.4, y - 20.6], [x - 14, y - 7]], back[0]);       // tail, cocked up
  g.oval(x, by, bw, bh, (px, py) => back[py < by - bh * 0.45 ? 2 : 1]);
  g.oval(x + 1.6, by + 2.4, bw - 2.4, bh - 2.4, (px, py) => belly[py > by + bh * 0.62 ? 0 : 1]);
  // the red breast runs up into her face
  g.oval(x + 5.5, by - 0.4, bw - 6, bh - 1.4, (px, py) => breast[py < by - 3 ? 2 : py > by + 2.6 ? 0 : 1]);
  g.disk(hx, hy, hr, (px, py) => back[py < hy - 2.5 ? 2 : 1]);
  g.oval(hx + 2, hy + 1.6, 4.2, 4.2, (px, py) => breast[py < hy ? 2 : 1]);
  // beak
  g.shape([[hx + 5, hy - 2], [hx + 11.5, hy + 0.3], [hx + 5, hy + 2]], ink);
  g.shape([[hx + 5.2, hy - 1.2], [hx + 10, hy + 0.3], [hx + 5.2, hy + 1.2]], beak);
  // eye
  if (asleep) {
    g.stroke(hx + 0.4, hy - 1.4, hx + 1.8, hy - 0.7, g.hair, ink);
    g.stroke(hx + 1.8, hy - 0.7, hx + 3.4, hy - 1.4, g.hair, ink);
  } else {
    g.disk(hx + 2, hy - 1.4, 1.5, ink);
    g.box(hx + 1.9, hy - 2.5, 0.8, 0.8, WHITE);
  }
  // wing
  if (flying) {
    const up = sin(t * 34), tip = y - 12 - up * 17;
    g.shape([[x - 7, y - 13 - o], [x + 5, y - 13 - o], [x - 8 - o, tip - Math.sign(up) * o], [x - 12 - o, tip + 3]], ink);
    g.shape([[x - 6, y - 12.5], [x + 4, y - 12.5], [x - 8, tip]], back[0]);
    g.shape([[x - 5, y - 12.5], [x + 2, y - 12.5], [x - 7, tip + (up > 0 ? 5 : -5)]], back[2]);
  } else {
    g.oval(x - 4, y - 10.4, 6.2, 3.8, ink);
    g.oval(x - 4, y - 10.6, 5.2, 2.9, back[0]);
    g.oval(x - 3, y - 11.4, 4, 1.5, back[2]);
  }
}
