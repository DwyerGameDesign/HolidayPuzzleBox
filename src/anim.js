// Small tween + timer helper.

let tweens = [];
let jobs = [];

const EASE = {
  inout: (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2),
  // fast attack, slow settle
  out: (t) => 1 - (1 - t) ** 3,
  // slow start, fast finish
  in: (t) => t * t * t,
  // arrives fast, overshoots, settles back
  back: (t) => 1 + 2.9 * (t - 1) ** 3 + 1.9 * (t - 1) ** 2,
};

/** Tween obj[key] to target over dur seconds. Replaces any tween on the same key. */
export function tween(obj, key, target, dur, onDone, easing = "inout") {
  tweens = tweens.filter((t) => t.obj !== obj || t.key !== key);
  if (dur <= 0) {
    obj[key] = target;
    onDone?.();
    return;
  }
  tweens.push({ obj, key, from: obj[key] || 0, to: target, t: 0, dur, done: onDone, ease: EASE[easing] });
}

/** Run fn after delay seconds. */
export function after(delay, fn) {
  jobs.push({ t: delay, fn });
}

export function clear() {
  tweens = [];
  jobs = [];
}

export function update(dt) {
  const finished = [];
  for (const tw of tweens) {
    tw.t += dt;
    const p = Math.min(1, tw.t / tw.dur);
    tw.obj[tw.key] = tw.from + (tw.to - tw.from) * tw.ease(p);
    if (p >= 1) finished.push(tw);
  }
  tweens = tweens.filter((tw) => tw.t < tw.dur);
  for (const tw of finished) tw.done?.();

  const due = [];
  jobs = jobs.filter((j) => {
    j.t -= dt;
    if (j.t > 0) return true;
    due.push(j);
    return false;
  });
  for (const j of due) j.fn();
}
