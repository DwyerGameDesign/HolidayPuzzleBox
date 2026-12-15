// A PixelFX painter with a camera. The scene is written in room coordinates (400 x 240, as in the original) and
// drawn at whatever zoom the camera is at, so a close-up gains detail instead of bigger pixels.
//
// Colors can be functions of (x, y) in room coordinates. How shapes land is set by a mode:
//   soft  > 0   blended over what's there
//   shine > 0   added to the light buffer
//   shade       counted into a map of shadow (see shadeMap), once per stamp
// PixelFX effects can be drawn straight onto it; they land in screen pixels and respect the clip.

import { Painter, textWidth } from "../../pixelfx/core/index.js";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER[((y & 3) << 2) | (x & 3)];

const GLOW = Float32Array.from({ length: 1025 }, (_, i) => (1 - Math.sqrt(i / 1024)) ** 2);

export class Cam extends Painter {
  constructor(frame) {
    super(frame);
    this.k = 1;
    this.camX = this.camY = 0;        // the room point at (offX, offY) on screen
    this.offX = this.offY = 0;
    this.rot = 0;
    this.soft = this.shine = 0;
    this.shadeMap = null;
    this.unclip();
  }
  /** Look at room point (x, y), zoom k, plus a shake in screen pixels. */
  look(k, x, y, sx = 0, sy = 0) {
    this.k = k;
    this.camX = x;
    this.camY = y;
    this.offX = this.w / 2 + sx;
    this.offY = this.h / 2 + sy;
  }
  X(x) { return (x - this.camX) * this.k + this.offX; }
  Y(y) { return (y - this.camY) * this.k + this.offY; }
  roomX(sx) { return (sx - this.offX) / this.k + this.camX; }
  roomY(sy) { return (sy - this.offY) / this.k + this.camY; }
  /** The width of a fine outline, in room units: one pixel in the room, a little more close up. */
  get hair() { return Math.max(1, Math.round(this.k * 0.45)) / this.k; }

  /** Lean everything drawn next by a (radians) about a room point; 0 ends it. */
  turn(a, px = 0, py = 0) {
    this.rot = a;
    this.rs = Math.sin(a);
    this.rc = Math.cos(a);
    this.px_ = px;
    this.py_ = py;
  }
  pt(x, y) {
    if (this.rot) {
      const dx = x - this.px_, dy = y - this.py_;
      x = this.px_ + dx * this.rc - dy * this.rs;
      y = this.py_ + dx * this.rs + dy * this.rc;
    }
    return [this.X(x), this.Y(y)];
  }

  // ---- clipping
  unclip() {
    this.c0 = this.r0 = 0;
    this.c1 = this.w;
    this.r1 = this.h;
  }
  /** Keep drawing inside a room rectangle. */
  clip(x, y, w, h) {
    this.c0 = Math.max(0, Math.round(this.X(x)));
    this.r0 = Math.max(0, Math.round(this.Y(y)));
    this.c1 = Math.min(this.w, Math.round(this.X(x + w)));
    this.r1 = Math.min(this.h, Math.round(this.Y(y + h)));
  }
  out(sx, sy) { return sx < this.c0 || sy < this.r0 || sx >= this.c1 || sy >= this.r1; }
  put(sx, sy, c, a) { if (!this.out(sx, sy)) super.put(sx, sy, c, a); }
  add(sx, sy, c, k) { if (!this.out(sx, sy)) super.add(sx, sy, c, k); }
  blendPx(sx, sy, c, a) { if (!this.out(sx, sy)) super.blendPx(sx, sy, c, a); }

  // ---- filling: every shape below comes down to rows of pixels
  span(y, x0, x1, c, a) {
    if (y < this.r0 || y >= this.r1) return;
    x0 = Math.max(x0, this.c0);
    x1 = Math.min(x1, this.c1);
    if (x0 >= x1) return;
    const row = y * this.w;
    if (this.shadeMap) {
      const { level, mark, id, amount } = this.shadeMap;
      for (let i = row + x0; i < row + x1; i++) if (mark[i] !== id) {
        mark[i] = id;
        level[i] += amount;
      }
      return;
    }
    const fn = typeof c === "function";
    if (!fn && a >= 1 && !this.soft && !this.shine) {
      this.C.fill(c, row + x0, row + x1);
      return;
    }
    const ry = fn ? this.roomY(y + 0.5) : 0;
    for (let x = x0; x < x1; x++) {
      const cc = fn ? c(this.roomX(x + 0.5), ry, x, y) : c;
      if (!cc) continue;
      if (this.shine) super.add(x, y, cc, this.shine);
      else if (this.soft) super.blendPx(x, y, cc, this.soft);
      else if (a >= 1 || a > bayer(x, y)) this.C[row + x] = cc;
    }
  }
  /** Filled rectangle, never thinner than a pixel. */
  box(x, y, w, h, c, a = 1) {
    if (this.rot) return this.shape([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, a);
    const x0 = Math.round(this.X(x)), y0 = Math.round(this.Y(y));
    const x1 = Math.max(x0 + 1, Math.round(this.X(x + w))), y1 = Math.max(y0 + 1, Math.round(this.Y(y + h)));
    for (let sy = Math.max(y0, this.r0); sy < Math.min(y1, this.r1); sy++) this.span(sy, x0, x1, c, a);
  }
  /** Filled polygon [[x, y], ...]. */
  shape(pts, c, a = 1) { this.fill(pts.map(([x, y]) => this.pt(x, y)), c, a); }
  fill(q, c, a) {
    let lo = Infinity, hi = -Infinity;
    for (const [, y] of q) { if (y < lo) lo = y; if (y > hi) hi = y; }
    const xs = [];
    for (let sy = Math.max(this.r0, Math.ceil(lo - 0.5)); sy <= Math.min(this.r1 - 1, Math.floor(hi - 0.5)); sy++) {
      const cy = sy + 0.5;
      xs.length = 0;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
        const [xi, yi] = q[i], [xj, yj] = q[j];
        if (yi > cy !== yj > cy) xs.push(xi + ((cy - yi) / (yj - yi)) * (xj - xi));
      }
      xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) this.span(sy, Math.ceil(xs[i] - 0.5), Math.ceil(xs[i + 1] - 0.5), c, a);
    }
  }
  /** Filled ellipse. */
  oval(cx, cy, rx, ry, c, a = 1) {
    const [X, Y] = this.pt(cx, cy), RX = Math.abs(rx) * this.k, RY = Math.abs(ry) * this.k;
    if (RX < 0.7 && RY < 0.7) return this.span(Math.floor(Y), Math.floor(X), Math.floor(X) + 1, c, a);
    for (let sy = Math.ceil(Y - RY - 0.5); sy <= Math.floor(Y + RY - 0.5); sy++) {
      const v = (sy + 0.5 - Y) / RY, s = RX * Math.sqrt(Math.max(0, 1 - v * v));
      this.span(sy, Math.ceil(X - s - 0.5), Math.ceil(X + s - 0.5), c, a);
    }
  }
  disk(x, y, r, c, a = 1) { this.oval(x, y, r, r, c, a); }
  /** Line of width w with round ends. */
  stroke(x0, y0, x1, y1, w, c, a = 1) {
    const [ax, ay] = this.pt(x0, y0), [bx, by] = this.pt(x1, y1), W = w * this.k;
    if (W < 1.6) return this.thin(ax, ay, bx, by, c, a);
    const L = Math.hypot(bx - ax, by - ay) || 1, nx = ((ay - by) / L) * W * 0.5, ny = ((bx - ax) / L) * W * 0.5;
    this.fill([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]], c, a);
    if (w * this.k >= 3) {
      this.disk(x0, y0, w / 2, c, a);
      this.disk(x1, y1, w / 2, c, a);
    }
  }
  thin(ax, ay, bx, by, c, a) {
    let x = Math.floor(ax), y = Math.floor(ay);
    const ex = Math.floor(bx), ey = Math.floor(by), dx = Math.abs(ex - x), dy = -Math.abs(ey - y);
    const ix = x < ex ? 1 : -1, iy = y < ey ? 1 : -1;
    let err = dx + dy;
    for (let n = dx - dy; n >= 0; n--) {
      this.span(y, x, x + 1, c, a);
      const e2 = 2 * err;
      if (x === ex && y === ey) break;
      if (e2 >= dy) { err += dy; x += ix; }
      if (e2 <= dx) { err += dx; y += iy; }
    }
  }
  path(pts, w, c, a = 1, close = false) {
    for (let i = 1; i < pts.length; i++) this.stroke(...pts[i - 1], ...pts[i], w, c, a);
    if (close) this.stroke(...pts[pts.length - 1], ...pts[0], w, c, a);
  }
  /** A filled box inside an outline that sits within its edges. */
  panel(x, y, w, h, edge, face, lw = this.hair) {
    this.box(x, y, w, h, edge);
    this.box(x + lw, y + lw, w - 2 * lw, h - 2 * lw, face);
  }
  /** Soft light at a room point; r in room units. */
  lamp(x, y, r, c, k) {
    const [X, Y] = this.pt(x, y), R = r * this.k, L = this.L;
    if (R < 1 || k < 0.004) return;
    const cr = (c & 255) * k, cg = ((c >>> 8) & 255) * k, cb = ((c >>> 16) & 255) * k;
    const x0 = Math.max(this.c0, Math.floor(X - R)), x1 = Math.min(this.c1, Math.ceil(X + R));
    const y0 = Math.max(this.r0, Math.floor(Y - R)), y1 = Math.min(this.r1, Math.ceil(Y + R));
    for (let sy = y0; sy < y1; sy++) {
      const dy = (sy + 0.5 - Y) / R;
      for (let sx = x0, i = sy * this.w + x0; sx < x1; sx++, i++) {
        const dx = (sx + 0.5 - X) / R, d = dx * dx + dy * dy;
        if (d >= 1) continue;
        const f = GLOW[(d * 1024) | 0], o = L[i];
        let R1 = (o & 255) + cr * f, G1 = ((o >>> 8) & 255) + cg * f, B1 = ((o >>> 16) & 255) + cb * f;
        if (R1 > 255) R1 = 255;
        if (G1 > 255) G1 = 255;
        if (B1 > 255) B1 = 255;
        L[i] = (255 << 24) | ((B1 | 0) << 16) | ((G1 | 0) << 8) | (R1 | 0);
      }
    }
  }
  /** PixelFX text at a room point, sized s room units to the font pixel. */
  words(str, x, y, c, { s = 1, font = "big", align = "center" } = {}) {
    const [X, Y] = this.pt(x, y);
    this.text(str, X, Y, c, { font, align, scale: Math.max(1, Math.round(s * this.k)) });
  }
  wordsW(str, font = "big") { return textWidth(str, font); }
}
