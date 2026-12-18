// Puzzle state and rules. No drawing and no page code here, so the tests can run it headless.
// Every object is worked by hand: each has its own push, weight and catch.
// Feel: big moments get a wind-up, a hit-stop freeze + shake (Fx.hit), overshoot easing and particles.

import * as Anim from "./anim.js";
import { Fx } from "./fx.js";
import { Sfx } from "./sfx.js";
import { Save } from "./save.js";
import { Maze } from "./maze.js";
import { WallRun } from "./wallrun.js";
import * as Ribbon from "./ribbon.js";

export const SONG = ["hi", "lo", "hi", "hi"];                       // the robin's song; re-picked on every reset
export const CODE = ["star", "tree", "cane"];                       // left, middle and right reel; re-picked on every reset
export const SYMBOLS = ["star", "flake", "tree", "bell", "cane"];   // the order they come round on a reel
export const BIRD_INSIDE = { x: 238, y: 129 };   // asleep behind the dial door
export const BIRD_HOME = { x: 200, y: 72 };      // perched on the bow
export const BIRD_READY = { x: 234, y: 76 };     // beside the bow, ribbon end in her beak
export const WINDOW_GAP = { x: 350, y: 62 };     // where she slips out
export const TABLE_Y = 178;
export const CANDLE_OK = [0.55, 0.75];           // the height where the shadows come into focus

const CANDLE_MIN = 0.1, CANDLE_START = 0.2;
const CANDLE_FADE = 0.25;     // how far outside that band the shadows blur away completely
const DIAL_MARK = 45;         // degrees between the numbers on the dial (1 at the top, up to 8)
const DIAL_REST = 0.35;       // pause this long on a number to enter it
const WIND_TIME = 0.65;       // seconds of holding the key for a full wind
const WIND_TURN = Math.PI;    // how far the key turns for a full wind: half a turn plays the whole song
const NOTE_GAP = 0.46;        // between the notes as it unwinds
const IDLE_SING = 6;          // left alone on the bow this long, she sings her song again by herself
const TICK = 1 / 12;          // how much of an object's travel passes between ticks
// the bauble on its thread: the maze's marble
export const THREAD = { x: 60, top: 9, len: 95 };  // pivot on the wire, and thread length to the bauble's cap
export const BAUBLE_R = 5;
export const MOUSEHOLE = { x: 133, y: TABLE_Y };   // the little arch in the box front, at table level
export const SIDEPORT = { x: 266, y: 141, r: 5 };  // the little round window in the box's right side
const BURN_H = 0.93;          // below this the flame can't reach above the bauble to the thread (for the hints)
const BURN_TIME = 1.2;        // seconds of flame on the thread to burn it through
const SWING_MAX = (15 * Math.PI) / 180;   // how far a full tilt swings the bauble
const THREAD_HIT = 5;         // px either side of the flame that still catches the thread
const WINDOW_CRACK = 0.2;     // how far the window gives while its hook still holds it

let P = null;
/** Set by the page: told about moments worth a big effect, as (name, x, y). */
export const hooks = { effect: () => {}, reset: () => {} };

const nearest = (x) => Math.floor(x + 0.5);
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const rnd = (a, b) => a + Math.random() * (b - a);

export const state = () => P;

/** Where the flame sits: on top of the candle. */
export const wick = () => [80, 160 - 46 * P.candleH];

/** How sharp the shadows are: 1 with the candle in the sweet spot, fading to 0 outside it. */
export function shadowFocus() {
  if (!P.candleLit) return 0;
  const h = P.candleH, [lo, hi] = CANDLE_OK;
  const off = h < lo ? lo - h : h > hi ? h - hi : 0;
  return Math.max(0, 1 - off / CANDLE_FADE);
}

// three numbers from 1 to 8, never the same twice running, and not starting where the dial is now
function newCombo(last) {
  return [0, 0, 0].map(() => {
    let n = 1 + Math.floor(Math.random() * 7);
    if (n >= last) n++;
    return (last = n);
  });
}

// A new slot code, filled into CODE in place (the scene imports it): three different symbols,
// none of them the one its reel starts on, so no reel is already right.
function newCode(start) {
  const used = new Set();
  start.forEach((r, i) => {
    const skip = SYMBOLS[mod(nearest(r), SYMBOLS.length)];
    const pick = SYMBOLS.filter((s) => s !== skip && !used.has(s));
    CODE[i] = pick[Math.floor(Math.random() * pick.length)];
    used.add(CODE[i]);
  });
}

// A new song for the robin, filled into SONG in place: four notes with both bells in it,
// and never the same tune as last time.
function newSong() {
  const last = SONG.join(" ");
  do {
    for (let i = 0; i < SONG.length; i++) SONG[i] = Math.random() < 0.5 ? "hi" : "lo";
  } while (!SONG.includes("hi") || !SONG.includes("lo") || SONG.join(" ") === last);
}

export function reset() {
  Anim.clear();
  Maze.reset();
  const startReels = [1, 3, 1];
  newCode(startReels);
  newSong();
  P = {
    time: 0, started: null, elapsed: null,
    candleLit: false, light: 0, candleH: CANDLE_START, focused: false, lighting: false,
    shutter: 0, shutterV: 0, shutterUp: false,
    reel: startReels, reelV: [0, 0, 0], slotShake: 0,        // reel positions are counted in symbols
    drawerUnlocked: false, latch: 0, drawer: 0, drawerOpen: false, give: 0, pushed: 0,
    // the marble: a bauble hung on a thread by the candle until the flame burns it free, then through the maze,
    // out of the side window and up the wall run to knock the window's hook off
    marble: "hanging", thread: 0, swingA: 0, swingV: 0, swingWant: 0,
    bx: THREAD.x, by: THREAD.top + THREAD.len + BAUBLE_R + 2, bvx: 0, bvy: 0, bounces: 0, burnT: 0,
    mx: 0, my: 0, mvx: 0, mvy: 0, windowLatched: true, hookUp: 0,
    mazeDone: false, combo: [], slip: 0,
    dial: 0, dialIn: 0, dialIdle: 0, dialMoved: false, door: 0, doorShake: 0,
    birdAwake: false, birdState: "inside", birdX: BIRD_INSIDE.x, birdY: BIRD_INSIDE.y,
    flap: false, birdWobble: 0, crouch: 0, peck: 0,
    // the wind-up key: how wound it is, the angle it's drawn at, and the notes it still has to play
    wind: 0, keyAngle: 0, idleSingT: IDLE_SING, song: null, singT: 0, bulb: null, bulbT: 0, sung: false, input: [], deafT: 0,
    window: 0, windowOpen: false, latchOpen: false, latchTurn: 0, windowShake: 0, gustT: 0,
    tugT: 1, ribbon: null, goneT: null,
    popping: false, lidAjar: false, lidLift: 0, lid: 0, leak: 0, rays: 0, inner: 0, bow: 1, popCard: 0, popTrees: 0,
    // camera: "room" or a close-up. cine = the camera is showing something, so input waits
    view: "room", shown: null, zoom: 0, cine: false, cheerT: 0,
    solved: false, showCard: false, endTag: 0, jam: null, jamT: 0,
    boxShake: 0, lidShake: 0, drawerShake: 0,
    // things that hang and swing (angle, velocity)
    swing: { lo: { a: 0, v: 0 }, hi: { a: 0, v: 0 }, endTag: { a: 0, v: 0 } },
    jingleCool: 0,
    held: {},                // objects the player has hold of right now
    ticks: {},               // travel since each object last ticked
    press: {}, particles: [],
    snoreT: 1.5, smokeT: 0.5, moteT: 0.3, glintT: 0,
  };
  Maze.onGoal = mazeGoal;
  WallRun.reset();
  WallRun.onTop = latchFree;
  hooks.reset();
}

/** Reset behind an iris wipe. */
export const requestReset = () => Fx.irisTo(reset);

// She flew off without the ribbon: put her back on the bow with the window shut. Everything solved before her stays
// solved, and the clock keeps running.
function restoreRobin() {
  Anim.clear();
  Object.assign(P, {
    jam: null, jamT: 0, birdState: "lid", birdAwake: true, birdX: BIRD_HOME.x, birdY: BIRD_HOME.y,
    flap: false, goneT: null, ribbon: null, bow: 1, crouch: 0, peck: 0, birdWobble: 0,
    window: 0, windowOpen: false, latchOpen: false, latchTurn: 0, windowShake: 0,
    song: null, input: [], wind: 0, keyAngle: 0, deafT: 0, singT: 0, bulbT: 0, idleSingT: 0.8,
    view: "room", shown: null, zoom: 0, cine: false, particles: [], held: {}, boxShake: 0, lidShake: 0,
  });
  hooks.reset();
}
/** Call her back behind an iris wipe, after she's flown off empty-beaked. */
export const requestRestore = () => Fx.irisTo(restoreRobin);

/** Is the player locked out right now? */
export const locked = () => !P || !!P.jam || P.solved || P.popping || P.cine || Fx.busy();

const markStart = () => { P.started ??= P.time; };

function particle(kind, x, y, vx = 0, vy = 0, life = 1, extra) {
  P.particles.push({ kind, x, y, vx, vy, t: 0, life, ph: rnd(0, 6.28), s: 1, ...extra });
}

// give everything that hangs a push
function knock(k) {
  for (const [name, o] of Object.entries(P.swing))
    o.v += (Math.random() < 0.5 ? -1 : 1) * k * rnd(0.6, 1) * (name === "endTag" ? 0.6 : 1);
}
function hitFx(stop, amp, dur) {
  Fx.hit(stop, amp, dur);
  knock(amp * 1.6);
}
function shake(key, amount, dur = 0.35) {
  if (key === "lidShake" || key === "boxShake") knock(amount * 1.4);
  P[key] = amount;
  Anim.tween(P, key, 0, dur, null, "out");
}
function dust(x0, x1, y, n, power = 1) {
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n + rnd(-2, 2), dir = x < (x0 + x1) / 2 ? -1 : 1;
    particle("dust", x, y, dir * rnd(10, 35) * power, rnd(-12, -3), rnd(0.5, 0.9), { s: rnd(2, 3.5), grow: rnd(4, 7) });
  }
}
function glints(cx, cy, spread, n) {
  for (let i = 0; i < n; i++)
    particle("glint", cx + rnd(-spread, spread), cy + rnd(-spread * 0.5, spread * 0.5), 0, 0, rnd(0.35, 0.7), { s: rnd(2, 4) });
}
function feathers(n = 3) {
  for (let i = 0; i < n; i++)
    particle("feather", P.birdX + rnd(-6, 6), P.birdY - rnd(8, 14), rnd(-30, 30), rnd(-40, -15), rnd(1, 1.5));
}
// a quick squash (+) or stretch (-) of the robin that springs back
function squash(from, dur = 0.3) {
  P.crouch = from;
  Anim.tween(P, "crouch", 0, dur, null, "back");
}
// the fairy lights chase once whenever a step is solved
const cheer = () => { P.cheerT = 1.2; };

// tick as an object moves; true each time one sounds
function ticked(key, travel, every = TICK) {
  P.ticks[key] = (P.ticks[key] || 0) + Math.abs(travel);
  if (P.ticks[key] < every) return false;
  P.ticks[key] %= every;
  return true;
}

function jam(kind) {
  if (P.jam) return;
  P.jam = kind;
  P.jamT = 0;
  Sfx.jam();
  hitFx(0.1, 2, 0.3);
  shake("boxShake", 1, 0.5);
}

// ---------------------------------------------------------------- camera

function setView(v) {
  if (v === P.view) return;
  letGo();
  Maze.turnBack();   // stepping away from the drawer puts the box back the right way up
  P.view = v;
  if (v === "room") {
    Sfx.click();
    Anim.tween(P, "zoom", 0, 0.3, () => { if (P.view === "room") P.shown = null; }, "in");
  } else {
    P.shown = v;
    Sfx.slide();
    Anim.tween(P, "zoom", 1, 0.35, null, "back");
  }
}

/** The player moves the camera. */
export function go(v) {
  if (locked()) return;
  markStart();
  setView(v);
}

// Take the camera to something that just changed. onArrive runs once it's in frame; after `hold` seconds the camera
// goes back to the room, or stays put if stay is true. onDone, if given, takes over releasing P.cine.
function reveal(view, onArrive, hold, stay, onDone) {
  P.cine = true;
  let wait = 0;
  if (P.view !== view && P.view !== "room") {
    setView("room");      // pull out first, so it's clear where on the box we're going
    wait = 0.4;
  }
  Anim.after(wait, () => {
    const there = P.view === view;
    setView(view);
    Anim.after(there ? 0.1 : 0.5, () => {
      onArrive?.();
      Anim.after(hold, () => {
        if (!stay) setView("room");
        Anim.after(stay ? 0 : 0.35, () => (onDone ? onDone() : (P.cine = false)));
      });
    });
  });
}

// ---------------------------------------------------------------- candle

// A chime as the shadows come sharp, whether by moving the candle or lighting one already the right height.
function checkFocus() {
  const sharp = shadowFocus() >= 1;
  if (sharp && !P.focused) {
    Sfx.plink();
    glints(80, 82, 28, 4);
    if (!P.drawerUnlocked) cheer();
  }
  P.focused = sharp;
}

/** The candle itself doesn't light: the flint button answers with a glint. */
export function touchCandle() {
  if (locked() || P.lighting || P.candleLit) return;
  markStart();
  Sfx.tick();
  glints(121, 130, 3, 3);
}

/** The flint button on the side of the box: strikes sparks at the wick, or snuffs it. */
export function strikeFlint() {
  if (locked() || P.lighting) return;
  markStart();
  P.press.flint = 0.15;
  const [wx, wy] = wick();
  if (P.candleLit) {
    P.candleLit = P.focused = false;
    Sfx.fwip();
    Anim.tween(P, "light", 0, 0.25, null, "out");
    for (let i = 0; i < 3; i++)
      particle("smoke", wx + rnd(-2, 2), wy - 6, rnd(-6, 6), rnd(-20, -10), rnd(1, 1.6), { s: 1.5, grow: rnd(2, 4) });
    return;
  }
  Sfx.spark();
  for (let i = 0; i < 12; i++) particle("spark", 117, 130, rnd(-150, -50), rnd(-90, 0), rnd(0.4, 0.9));
  P.lighting = true;
  Anim.after(0.2, () => {
    P.lighting = false;
    P.candleLit = true;
    Sfx.whoosh();
    cheer();
    checkFocus();
    // the light flares past its size and settles
    Anim.tween(P, "light", 1.4, 0.12, () => Anim.tween(P, "light", 1, 0.8, null, "out"), "out");
  });
}

/**
 * Slide the candle up (+) or down (-). A short candle throws the shadows up off the wall; raising it brings them
 * down into view and into focus. It moves unlit too.
 */
export function raiseCandle(d) {
  if (locked() || !d) return;
  markStart();
  P.candleH = clamp(P.candleH + d, CANDLE_MIN, 1);
  if (ticked("candle", d)) Sfx.tick();
  checkFocus();
}

// ---------------------------------------------------------------- slot

/** Push the roller shutter up by its lip. It's on a spring, and only catches at the very top. */
export function liftShutter(d) {
  if (locked() || P.shutterUp) return;
  markStart();
  P.held.shutter = true;
  P.shutterV = 0;
  P.shutter = clamp(P.shutter + d);
  if (d && ticked("shutter", d)) Sfx.tick();
  if (P.shutter < 1) return;
  P.shutterUp = true;
  Sfx.clunk();
  cheer();
  hitFx(0.05, 1, 0.15);
}

/** The symbol reel i is resting on (or closest to). */
export const reelSymbol = (i) => SYMBOLS[mod(nearest(P.reel[i]), SYMBOLS.length)];

const reelsLive = () => P.shutterUp && !P.drawerUnlocked;

function moveReel(i, d) {
  const was = nearest(P.reel[i]);
  P.reel[i] += d;
  if (nearest(P.reel[i]) !== was) Sfx.tick();
}

/** Roll reel i by d symbols. */
export function spinReel(i, d) {
  if (locked() || !reelsLive()) return;
  markStart();
  P.held["reel" + i] = true;
  P.reelV[i] = 0;
  moveReel(i, d);
}

/** Let go of reel i, still turning at v symbols a second. */
export function flickReel(i, v = 0) {
  P.held["reel" + i] = false;
  if (!locked() && reelsLive()) P.reelV[i] = clamp(v, -14, 14);
}

/** The check button beside the reels. */
export function checkCode() {
  if (locked()) return;
  markStart();
  P.press.check = 0.2;
  Sfx.click();
  if (!reelsLive()) return;
  P.reelV = [0, 0, 0];
  P.reel = P.reel.map(nearest);
  if (CODE.some((sym, i) => reelSymbol(i) !== sym)) {
    Anim.after(0.12, () => {
      Sfx.buzz();
      hitFx(0.04, 1, 0.15);
      shake("slotShake", 1, 0.4);
    });
    return;
  }
  P.drawerUnlocked = true;
  P.cine = true;
  cheer();
  Sfx.plink();
  hooks.effect("solve", 160, 110);
  hitFx(0.05, 1, 0.12);
  // pull back to the room to show the latch give way, then return to the reels
  Anim.after(0.6, () => reveal("room", () => {
    Sfx.tick();
    Anim.tween(P, "latch", 1, 0.4, () => {
      Sfx.unlock();
      hitFx(0.08, 2, 0.2);
      glints(224, 146, 14, 5);
      shake("drawerShake", 1, 0.35);
    }, "in");
  }, 1.1, true, () => {
    setView("slot");
    Anim.after(0.35, () => { P.cine = false; });
  }));
}

// ---------------------------------------------------------------- drawer and marble

/** Pull the drawer by d (1 = its whole travel). Locked, it only gives a little and rattles on its catch. */
export function pullDrawer(d) {
  if (locked() || P.drawerOpen) return;
  markStart();
  P.held.drawer = true;
  if (!P.drawerUnlocked) {
    P.pushed = clamp(P.pushed + d);
    P.give = Math.min(1, P.pushed * 8);
    if (d > 0 && ticked("drawer", d)) {
      Sfx.rattle();
      shake("drawerShake", 1, 0.2);
    }
    return;
  }
  if (d <= 0) return;
  // stiff to start, then it slides
  P.drawer = clamp(P.drawer + d * (P.drawer < 0.08 ? 0.4 : 1.15));
  if (ticked("drawer", d)) Sfx.tick();
  if (P.drawer < 1) return;
  P.drawerOpen = true;
  Sfx.slide();
  hitFx(0.03, 1, 0.12);
  dust(160, 240, 238, 5);
  Anim.after(0.3, marbleIn);
}

// ---------------------------------------------------------------- the bauble on its thread

// A silver bauble hangs on a thread from the fairy lights, just left of the candle. It's the maze's marble. Tilting
// swings it. With the candle all the way up the flame reaches past the bauble to the thread, so swinging the thread
// into the flame and holding it there burns it through: the bauble flies off, bounces, and rolls into the little hole
// in the box front and down through the works into the tray.

/** How hard it's tilted, -1 (left) .. 1 (right, toward the flame). Held only while the player tilts it. */
export function tiltBauble(k) {
  if (!P) return;
  P.swingWant = locked() ? 0 : clamp(k, -1, 1) * SWING_MAX;
}

/** The bauble's centre and the end of its thread, swung out by the pendulum. */
export function baublePos() {
  const a = P.swingA, d = THREAD.len + BAUBLE_R + 2;
  return [THREAD.x + d * Math.sin(a), THREAD.top + d * Math.cos(a), THREAD.x + THREAD.len * Math.sin(a), THREAD.top + THREAD.len * Math.cos(a)];
}

/** The tip of the flame. */
export function flameTip() {
  const [wx, wy] = wick();
  return [wx, wy + 1 - 20 * Math.min(1, P.light)];
}

/** Is the flame on the thread right now? The thread only runs above the bauble, so the flame's tip has to reach above
 *  the thread's end, and the thread has to pass through the flame there. */
export function burning() {
  if (P.marble !== "hanging" || !P.candleLit || P.light < 0.5 || P.jam || P.solved) return false;
  const [fx, fy] = flameTip(), ey = baublePos()[3];
  if (fy > ey - 1.5) return false;
  const y = Math.min(ey, fy + 2);
  return Math.abs(THREAD.x + (y - THREAD.top) * Math.tan(P.swingA) - fx) <= THREAD_HIT;
}

// The marble is inside the box; once the drawer is out too, it drops into the tray and the maze is live.
function marbleIn() {
  if (!P.drawerOpen || P.marble !== "inside" || Maze.state !== "idle") return;
  P.marble = "tray";
  Sfx.plink();
  Maze.start();
}

function snapThread() {
  const [bx, by, ex, ey] = baublePos();
  // it flies off the way it was swinging, up and over the candle
  Object.assign(P, { marble: "falling", bx, by, bvx: Math.max(50, P.swingV * (THREAD.len + 7)), bvy: -40, bounces: 0 });
  Sfx.release();
  hitFx(0.04, 1, 0.15);
  glints(ex, ey - 4, 6, 3);
  cheer();
}

function updateBauble(dt) {
  // the pendulum: pulled toward where the tilt says down, lightly damped, so it sways and settles
  P.swingV += (-40 * (P.swingA - P.swingWant) - 2.5 * P.swingV) * dt;
  P.swingA += P.swingV * dt;
  if (P.marble === "hanging") {
    if (burning()) {
      P.thread += dt / BURN_TIME;
      if ((P.burnT -= dt) <= 0) {
        P.burnT = rnd(0.08, 0.16);
        Sfx.tick();
        const [tx, ty] = flameTip();
        particle("spark", tx, ty + rnd(-2, 2), rnd(-30, 30), rnd(-60, -20), rnd(0.25, 0.5));
        particle("smoke", tx, ty - 4, rnd(-4, 4), rnd(-18, -10), rnd(0.8, 1.2), { s: 1.5, grow: rnd(2, 3) });
      }
      if (P.thread >= 1) snapThread();
    } else if (P.thread > 0) P.thread = Math.max(0, P.thread - dt * 0.5);     // a smoulder that goes cold
  } else if (P.marble === "falling") {
    P.bvy += 520 * dt;
    P.by += P.bvy * dt;
    P.bx = Math.min(MOUSEHOLE.x, P.bx + P.bvx * dt);
    const floorY = TABLE_Y - BAUBLE_R;
    if (P.by >= floorY) {
      P.by = floorY;
      Sfx.bump();
      dust(P.bx - 6, P.bx + 6, TABLE_Y - 1, 3, 0.6);
      if (P.bounces < 1) {
        P.bounces++;
        P.bvy *= -0.35;
        P.bvx *= 0.6;
      } else {
        P.marble = "rolling";
        P.bvy = 0;
      }
    }
  } else if (P.marble === "rolling") {
    P.bx += 55 * dt;
    if (P.bx >= MOUSEHOLE.x) {
      P.marble = "inside";
      // it rattles down through the works
      for (let i = 0; i < 4; i++) Anim.after(0.1 + i * 0.14, () => {
        Sfx.roll();
        shake("boxShake", 0.3, 0.1);
      });
      Anim.after(0.8, marbleIn);
    }
  }
}

/** Turn the box over (or back), from the drawer front. Only in the drawer close-up, and not while the phone's own
 * tilt says which way up it is. */
export function turnTray() {
  if (locked() || P.view !== "drawer" || Maze.state !== "rolling" || Maze.tilted) return;
  Maze.turnOver();
  shake("drawerShake", 0.6, 0.15);
}

/** Lean the marble tray, -1 (left) to 1 (right), as seen on screen: it turns that much further that way. */
export function leanTray(k) {
  Maze.want = locked() || P.view !== "drawer" ? 0 : clamp(k, -1, 1);
}

/** The phone's gravity in screen coordinates (y down), while the tray is live. */
export function tiltTray(sx, sy) {
  if (locked() || P.view !== "drawer" || Maze.state !== "rolling") return;
  Maze.feel(sx, sy);
}

/** The marble drops into the works and pushes up a slip with the combination for the dial. */
export function mazeGoal() {
  P.mazeDone = true;
  P.combo = newCombo(dialNumber());
  P.cine = true;
  Sfx.plink();
  hitFx(0.04, 1, 0.1);
  hooks.effect("solve", 232, 202);
  cheer();
  for (let i = 1; i <= 5; i++) Anim.after(0.15 + i * 0.1, () => {
    Sfx.roll();
    shake("boxShake", 0.3, 0.1);
  });
  Anim.after(0.9, () => {
    Sfx.unlock();
    Anim.tween(P, "slip", 1, 0.45, () => { P.cine = false; }, "back");
  });
  // and the marble itself turns up behind the little window in the box's right side
  Anim.after(1.5, () => {
    P.marble = "side";
    Sfx.plink();
    glints(SIDEPORT.x, SIDEPORT.y, 5, 3);
  });
}

// ---------------------------------------------------------------- the marble, out of the box and up the wall

// After the maze the marble sits behind a little round window in the box's right side. On the Playdate, folding the
// crank away swings its magnet down onto it and pulling the crank out draws it out. Here: touch the window to catch it
// on the magnet, then pull it out. It drops to the table and rolls to the foot of the wall run.

/** Touch the side window: catch the marble on the magnet, or (caught) pull it out. */
export function touchSideport() {
  if (locked()) return;
  if (P.marble === "side") hookMarble();
  else if (P.marble === "hooked") pullMarble();
}

/** Drag the marble out of the side window, once it's caught. */
export function dragSideport(d) {
  if (locked() || P.marble !== "hooked" || d <= 0) return;
  P.pulled = (P.pulled || 0) + d;
  if (P.pulled > 0.4) pullMarble();
}

function hookMarble() {
  markStart();
  P.marble = "hooked";
  P.pulled = 0;
  Sfx.click();
  Sfx.unlock();
  shake("boxShake", 0.4, 0.15);
  glints(SIDEPORT.x, SIDEPORT.y, 4, 2);
}

function pullMarble() {
  Object.assign(P, { marble: "out", cine: true, mx: SIDEPORT.x, my: SIDEPORT.y, mvx: 70, mvy: -60, bounces: 0 });
  Sfx.release();
  hitFx(0.04, 1, 0.12);
}

/** Lean the wall run, -1 (left) .. 1 (right). Held only while the player leans it. */
export function tiltRun(k) {
  WallRun.grav = null;
  WallRun.want = locked() || P.marble !== "run" ? 0 : clamp(k, -1, 1);
}

/** The phone's gravity in screen coordinates (y down), while the marble's on the wall run; null lets go. */
export function gravityRun(g) {
  WallRun.grav = !g || locked() || P.marble !== "run" ? null : g;
}

/** The marble has knocked the window's hook off from underneath. */
function latchFree() {
  P.marble = "sill";
  P.windowLatched = false;
  WallRun.want = 0;
  WallRun.grav = null;
  Sfx.clunk();
  Sfx.release();
  hitFx(0.06, 2, 0.2);
  Anim.tween(P, "hookUp", 1, 0.35, null, "back");
  shake("windowShake", 1, 0.3);
  glints(345, 66, 10, 5);
  hooks.effect("solve", 352, 90);
  cheer();
}

function updateMarbleOut(dt) {
  if (P.marble === "out") {
    P.mvy += 520 * dt;
    P.mx += P.mvx * dt;
    P.my += P.mvy * dt;
    const floorY = TABLE_Y - WallRun.R - 1;
    if (P.my >= floorY) {
      P.my = floorY;
      if (P.bounces < 1) {
        P.bounces++;
        P.mvy *= -0.35;
        Sfx.bump();
        dust(P.mx - 4, P.mx + 4, TABLE_Y - 1, 2, 0.5);
      } else {
        P.mvy = 0;
        P.mvx = Math.max(P.mvx, 45);
      }
      if (P.mx >= WallRun.RAILS[0].x1) {
        P.marble = "run";
        P.cine = false;
        Sfx.roll();
        WallRun.start();
      }
    }
  } else if (P.marble === "run") {
    WallRun.step(dt);
    if (WallRun.bump > 0) {
      Sfx.bump();
      WallRun.bump = 0;
    }
  }
}

// ---------------------------------------------------------------- dial lock

/** The number the pointer is on (or closest to). */
export const dialNumber = () => mod(nearest(P.dial / DIAL_MARK), 8) + 1;

/** Turn the dial by deg. Pausing on a number enters it. */
export function turnDial(deg) {
  if (locked() || P.view !== "door" || P.birdState !== "inside" || !deg) return;
  markStart();
  const was = nearest(P.dial / DIAL_MARK);
  P.dial += deg;
  P.dialIdle = 0;
  P.dialMoved = true;
  if (nearest(P.dial / DIAL_MARK) !== was) Sfx.dial();
}

// It counts if it's the next one, whichever way the dial was turned.
function enterNumber() {
  if (!P.mazeDone || P.birdState !== "inside" || P.dialIn >= P.combo.length) return;
  if (dialNumber() !== P.combo[P.dialIn]) return;
  P.dialIn++;
  Sfx.unlock();
  hitFx(0.04, 1, 0.12);
  if (P.dialIn < P.combo.length) return;
  P.cine = true;
  Anim.after(0.4, openDoor);
}

// The door springs open on the sleeping robin, seen from the close-up; she wakes, then flies up to the bow.
function openDoor() {
  cheer();
  reveal("door", () => {
    Sfx.rattle();
    shake("doorShake", 1, 0.4);
    Anim.after(0.4, () => {
      Sfx.clunk();
      Sfx.release();
      hitFx(0.08, 2, 0.25);
      Anim.tween(P, "door", 1, 0.45, null, "back");
      dust(222, 260, 130, 5, 0.7);
      P.snoreT = 0.2;
    });
    // a moment asleep, then her eye opens
    Anim.after(1.7, () => {
      P.birdAwake = true;
      Sfx.chirp("hi");
      shake("birdWobble", 2, 0.4);
      squash(-0.5);
      glints(P.birdX + 9, P.birdY - 20, 8, 3);
    });
  }, 2.5, false, birdFlyUp);
}

// ---------------------------------------------------------------- robin

function birdFlyUp() {
  P.birdState = "flyup";
  P.flap = true;
  Sfx.flap();
  feathers();
  Anim.tween(P, "birdX", BIRD_HOME.x, 0.9, null, "inout");
  Anim.tween(P, "birdY", BIRD_HOME.y - 22, 0.6, () => {
    Anim.tween(P, "birdY", BIRD_HOME.y, 0.3, () => {
      P.birdState = "lid";
      P.flap = false;
      P.cine = false;
      Sfx.chirp("hi");
      squash(1);
      shake("lidShake", 0.4, 0.2);
      // the window's already open: she's off, without the ribbon. Otherwise she sings her song soon after.
      if (P.windowOpen) Anim.after(0.8, birdLeave);
      else P.idleSingT = 0.8;
    }, "in");
  }, "out");
}

/** Wind the key for dt seconds. */
export function windKey(dt) {
  if (locked()) return;
  markStart();
  P.held.key = true;
  P.song = null;
  P.idleSingT = IDLE_SING;
  const was = P.wind;
  P.wind = Math.min(1, P.wind + dt / WIND_TIME);
  P.keyAngle += (P.wind - was) * WIND_TURN;
  if (ticked("key", P.wind - was, 1 / 16)) Sfx.ratchet(P.wind);
  if (P.wind === 1 && was < 1) Sfx.click();
}

/** Let the key go: it unwinds, and once the robin is out any wind at all has her sing the whole song. */
export function releaseKey() {
  if (!P.held.key) return;
  P.held.key = false;
  if (P.birdState !== "lid" || P.wind <= 0) return;
  startSong();
}

// She sings the whole song through; a half-rung answer starts over.
function startSong() {
  P.song = { i: 0, n: SONG.length, t: 0.15 };
  P.input = [];
}

function singNote(i) {
  const note = SONG[i];
  if (i === SONG.length - 1) P.sung = true;
  P.singT = 1.6;
  Sfx.songNote(note);
  squash(-0.6, 0.2);
  P.bulb = note;             // the fairy lights over the matching bell flash with her
  P.bulbT = 0.34;
  P.swing[note].v += note === "hi" ? 2 : -2;
  particle("note", P.birdX + 20, P.birdY - 24, 14, -14, 1, { hi: note === "hi" });
}

export function ringBell(which) {
  if (locked()) return;
  markStart();
  Sfx.bell(which);
  const dir = which === "hi" ? 1 : -1;
  P.swing[which].v += 5 * dir;
  P.press[which] = 0.15;
  particle("note", which === "hi" ? 262 : 140, 60, 10 * dir, -14, 0.9, { hi: which === "hi" });

  if (P.birdState !== "lid" || P.deafT > 0 || P.song) return;
  P.idleSingT = IDLE_SING;          // she won't start singing over an answer
  P.input.push(which);
  const i = P.input.length - 1;
  if (which !== SONG[i]) {
    P.input = [];
    P.deafT = 0.8;
    Anim.after(0.3, () => {
      Sfx.squawk();
      shake("birdWobble", 3, 0.5);
      squash(-1, 0.35);
      particle("bang", P.birdX + 12, P.birdY - 36, 0, -10, 0.8);
    });
  } else if (i === SONG.length - 1) {
    P.cine = true;
    P.singT = 0;
    cheer();
    Anim.after(0.35, () => {
      // the window was opened just as she was answered: she's already on her way
      if (P.birdState !== "lid") return;
      reveal("bow", birdGrab, 1.8, false, () => {
        P.cine = false;
        if (P.windowOpen) birdLeave();
      });
    });
  } else {
    // she echoes a right note back
    Anim.after(0.2, () => {
      Sfx.chirp(which, 0.25);
      squash(-0.4, 0.2);
    });
  }
}

/** The tip of her beak. P.peck dips her head: 0 = up, 1 = down at her feet. */
export const beak = () => [P.birdX + 17 + 3 * P.peck, P.birdY - 19 + 3 * P.crouch + 12 * P.peck];

/** Once she's through the window she's a speck flying off over the snow. */
export function speck() {
  const u = P.goneT / 2.5;
  return [352 + 24 * u, 56 - 16 * u + Math.sin(P.goneT * 14) * 1.5];
}

// The ribbon follows her, out of the bow and then out of the window.
function updateRibbon(dt) {
  const r = P.ribbon;
  if (!r) return;
  if (P.goneT !== null) {
    r.len -= 280 * dt;                                       // drawn out through the window after her
    if (r.len < 4) P.ribbon = null;
    else Ribbon.update(r, dt, ...speck());
    return;
  }
  const freed = Ribbon.update(r, dt, ...beak());
  if (P.flap) P.bow = r.bow * Ribbon.left(r, r.from);        // the loops feed it as she pulls
  if (freed) {
    Sfx.unlock();
    shake("lidShake", 0.8, 0.25);
  }
}

// Answered right: she bends down and picks up a ribbon end, then hops off the bow with it and turns to the window.
function birdGrab() {
  Anim.tween(P, "crouch", 0.5, 0.2, null, "out");
  Anim.tween(P, "peck", 1, 0.2, null, "inout");
  Anim.after(0.22, () => {
    P.ribbon = Ribbon.create();                              // the bow's tail, now held in her beak
    Anim.tween(P.ribbon, "grip", 1, 0.1, null, "out");
    Sfx.tick();
  });
  Anim.after(0.36, () => {
    Anim.tween(P, "peck", 0, 0.2, null, "back");
    Anim.tween(P, "crouch", 0, 0.2, null, "out");
  });
  Anim.after(0.68, () => {
    if (P.birdState !== "lid") return;
    P.birdState = "hopping";
    squash(-0.5, 0.2);
    Sfx.flap();
    dust(P.birdX - 10, P.birdX + 10, P.birdY - 2, 3, 0.6);
    Anim.tween(P, "bow", 0.85, 0.35, null, "out");           // some of the bow comes along
    Anim.tween(P, "birdX", BIRD_READY.x, 0.35, null, "inout");
    Anim.tween(P, "birdY", P.birdY - 12, 0.17, () => {
      Anim.tween(P, "birdY", BIRD_READY.y, 0.18, () => {
        P.birdState = "ready";
        P.tugT = 0.5;
        Sfx.unlock();
        Sfx.chirp("hi");
        squash(1);
        shake("lidShake", 0.5, 0.2);
      }, "in");
    }, "out");
  });
}

// The window is open and she's awake: she's off. With the ribbon in her beak she pulls the bow undone on her way out
// and the lid pops loose. Without it she just goes, and the box can't be opened.
function birdLeave() {
  if (P.jam || !P.birdAwake || !P.windowOpen) return;
  if (P.birdState !== "lid" && P.birdState !== "ready") return;
  const withRibbon = P.birdState === "ready";
  P.cine = true;
  P.singT = 0;
  P.song = null;
  setView("room");
  P.birdState = "leaving";
  Anim.tween(P, "crouch", 1, 0.2, null, "out");
  if (withRibbon) shake("lidShake", 0.8, 0.25);
  Anim.after(0.5, () => {
    P.flap = true;
    squash(-0.5, 0.2);
    Sfx.flap();
    Sfx.chirp("hi");
    // the slack goes out of the ribbon, then it pulls the bow apart (see updateRibbon)
    if (withRibbon) Object.assign(P.ribbon, { slack: 1.01, from: P.ribbon.len, bow: P.bow });
    Anim.tween(P, "birdX", WINDOW_GAP.x, 1, null, "inout");
    Anim.tween(P, "birdY", WINDOW_GAP.y - 20, 0.5, () => Anim.tween(P, "birdY", WINDOW_GAP.y, 0.5, null, "in"), "out");
    feathers();
    hooks.effect("feathers", P.birdX, P.birdY - 12);
  });
  Anim.after(1.55, () => {
    P.birdState = "gone";
    P.flap = false;
    P.goneT = 0;
    if (withRibbon) {
      Ribbon.leave(P.ribbon);
      Anim.tween(P.ribbon, "grip", 1, 0.12, null, "inout");
      Sfx.chirp("lo", 0.25);
      popLid();
    } else Anim.after(0.6, () => jam("flown"));   // the bow stays tied for good
  });
}

// ---------------------------------------------------------------- window

const windowLive = () => P.birdState !== "gone" && P.birdState !== "leaving";

/** Flip the catch that holds the two panes together. It only turns while they're shut. */
export function flipLatch() {
  if (locked() || !windowLive() || P.window > 0.02) return;
  markStart();
  P.latchOpen = !P.latchOpen;
  P.window = 0;
  Sfx.unlock();
  Anim.tween(P, "latchTurn", P.latchOpen ? 1 : 0, 0.18, null, "back");
}

/** Push the panes open (+) or pull them to (-), 1 = all the way. Latched, they only rattle. */
export function pushWindow(d) {
  if (locked() || !windowLive() || !d) return;
  markStart();
  if (!P.latchOpen) {
    if (ticked("window", d, 0.2)) {
      Sfx.rattle();
      shake("windowShake", 1, 0.2);
    }
    return;
  }
  const was = P.windowOpen;
  if (P.windowLatched) {
    // it gives a crack, then the hook across the panes catches
    if (P.window >= WINDOW_CRACK && d > 0) {
      if (ticked("window", d, 0.2)) {
        Sfx.rattle();
        shake("windowShake", 1, 0.2);
      }
      return;
    }
    P.window = clamp(P.window + d, 0, WINDOW_CRACK);
    if (P.window > 0 && P.window < WINDOW_CRACK && ticked("window", d)) Sfx.tick();
    if (P.window >= WINDOW_CRACK) {
      Sfx.clunk();
      hitFx(0.04, 1, 0.12);
      shake("windowShake", 1.2, 0.3);
    }
    return;
  }
  P.window = clamp(P.window + d);
  if (P.window > 0 && P.window < 1 && ticked("window", d)) Sfx.tick();
  P.windowOpen = P.window > 0.999;
  if (P.windowOpen && !was) {
    P.window = 1;
    Sfx.clunk();
    hitFx(0.04, 1, 0.12);
    for (let i = 0; i < 10; i++)
      particle("snow", WINDOW_GAP.x + rnd(-20, 20), 50 + rnd(-18, 18), rnd(-70, -20), rnd(-10, 25), rnd(0.8, 1.6));
    Anim.after(0.5, birdLeave);
  } else if (was && !P.windowOpen) Sfx.click();
}

// ---------------------------------------------------------------- lid and ending

// With the bow pulled undone the lid rattles harder and harder, light leaks from the seam, then it pops.
function popLid() {
  P.popping = true;
  Anim.tween(P, "leak", 1, 0.6, null, "in");
  for (let i = 0; i < 5; i++) Anim.after(i * 0.12, () => {
    Sfx.tick();
    shake("lidShake", 0.3 + i * 0.25, 0.12);
  });
  Anim.after(0.65, () => {
    P.popping = false;
    P.lidAjar = true;
    cheer();
    Sfx.release();
    hitFx(0.1, 3, 0.3);
    Anim.tween(P, "lid", 0.12, 0.3, null, "back");
    Anim.tween(P, "leak", 0.6, 0.5, null, "out");
    dust(121, 279, 76, 6, 0.8);
    // the camera stays in the room: the lid can be lifted from there
    Anim.after(0.5, () => { P.cine = false; });
  });
}

/** Heave the loose lid. It's heavy: it lags behind the hand and sinks again if let go. */
export function liftLid(d) {
  if (locked()) return;
  markStart();
  if (!P.lidAjar) {                       // still tied down
    if (!P.lidShake) {
      Sfx.rattle();
      shake("lidShake", 0.6, 0.25);
    }
    return;
  }
  P.held.lid = true;
  P.lidLift = clamp(P.lidLift + (d > 0 ? d * (0.85 - 0.4 * P.lidLift) : d));
  if (d && ticked("lid", d)) {
    Sfx.tick();
    shake("lidShake", 0.3 + 0.5 * P.lidLift, 0.12);
  }
  if (P.lidLift >= 1) openLid();
}

function openLid() {
  P.solved = true;
  P.elapsed = P.time - (P.started ?? P.time);
  Save.recordSolve(P.elapsed);
  setView("room");          // the whole prize in view
  Sfx.rattle();
  shake("lidShake", 1.2, 0.3);
  Anim.tween(P, "leak", 1.5, 0.3, null, "in");
  Anim.after(0.3, () => {
    Sfx.clunk();
    Fx.doFlash(0.7);
    hitFx(0.1, 3, 0.35);
    P.cheerT = 1e9;
    Anim.tween(P, "lid", 1, 0.7, null, "back");
    Anim.tween(P, "rays", 1, 0.5, null, "out");
    Anim.tween(P, "leak", 0, 0.3);
    dust(121, 279, 86, 8, 1.2);
  });
  // the prize pops up back to front: a card, the little present, then two trees
  Anim.after(0.75, () => {
    Sfx.fanfare();
    Anim.tween(P, "popCard", 1, 0.45, null, "back");
  });
  Anim.after(0.95, () => {
    Anim.tween(P, "inner", 1, 0.5, null, "back");
    Sfx.click();
    hooks.effect("ending", 200, 88);
  });
  Anim.after(1.15, () => {
    Anim.tween(P, "popTrees", 1, 0.4, null, "back");
    Sfx.click();
    glints(200, 60, 40, 6);
  });
  // and a gift tag drops down from the little present
  Anim.after(2.4, () => {
    P.showCard = true;
    Anim.tween(P, "endTag", 1, 0.5, null, "back");
    P.swing.endTag.v = 2.5;
    Sfx.tick();
  });
}

// ---------------------------------------------------------------- per frame

/** The player lets go of everything. */
export function letGo() {
  releaseKey();
  P.held = {};
  P.pushed = 0;
  P.swingWant = 0;
  Maze.want = 0;
  WallRun.want = 0;
}

export function update(dt) {
  P.time += dt;
  if (P.jam) P.jamT += dt;

  // pendulums
  for (const [name, o] of Object.entries(P.swing)) {
    const w = name === "endTag" ? 6 : 9;
    o.v += (-w * w * o.a - 3.2 * o.v) * dt;
    o.a += o.v * dt;
    if (Math.abs(o.a) > 1.1) { o.a = 1.1 * Math.sign(o.a); o.v = 0; }
  }
  P.jingleCool -= dt;
  if (P.jingleCool <= 0) {
    const v = Math.max(Math.abs(P.swing.lo.v), Math.abs(P.swing.hi.v));
    if (v > 4) {
      Sfx.jingle(Math.min(0.25, v * 0.03));
      P.jingleCool = 0.22;
    }
  }
  for (const k of ["cheerT", "singT", "bulbT", "deafT"]) if (P[k] > 0) P[k] -= dt;

  // shutter let go early: it drops shut
  if (!P.shutterUp && !P.held.shutter && P.shutter > 0) {
    P.shutterV += 9 * dt;
    P.shutter -= P.shutterV * dt;
    if (P.shutter <= 0) {
      if (P.shutterV > 1) {
        Sfx.rattle();
        shake("slotShake", Math.min(1, P.shutterV * 0.3), 0.25);
      }
      P.shutter = P.shutterV = 0;
    }
  }
  // reels run on after a flick, then settle on the nearest symbol
  for (let i = 0; i < 3; i++) {
    if (P.held["reel" + i]) continue;
    if (Math.abs(P.reelV[i]) > 1.6) {
      moveReel(i, P.reelV[i] * dt);
      P.reelV[i] *= Math.exp(-3.2 * dt);
    } else {
      P.reelV[i] = 0;
      const to = nearest(P.reel[i]);
      P.reel[i] += (to - P.reel[i]) * Math.min(1, dt * 14);
      if (Math.abs(to - P.reel[i]) < 0.01) P.reel[i] = to;
    }
  }
  if (!P.held.drawer) P.give -= P.give * Math.min(1, dt * 18);
  if (P.lidAjar && !P.solved) {
    const was = P.lidLift;
    if (!P.held.lid && P.lidLift > 0) P.lidLift = Math.max(0, P.lidLift - dt * 0.9);
    if (was > 0) {
      P.lid = 0.12 + 0.08 * P.lidLift;
      P.leak = 0.6 + 0.6 * P.lidLift;
    }
  }

  // the key runs down, with the notes spread along the way
  if (!P.held.key && P.wind > 0) {
    const s = P.song, was = P.wind;
    // while she sings it eases down with the notes left, but never winds back up after a short wind
    P.wind = Math.max(s ? (s.n - s.i) / SONG.length - 0.25 : 0, P.wind - dt * (s ? 0.25 / NOTE_GAP : 1.1));
    P.wind = Math.max(0, Math.min(was, P.wind));
    P.keyAngle -= (was - P.wind) * WIND_TURN;
    if (!s && ticked("key", was - P.wind, 1 / 10)) Sfx.tick();
  }
  if (P.song) {
    P.song.t -= dt;
    if (P.song.t <= 0) {
      singNote(P.song.i++);
      P.song.t = NOTE_GAP;
      if (P.song.i >= P.song.n) P.song = null;
    }
  }
  // left alone on the bow, she sings it again by herself; only out in the room, where the lights can be seen
  if (P.song || P.held.key || P.wind > 0 || P.deafT > 0 || P.cine || P.jam || P.birdState !== "lid") {
    P.idleSingT = IDLE_SING;
  } else if (P.view === "room" && (P.idleSingT -= dt) <= 0) {
    startSong();
  }

  // the dial settles onto a number once it rests, which enters it
  P.dialIdle += dt;
  if (P.dialIdle > DIAL_REST) {
    const to = nearest(P.dial / DIAL_MARK) * DIAL_MARK;
    P.dial += (to - P.dial) * Math.min(1, dt * 14);
    if (Math.abs(to - P.dial) < 0.5) P.dial = to;
    if (P.dialMoved) {
      P.dialMoved = false;
      if (P.view === "door" && !P.cine && !P.jam) enterNumber();
    }
  }
  for (const k of Object.keys(P.press)) if ((P.press[k] -= dt) <= 0) delete P.press[k];

  if (P.birdState === "inside" && !P.birdAwake && !P.jam && (P.snoreT -= dt) <= 0) {
    P.snoreT = rnd(2.2, 3.2);
    particle("z", 256, 98, rnd(4, 8), rnd(-14, -9), rnd(1.3, 1.8), { s: rnd(4, 6) });
  }
  // ribbon in her beak and the window shut: she tugs at it and chirps toward the window
  if (P.birdState === "ready" && !P.windowOpen && !P.jam && (P.tugT -= dt) <= 0) {
    P.tugT = rnd(1.6, 2.4);
    Sfx.chirp(Math.random() < 0.5 ? "hi" : "lo", 0.2);
    squash(0.8, 0.25);
    shake("lidShake", 0.25, 0.15);
    Anim.tween(P, "bow", 0.75, 0.1, () => Anim.tween(P, "bow", 0.85, 0.25, null, "back"), "out");
  }
  if (P.goneT !== null) P.goneT += dt;
  updateRibbon(dt);
  updateBauble(dt);
  updateMarbleOut(dt);

  if (P.windowOpen && (P.gustT -= dt) <= 0) {
    P.gustT = rnd(0.2, 0.45);
    particle("snow", WINDOW_GAP.x + rnd(-18, 18), 50 + rnd(-18, 14), rnd(-45, -10), rnd(0, 20), rnd(1, 2));
  }
  if (P.candleLit) {
    const [wx, wy] = wick();
    if ((P.smokeT -= dt) <= 0) {
      P.smokeT = rnd(0.5, 1.4);
      particle("smoke", wx + rnd(-1, 1), wy - 18, rnd(-2, 2), rnd(-14, -9), rnd(1.4, 2.2), { s: 1, grow: rnd(1.5, 2.5) });
    }
    if ((P.moteT -= dt) <= 0) {
      P.moteT = rnd(0.2, 0.6);
      particle("mote", wx + rnd(-34, 34), wy + rnd(-36, 14), rnd(-3, 3), rnd(-5, 1), rnd(2, 3.5));
    }
  }
  if (P.solved && P.inner > 0.8 && (P.glintT -= dt) <= 0) {
    P.glintT = rnd(0.15, 0.4);
    glints(200, 50, 60, 1);
  }
  updateParticles(dt);
}

function updateParticles(dt) {
  for (const p of P.particles) {
    p.t += dt;
    const k = p.kind;
    if (k === "spark") {
      p.vy += 300 * dt;
      if (p.y >= TABLE_Y - 1 && p.vy > 0) {
        p.y = TABLE_Y - 1;
        p.vy *= -0.35;
        p.vx *= 0.6;
      }
    } else if (k === "feather") {
      p.vy += (22 - p.vy) * 2.5 * dt;
      p.vx *= 1 - 2 * dt;
      p.x += Math.sin(p.t * 5 + p.ph) * 22 * dt;
    } else if (k === "dust" || k === "smoke") {
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - (k === "dust" ? 3 : 0.5) * dt;
      p.s += (p.grow ?? 3) * dt;
      if (k === "smoke") p.x += Math.sin(p.t * 3 + p.ph) * 6 * dt;
    } else if (k === "snow") {
      p.vx *= 1 - 1.5 * dt;
      p.vy += (18 - p.vy) * 2 * dt;
      p.x += Math.sin(p.t * 4 + p.ph) * 10 * dt;
    } else if (k === "z" || k === "mote") p.x += Math.sin(p.t * 3 + p.ph) * 8 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  P.particles = P.particles.filter((p) => p.t < p.life);
}

// ---------------------------------------------------------------- hints

// the marble from the side window, on its way up the wall to the window's hook
// The maze: the way out is up, and nothing takes the marble there until the box is turned over.
// The hints get plainer the longer it's been rolling without a flip.
function mazeHint() {
  if (Maze.flips > 0) return "Over, and back again. Down is your call.";
  if (Maze.time < 25) return "The way out is up. The marble only knows down.";
  if (Maze.time < 50) return "Down is whatever you make it.";
  return Maze.tilted ? "Turn your phone right over." : "Turn the whole thing over. Click the drawer front, or press F.";
}

function marbleHint() {
  if (P.marble === "side") return "A marble behind the little round window by the key. Touch the glass to catch it.";
  if (P.marble === "hooked") return "Caught. Now pull it out.";
  if (P.marble === "run") return "Tilt it up the wall, side to side, or use the arrow keys on it.";
  return "Watch the wall.";
}

export function hintText() {
  if (P.jam) return "She flew off empty-beaked. Call her back, and keep the window shut until she has hold of something.";
  if (P.solved) return "Happy Holidays!";
  const v = P.view;
  if (v === "window" && P.windowLatched && P.window > 0 && !P.mazeDone) return "Something's hooked it shut.";
  if (!P.drawerUnlocked) {
    if (!P.candleLit) return "Too dark to read the wall. Press the brass button beside the candle.";
    if (shadowFocus() < 1)
      return P.candleH > CANDLE_OK[1] ? "Too tall now. Drag the candle down a little." : "Short candle, tall shadow. Drag it up.";
    if (!P.shutterUp)
      return v === "slot" ? "Push the shutter up, and don't let go early." : "Three shadows, and a little shutter on the box.";
    if (v !== "slot") return "Read the shadows. Match the signs.";
    return "Roll each wheel to match the shadows, then press the check.";
  }
  if (!P.drawerOpen) return "Something low gave way. Pull it.";
  if (!P.mazeDone && P.marble !== "tray") {
    if (P.marble !== "hanging") return "Listen. Something's rolling about inside.";
    if (!P.candleLit) return "Nothing to roll. Something shiny hangs by the candle, and a thread wants a flame.";
    if (P.candleH < BURN_H) return "Nothing to roll. Something shiny hangs by the candle. Raise the candle all the way.";
    return "Swing the bauble's thread into the flame: tilt, drag the bauble sideways, or hold the right arrow on it.";
  }
  if (!P.mazeDone) return mazeHint();
  if (P.marble === "run") return marbleHint();
  if (P.birdState === "inside")
    return v === "door" ? "Turn the dial, and pause on each number." : "Three numbers, and a door with a dial. One is at the top.";
  if (P.birdState === "lid")
    return P.sung ? "Watch the lights as she sings. Ring it back on the bells." : "There's a key on the side of the box. Hold it, then let go.";
  if (P.birdState === "ready" && !P.windowOpen) {
    if (P.windowLatched) return v === "window" ? "Something's hooked it shut, from below the sill." : marbleHint();
    if (v !== "window") return "She's ready to go. Find her a way out.";
    return P.latchOpen ? "Push the panes apart." : "Turn the catch first.";
  }
  if (!P.lidAjar) return "Watch the bow.";
  return v === "lid" ? "It's heavy. Lift, and keep lifting." : "The top has come loose. Lift it, and keep lifting.";
}
