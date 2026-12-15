// Screen-level feel: hit-stop freezes, screen shake, short flashes and the iris wipe for resets.

export const Fx = {
  stop: 0,
  shakeT: 0, shakeDur: 0, shakeAmp: 0,
  ox: 0, oy: 0,            // this frame's shake, in art pixels
  flash: 0,                // 0..1, how white the screen is
  iris: null,              // { r: 1 open .. 0 shut, phase }
  calm: false,             // reduced motion: no shake, no flash

  /** Freeze everything for `stop` seconds, then shake by `amp` px for `shake` seconds. */
  hit(stop = 0, amp = 0, shake = 0.25) {
    Fx.stop = Math.max(Fx.stop, stop);
    if (amp > 0 && !Fx.calm && (amp >= Fx.shakeAmp || Fx.shakeT <= 0)) {
      Fx.shakeAmp = amp;
      Fx.shakeDur = Fx.shakeT = shake;
    }
  },
  doFlash(k = 0.5) {
    if (!Fx.calm) Fx.flash = Math.max(Fx.flash, k);
  },
  /** Close a circle on the box, call onMid while the screen is black, then open again. */
  irisTo(onMid) {
    if (!Fx.iris) Fx.iris = { r: 1, phase: "close", onMid };
  },
  busy: () => Fx.iris !== null,

  /** Once per frame with the real dt. Returns true while frozen. */
  update(dt) {
    const frozen = Fx.stop > 0;
    if (frozen) Fx.stop -= dt;
    Fx.ox = Fx.oy = 0;
    if (Fx.shakeT > 0 && !frozen) {
      Fx.shakeT -= dt;
      const a = Fx.shakeAmp * Math.max(0, Fx.shakeT / Fx.shakeDur);
      Fx.ox = Math.round((Math.random() * 2 - 1) * a);
      Fx.oy = Math.round((Math.random() * 2 - 1) * a);
      if (Fx.shakeT <= 0) Fx.shakeAmp = 0;
    } else if (frozen && Fx.shakeAmp > 0) {
      Fx.ox = Math.round(Fx.shakeAmp * 0.5);       // hold a hard offset so the impact frame reads
    }
    if (Fx.flash > 0 && !frozen) Fx.flash = Math.max(0, Fx.flash - dt * 4);

    const ir = Fx.iris;
    if (ir) {
      if (ir.phase === "close") {
        ir.r -= dt / 0.4;
        if (ir.r <= 0) {
          ir.r = 0;
          ir.phase = "hold";
          ir.holdT = 0.15;
          ir.onMid?.();
        }
      } else if (ir.phase === "hold") {
        ir.holdT -= dt;
        if (ir.holdT <= 0) ir.phase = "open";
      } else {
        ir.r += dt / 0.45;
        if (ir.r >= 1) Fx.iris = null;
      }
    }
    return frozen;
  },
};
