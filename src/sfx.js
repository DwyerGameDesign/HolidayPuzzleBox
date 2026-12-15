// All sounds are synthesized with Web Audio: the same short voices as the original. Sound can only start after
// the first tap or key press, so unlock() is called from there.

import * as Anim from "./anim.js";
import { Save } from "./save.js";

const LEVEL = 0.5;
let ctx = null, out = null, noise = null;

export function unlock() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  if (!ctx) {
    ctx = new AC();
    out = ctx.createGain();
    out.gain.value = Save.data.muted ? 0 : LEVEL;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== "running") ctx.resume();
}
export function setMuted(m) {
  Save.data.muted = m;
  Save.write();
  if (out) out.gain.setTargetAtTime(m ? 0 : LEVEL, ctx.currentTime, 0.02);
}

/** wave, frequency, length held, volume, then attack, decay, sustain level and release. */
function play(wave, freq, len = 0.08, vol = 0.5, a = 0.002, d = 0.05, s = 0.5, r = 0.06) {
  if (!ctx || ctx.state === "closed") return;
  const t = ctx.currentTime, g = ctx.createGain();
  let src;
  if (wave === "noise") {
    src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = Math.min(freq * 1.5, 12000);
    f.Q.value = 0.7;
    src.connect(f).connect(g);
    vol *= 1.6;
  } else {
    src = ctx.createOscillator();
    src.type = wave;
    src.frequency.value = freq;
    src.connect(g);
    if (wave === "square" || wave === "sawtooth") vol *= 0.45;
  }
  const decayed = t + a + d, off = Math.max(t + len, decayed);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  if (s > 0) {
    g.gain.linearRampToValueAtTime(vol * s, decayed);
    g.gain.setValueAtTime(vol * s, off);
    g.gain.linearRampToValueAtTime(0, off + r);
  } else g.gain.exponentialRampToValueAtTime(0.0005, decayed + r);   // nothing held: it rings out
  g.connect(out);
  src.start(t);
  src.stop(off + r + 0.02);
}

const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const PITCH = { hi: 84, lo: 72 };   // the bells and the robin share these, so the song can be matched by ear
const times = (n, gap, fn) => {
  fn(0);
  for (let i = 1; i < n; i++) Anim.after(i * gap, () => fn(i));
};

export const Sfx = {
  tick() { play("noise", 1200, 0.012, 0.25, 0.001, 0.01, 0, 0.01); },
  click() { play("square", 1500, 0.012, 0.25, 0.001, 0.01, 0, 0.01); },
  dial() { play("square", 2200, 0.008, 0.2, 0.001, 0.008, 0, 0.01); },
  ratchet(u) { play("square", 500 + 500 * u, 0.01, 0.2, 0.001, 0.012, 0, 0.01); },
  buzz() { play("square", 110, 0.22, 0.35, 0.002, 0.05, 0.7, 0.04); },
  clunk() {
    play("square", 90, 0.06, 0.5);
    play("noise", 250, 0.04, 0.4, 0.001, 0.03, 0, 0.02);
  },
  rattle() { times(3, 0.05, (i) => play("noise", 600 + i * 200, 0.02, 0.3, 0.001, 0.02, 0, 0.02)); },
  spark() { times(3, 0.03, () => play("noise", 4000, 0.02, 0.35, 0.001, 0.02, 0, 0.02)); },
  whoosh() { play("noise", 400, 0.25, 0.25, 0.05, 0.1, 0.3, 0.2); },
  unlock() { times(2, 0.07, (i) => play("square", i ? 1300 : 800, 0.025, 0.3)); },
  slide() { play("noise", 300, 0.35, 0.2, 0.02, 0.1, 0.6, 0.1); },
  // a pitched ring plus a little jingle; vol 1 is a proper strike
  bell(which, vol = 1) {
    const n = PITCH[which];
    play("sine", midi(n), 0.05, 0.6 * vol, 0.001, 0.7, 0, 0.7);
    play("sine", midi(n + 12) * 1.01, 0.05, 0.15 * vol, 0.001, 0.3, 0, 0.3);
    times(4, 0.035, () => play("noise", 6000, 0.015, 0.12 * vol, 0.001, 0.02, 0, 0.02));
  },
  // a short whistle on the matching bell's pitch, with a tiny flutter at the end
  chirp(which, vol = 0.5) {
    const f = midi(PITCH[which]);
    play("sine", f, 0.14, vol, 0.004, 0.08, 0.6, 0.06);
    Anim.after(0.14, () => play("sine", f * 1.03, 0.03, vol * 0.5, 0.002, 0.02, 0, 0.02));
  },
  songNote(which) {
    Sfx.bell(which, 0.45);
    Sfx.chirp(which, 0.45);
  },
  jingle(vol = 0.1) { times(3, 0.03, () => play("noise", 6500, 0.012, vol, 0.001, 0.015, 0, 0.015)); },
  squawk() { times(2, 0.1, (i) => play("sawtooth", i ? 230 : 320, 0.12, 0.6)); },
  release() {
    play("square", 120, 0.08, 0.4);
    for (let i = 0; i < 6; i++) Anim.after(0.05 + i * 0.03, () => play("sine", 300 + i * 70, 0.03, 0.35));
  },
  fwip() { times(5, 0.03, (i) => play("sine", 500 - i * 60, 0.03, 0.25)); },
  plink() { play("sine", 1800, 0.03, 0.4, 0.001, 0.15, 0, 0.1); },
  roll() { play("noise", 500, 0.02, 0.2, 0.001, 0.02, 0, 0.02); },
  bump() { play("noise", 800, 0.01, 0.2, 0.001, 0.01, 0, 0.01); },
  flap() { times(6, 0.12, () => play("noise", 500, 0.04, 0.2, 0.005, 0.03, 0, 0.02)); },
  jam() { play("square", 70, 0.3, 0.45); },
  fanfare() {
    const notes = [72, 76, 79, 84, 79, 84];
    times(notes.length, 0.13, (i) => play("triangle", midi(notes[i]), i === 5 ? 0.4 : 0.1, 0.45));
  },
};
