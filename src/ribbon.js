// The ribbon end the robin carries: a chain of points with a fixed length, so it hangs, drapes over the lid and
// trails behind her, but never stretches. When she pulls it tight it only gets longer by taking ribbon out of the
// bow, and once the bow is used up the far end slips free.

const N = 14;                           // links in the chain
const KNOT = { x: 200, y: 77 };         // where it comes out of the bow
const LID = { l: 121, r: 279, y: 75 };
const TABLE_Y = 176;
const STEP = 1 / 60;
const FULL = 104;                       // all the ribbon there is in the bow

/** Starts out as the bow's right-hand tail, its tip about to be picked up. pts[0] is the end in her beak. */
export function create() {
  const tip = { x: 210, y: 88 };
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const x = tip.x + ((KNOT.x - tip.x) * i) / N, y = tip.y + ((KNOT.y - tip.y) * i) / N;
    return { x, y, px: x, py: y };
  });
  return { len: 16, slack: 1.1, tied: true, out: false, t: 0, grip: 0, tipX: tip.x, tipY: tip.y, hx: tip.x, hy: tip.y, pts };
}

/** She's through the window: the held end glides from where it is now to the speck she has become, as r.grip goes
 *  from 0 to 1, and the rest is drawn out after it. */
export function leave(r) {
  Object.assign(r, { tied: false, out: true, grip: 0, tipX: r.hx, tipY: r.hy });
}

/** How much she's still to pull out: 1 = none yet (it was `from` long), 0 = the bow is gone. */
export const left = (r, from) => (r.tied ? Math.max(0, Math.min(1, (FULL - r.len) / (FULL - from))) : 0);

function step(r, hx, hy, h) {
  const { pts } = r, head = pts[0], tail = pts[N], last = r.tied ? N - 1 : N, link = r.len / N;
  // tied it hangs heavily; loose in the air it ripples; going out of the window it just follows its own path
  const keep = r.tied ? 0.9 : r.out ? 0.6 : 0.93;
  r.t += h;
  for (let i = 1; i <= last; i++) {
    const p = pts[i], vx = (p.x - p.px) * keep, vy = (p.y - p.py) * keep;
    p.px = p.x;
    p.py = p.y;
    const ay = r.tied ? 900 : r.out ? 0 : 220 + Math.sin(r.t * 20 - i * 0.8) * 700;
    p.x += vx;
    p.y += vy + ay * h * h;
  }
  const pin = () => {
    head.x = hx;
    head.y = hy;
    if (r.tied) Object.assign(tail, KNOT);
  };
  for (let n = 0; n < 8; n++) {
    pin();
    for (let i = 0; i < N; i++) {
      const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d <= link) continue;
      const k = ((d - link) / d) * 0.5;
      a.x += dx * k;
      a.y += dy * k;
      b.x -= dx * k;
      b.y -= dy * k;
    }
  }
  pin();
  // nothing holds the far end: each link simply follows the one before it
  if (!r.tied) for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d <= link) continue;
    b.x = a.x + (dx * link) / d;
    b.y = a.y + (dy * link) / d;
  }
  // it lies on the lid, or on the table
  for (let i = 1; i <= last; i++) {
    const p = pts[i], floorY = p.x > LID.l && p.x < LID.r && p.y < LID.y + 14 ? LID.y : TABLE_Y;
    if (p.y <= floorY) continue;
    p.y = floorY;
    p.px = p.x - (p.x - p.px) * 0.5;
  }
}

/** Follow the point (x, y). Returns true at the moment the far end comes free. */
export function update(r, dt, x, y) {
  const fromX = r.hx, fromY = r.hy;
  r.hx = r.tipX + (x - r.tipX) * r.grip;
  r.hy = r.tipY + (y - r.tipY) * r.grip;
  let freed = false;
  if (r.tied) {
    const need = Math.hypot(r.hx - KNOT.x, r.hy - KNOT.y) * r.slack;
    if (need > r.len) r.len = Math.min(need, FULL);
    if (need >= FULL) {
      r.tied = false;
      freed = true;
    }
  }
  const n = Math.max(1, Math.round(dt / STEP));
  for (let i = 1; i <= n; i++) step(r, fromX + ((r.hx - fromX) * i) / n, fromY + ((r.hy - fromY) * i) / n, dt / n);
  return freed;
}
