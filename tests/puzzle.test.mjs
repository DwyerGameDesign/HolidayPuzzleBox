// Headless test of the puzzle chain. Run from the html folder:  node --test tests/
// Sound is silent here: without an AudioContext the Sfx calls do nothing.

import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as Z from "../src/puzzle.js";
import * as Anim from "../src/anim.js";
import { Fx } from "../src/fx.js";
import { Sfx } from "../src/sfx.js";
import { Save } from "../src/save.js";
import { Maze } from "../src/maze.js";

let P;
const heard = [];
Sfx.songNote = (n) => heard.push(n);

const DT = 1 / 30;
function run(seconds, each) {
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    each?.();
    Fx.update(DT);
    Anim.update(DT);
    Maze.update(DT, P.view === "drawer" && P.zoom > 0.95 && !Z.locked());
    Z.update(DT);
    P = Z.state();
  }
}
const times = (n, fn) => { for (let i = 0; i < n; i++) fn(i); };
const go = (v) => { Z.go(v); run(0.5); };
const ring = (...bs) => bs.forEach((b) => { Z.ringBell(b); run(0.3); });
function shutterUp() { times(10, () => { Z.liftShutter(0.11); run(DT); }); Z.letGo(); }
function setReel(i, sym) {
  while (Z.reelSymbol(i) !== sym) { Z.spinReel(i, 1); Z.flickReel(i, 0); run(0.3); }
}
function solveCode() { Z.CODE.forEach((s, i) => setReel(i, s)); Z.checkCode(); run(4.5); }
function openDrawer() { times(40, () => { Z.pullDrawer(0.05); run(DT); }); Z.letGo(); run(0.5); }
function dialTo(n, way = 1) { do Z.turnDial(45 * way); while (Z.dialNumber() !== n); run(0.6); }
function wind(seconds) { run(seconds, () => Z.windKey(DT)); Z.releaseKey(); }
function openWindow() { Z.flipLatch(); times(12, () => { Z.pushWindow(0.1); run(DT); }); Z.letGo(); }
function robinOut() {
  Object.assign(P, { shutterUp: true, shutter: 1, drawerUnlocked: true, birdAwake: true, birdState: "lid",
    birdX: Z.BIRD_HOME.x, birdY: Z.BIRD_HOME.y, door: 1 });
}
function freeRobin() {
  Z.mazeGoal(); run(2);
  if (P.view !== "room") go("room");
  go("door");
  for (const n of [...P.combo]) dialTo(n);
}

beforeEach(() => {
  Fx.stop = 0; Fx.iris = null; heard.length = 0;
  Z.reset();
  P = Z.state();
});

test("the whole box, start to finish", () => {
  Z.strikeFlint(); run(0.5);
  Z.raiseCandle(0.45);
  assert.equal(Z.shadowFocus(), 1);
  go("room"); go("slot");
  shutterUp();
  solveCode();
  go("room"); go("drawer");
  openDrawer();
  assert.ok(P.drawerOpen);
  assert.equal(Maze.state, "rolling");
  // steer toward the gap on each ledge by leaning the tray
  run(30, () => {
    const tx = Maze.y < 14 ? 60 : Maze.y < 26 ? 12 : 72;
    Z.leanTray(0.08 * (tx - Maze.x) - 0.04 * Maze.vx);
  });
  assert.ok(P.mazeDone, "marble home by leaning the tray");
  go("room"); go("door");
  for (const n of [...P.combo]) dialTo(n);
  run(7);
  assert.equal(P.birdState, "lid");
  assert.equal(P.view, "room");
  wind(1.4); run(2.5);
  ring(...Z.SONG);
  run(5);
  assert.equal(P.birdState, "ready");
  go("window");
  openWindow();
  run(5.5);
  assert.equal(P.birdState, "gone");
  assert.ok(P.lidAjar && P.bow < 0.05 && P.view === "room" && !P.cine);
  go("lid");
  times(80, () => { Z.liftLid(0.05); run(DT); });
  run(4);
  assert.ok(P.solved && P.showCard && !P.jam);
  assert.ok(Save.data.best > 0);
  Z.requestReset(); run(1.5);
  assert.ok(!P.solved);
});

test("candle: only the sweet spot focuses the shadows, lit or not it keeps its height", () => {
  Z.raiseCandle(0.4);
  assert.equal(Z.shadowFocus(), 0, "no shadows unlit");
  Z.raiseCandle(-0.4);
  Z.touchCandle(); run(0.5);
  assert.ok(!P.candleLit, "only the flint lights it");
  assert.ok(Math.abs(P.candleH - 0.2) < 1e-9);
  Z.strikeFlint(); run(0.5);
  assert.ok(P.candleLit && Z.shadowFocus() < 1);
  const low = Z.wick()[1];
  Z.raiseCandle(0.45);
  assert.equal(Z.shadowFocus(), 1);
  assert.ok(Z.wick()[1] < low, "the flame rides up");
  Z.raiseCandle(0.3);
  assert.ok(Z.shadowFocus() < 1, "too tall blurs them");
  Z.raiseCandle(-0.3);
  const h = P.candleH;
  Z.strikeFlint(); run(0.5);
  assert.ok(!P.candleLit);
  Z.strikeFlint(); run(0.5);
  assert.ok(P.candleLit && P.focused && P.candleH === h);
});

test("shutter: let go early and it falls shut, at the top it stays", () => {
  times(8, () => { Z.liftShutter(0.1); run(DT); });
  assert.ok(P.shutter > 0.7 && !P.shutterUp);
  Z.letGo(); run(1);
  assert.equal(P.shutter, 0);
  Z.checkCode(); run(0.5);
  assert.ok(!P.drawerUnlocked, "the check does nothing with the shutter down");
  shutterUp(); run(1);
  assert.ok(P.shutterUp && P.shutter === 1);
});

test("reels: drag, flick, settle, and only the check button tries the code", () => {
  Z.spinReel(0, 1);
  assert.equal(P.reel[0], 1, "no turning them behind the shutter");
  shutterUp();
  Z.spinReel(1, 0.3); Z.flickReel(1, 0); run(0.6);
  assert.equal(P.reel[1], 3, "a partly turned reel settles back");
  assert.deepEqual([P.reel[0], P.reel[2]], [1, 1], "the others didn't move");
  Z.spinReel(1, 0.1); Z.flickReel(1, 8); run(3);
  assert.ok(P.reel[1] > 4 && Number.isInteger(P.reel[1]), "a flick runs on and lands on a symbol");
  Z.spinReel(1, -9); Z.flickReel(1, 0); run(0.5);
  assert.ok(Z.SYMBOLS.includes(Z.reelSymbol(1)), "and they turn backward past the start");
  P.reel = [1, 1, 1];
  Z.checkCode(); run(0.5);
  assert.ok(!P.drawerUnlocked && !P.cine, "wrong code");
  Z.CODE.forEach((s, i) => setReel(i, s));
  assert.ok(!P.drawerUnlocked, "setting them alone doesn't unlock");
  Z.go("slot"); run(0.5);
  Z.checkCode();
  assert.ok(P.drawerUnlocked && P.cine && P.latch === 0);
  Z.go("room");
  assert.equal(P.view, "slot", "input waits during a reveal");
  run(1.2);
  assert.equal(P.view, "room");
  run(3.5);
  assert.ok(P.view === "slot" && P.latch === 1 && !P.cine);
});

test("drawer: locked it only gives and springs back", () => {
  go("drawer");
  times(40, () => { Z.pullDrawer(0.05); run(DT); });
  assert.ok(P.drawer === 0 && !P.drawerOpen && P.give > 0.5);
  Z.letGo(); run(0.6);
  assert.ok(P.give < 0.01);
  P.drawerUnlocked = true;
  Z.pullDrawer(0.3); Z.letGo(); run(0.5);
  assert.ok(P.drawer > 0 && P.drawer < 1, "half out, it stays where it was left");
  openDrawer();
  assert.ok(P.drawerOpen && Maze.state === "rolling");
});

test("the slip waits to be read, and the marble alone doesn't open the door", () => {
  go("drawer");
  Z.mazeGoal(); run(2);
  assert.ok(P.slip === 1 && P.view === "drawer" && !P.cine && P.door === 0);
});

test("dial: pausing enters, passing over doesn't, either direction, progress is kept", () => {
  go("door");
  dialTo(5);
  assert.equal(P.dialIn, 0, "nothing to enter before the marble");
  Z.mazeGoal(); run(2);
  P.combo = [4, 7, 2];
  dialTo(6);
  assert.equal(P.dialIn, 0, "wrong number doesn't count");
  times(7, () => Z.turnDial(45)); Z.turnDial(-45); run(0.6);
  assert.ok(Z.dialNumber() === 4 && P.dialIn === 1, "too far and nudged back counts");
  go("room"); go("door");
  assert.equal(P.dialIn, 1, "numbers already in are kept");
  times(5, () => { Z.turnDial(-45); run(0.1); });
  assert.equal(P.dialIn, 1);
  run(0.6);
  assert.equal(P.dialIn, 2);
  dialTo(2, -1);
  assert.ok(P.dialIn === 3 && P.cine);
  run(1.5);
  assert.ok(P.door > 0.9 && !P.birdAwake && P.view === "door", "she's asleep behind it");
  run(1.2);
  assert.ok(P.birdAwake);
  run(3);
  assert.ok(P.birdState === "lid" && P.view === "room" && !P.cine);
});

test("the dial only turns in its close-up", () => {
  Z.turnDial(90);
  assert.equal(P.dial, 0);
});

test("every combination is valid, and they vary", () => {
  const seen = new Set();
  times(300, () => {
    Z.reset();
    let last = 1 + Math.floor(Math.random() * 8);
    Z.state().dial = (last - 1) * 45;
    Z.mazeGoal();
    for (const n of Z.state().combo) {
      assert.ok(n >= 1 && n <= 8 && n !== last);
      last = n;
    }
    seen.add(Z.state().combo.join(""));
  });
  assert.ok(seen.size > 20);
  P = Z.state();
});

test("every playthrough has a new song: four notes, both bells, never the same twice running", () => {
  const seen = new Set();
  let last = null;
  times(30, () => {
    Z.reset();
    const tune = Z.SONG.join(" ");
    assert.equal(Z.SONG.length, 4);
    assert.ok(Z.SONG.includes("hi") && Z.SONG.includes("lo"));
    assert.notEqual(tune, last);
    seen.add((last = tune));
  });
  assert.ok(seen.size >= 5);
  P = Z.state();
});

test("she sings as she lands, then again whenever she's left alone in the room", () => {
  const SONG_TIME = 2.2;                       // first note after 0.15s, then 0.46s apart, and a little spare
  const settle = () => { do run(DT); while (P.song); heard.length = 0; };   // let a song finish, start counting afresh
  freeRobin();
  run(7);
  assert.equal(P.birdState, "lid");
  assert.deepEqual(heard, Z.SONG, "once, by herself, as she lands");
  settle();
  run(5.5);
  assert.equal(heard.length, 0, "she waits a while first");
  run(0.5 + SONG_TIME);
  assert.deepEqual(heard, Z.SONG, "left alone, she sings again");
  settle();
  ring(Z.SONG[0]); run(5);
  assert.ok(heard.length === 0 && P.input.length === 1, "never over a half-rung answer");
  run(1.5 + SONG_TIME);
  assert.deepEqual(heard, Z.SONG, "an abandoned answer: she starts over");
  settle();
  go("window"); run(10);
  assert.equal(heard.length, 0, "not while you're in a close-up");
  go("room"); run(6 + SONG_TIME);
  assert.deepEqual(heard.slice(0, 4), Z.SONG, "back in the room, she sings again");
});

test("key: any wind at all plays the whole song", () => {
  wind(1.4); run(3);
  assert.deepEqual(heard, [], "it just runs down while she's shut in");
  assert.equal(P.wind, 0);
  ring("hi", "lo", "hi", "hi"); run(2);
  assert.equal(P.birdState, "inside");
  robinOut();
  const from = P.keyAngle;
  wind(DT); run(3);
  assert.deepEqual(heard, Z.SONG, "a nudge is enough");
  assert.ok(P.sung && P.wind === 0 && !P.song);
  assert.ok(Math.abs(P.keyAngle - from) < 1e-9, "the key runs back to where it was, never past or forward");
  heard.length = 0;
  wind(0.34); run(3);
  assert.deepEqual(heard, Z.SONG);
  heard.length = 0;
  wind(1.4); run(3);
  assert.deepEqual(heard, Z.SONG);
  assert.ok(P.sung && P.wind === 0 && !P.song);
});

test("key: half a turn winds it fully and plays the whole song", () => {
  robinOut();
  const from = P.keyAngle;
  Z.windKey(DT); run(0.7, () => Z.windKey(DT));
  assert.equal(P.wind, 1);
  assert.ok(Math.abs(P.keyAngle - from - Math.PI) < 1e-9, "a full wind is half a turn of the key");
  Z.releaseKey(); run(3);
  assert.deepEqual(heard, Z.SONG);
});

test("key: grabbing it again stops the song", () => {
  robinOut();
  wind(1.4); run(0.3);
  Z.windKey(DT); run(1, () => Z.windKey(DT));
  assert.equal(heard.length, 1);
  Z.releaseKey(); run(3);
  assert.deepEqual(heard.slice(1), Z.SONG);
});

test("bells: a wrong one is refused, the right ones send her to the ribbon", () => {
  robinOut();
  ring(Z.SONG[0] === "hi" ? "lo" : "hi"); run(2);
  assert.ok(P.birdState === "lid" && heard.length === 0);
  ring(...Z.SONG); run(0.6);
  assert.equal(P.view, "bow");
  run(4);
  assert.ok(P.birdState === "ready" && P.ribbon?.tied && P.view === "room" && !P.cine);
  run(3);
  assert.ok(P.birdState === "ready" && !P.lidAjar && !P.jam, "she waits at a shut window");
});

test("window: it needs the catch undone, and it shuts again", () => {
  times(12, () => Z.pushWindow(0.1));
  assert.equal(P.window, 0, "latched");
  Z.flipLatch();
  times(5, () => Z.pushWindow(0.1));
  assert.ok(P.window > 0.4 && !P.windowOpen);
  Z.flipLatch();
  assert.ok(P.latchOpen, "the catch can't turn with the panes apart");
  times(12, () => Z.pushWindow(0.1));
  assert.ok(P.windowOpen);
  times(12, () => Z.pushWindow(-0.1));
  assert.ok(!P.windowOpen && P.window === 0);
});

test("trap: an open window loses a robin with nothing in her beak", () => {
  robinOut();
  openWindow(); run(3.2);
  assert.ok(P.birdState === "gone" && !P.lidAjar);
  assert.equal(P.jam, "flown");
  Z.go("slot");
  assert.equal(P.view, "room");
});

test("trap: opened while she's asleep, she leaves the moment she's up", () => {
  openWindow(); run(2);
  assert.ok(P.birdState === "inside" && !P.jam);
  freeRobin(); run(11);
  assert.equal(P.jam, "flown");
});

test("shutting the window again before she wakes is safe", () => {
  openWindow(); run(1);
  times(12, () => Z.pushWindow(-0.1));
  freeRobin(); run(9);
  assert.ok(P.birdState === "lid" && P.birdAwake && !P.jam);
});

test("lid: tied down until the bow goes, then heavy enough to sink back", () => {
  Z.liftLid(0.5);
  assert.ok(P.lidLift === 0 && !P.solved);
  P.lidAjar = true; P.lid = 0.12; P.birdState = "gone";
  times(10, () => { Z.liftLid(0.06); run(DT); });
  const h = P.lidLift;
  assert.ok(h > 0.3 && h < 1);
  Z.letGo(); run(0.3);
  assert.ok(P.lidLift < h);
  run(2);
  assert.equal(P.lidLift, 0);
  assert.ok(!P.solved);
});

test("maze: no way to lose the marble", () => {
  for (const row of [8, 20, 32]) for (const tilt of [-0.6, 0.6]) {
    Z.reset(); P = Z.state();
    Maze.start();
    Maze.x = 44; Maze.y = row;
    times(150, () => { Maze.step(DT, tilt); Anim.update(DT); });
    assert.ok(Maze.state === "rolling" || Maze.state === "goal" || Maze.state === "falling");
    assert.ok(Maze.x > 0 && Maze.x < 80 && Maze.y > 0 && Maze.y < 40);
  }
});

test("there is always a hint", () => {
  for (const v of ["room", "slot", "drawer", "door", "window", "lid"]) {
    P.view = v;
    assert.ok(Z.hintText().length > 5);
  }
});
