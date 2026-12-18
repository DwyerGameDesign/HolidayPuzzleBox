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
import { WallRun } from "../src/wallrun.js";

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
const pull = (n = 40) => { times(n, () => { Z.pullDrawer(0.05); run(DT); }); Z.letGo(); run(0.2); };
function openDrawer() { pull(); run(0.5); }
// lit, all the way up, and the bauble swung over until the flame burns its thread through
function burnThread() {
  if (!P.candleLit) { Z.strikeFlint(); run(0.5); }
  Z.raiseCandle(1);
  run(3, () => Z.tiltBauble(1));
  Z.letGo();
}
// right, left, right: up the wall run to the window's hook
function climbWall(seconds = 10) {
  run(seconds, () => { if (P.marble === "run") Z.tiltRun(WallRun.rail === 1 ? -1 : 1); });
  Z.letGo();
}
// lean the tray this way for a while
const tray = (seconds, k) => { run(seconds, () => Z.leanTray(k)); Z.letGo(); };
function dialTo(n, way = 1) { do Z.turnDial(45 * way); while (Z.dialNumber() !== n); run(0.6); }
function wind(seconds) { run(seconds, () => Z.windKey(DT)); Z.releaseKey(); }
function openWindow() { Z.flipLatch(); times(12, () => { Z.pushWindow(0.1); run(DT); }); Z.letGo(); }
function robinOut() {
  Object.assign(P, { shutterUp: true, shutter: 1, drawerUnlocked: true, birdAwake: true, birdState: "lid",
    birdX: Z.BIRD_HOME.x, birdY: Z.BIRD_HOME.y, door: 1, windowLatched: false });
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
  burnThread();
  run(3);
  assert.equal(P.marble, "inside", "the bauble rolled into the box");
  Z.raiseCandle(-0.35);
  assert.equal(Z.shadowFocus(), 1);
  go("room"); go("slot");
  shutterUp();
  solveCode();
  go("room"); go("drawer");
  openDrawer();
  assert.ok(P.drawerOpen);
  assert.equal(Maze.state, "rolling");
  climbMaze(); run(1);
  assert.ok(P.mazeDone, "marble home by leaning the tray");
  go("room");
  assert.equal(P.marble, "side", "the marble turns up behind the side window");
  Z.touchSideport(); run(0.3);
  assert.equal(P.marble, "hooked");
  Z.touchSideport(); run(3);
  assert.equal(P.marble, "run", "pulled out, it rolls to the foot of the wall run");
  climbWall();
  assert.ok(P.marble === "sill" && !P.windowLatched, "up the wall, it knocks the window's hook off");
  go("door");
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
  Z.pullDrawer(0.2); Z.letGo(); run(0.5);
  assert.ok(P.drawer > 0 && P.drawer < 0.5, "part way out, it stays where it was left");
  pull();
  assert.ok(P.drawerOpen, "then it comes all the way");
  run(1);
  assert.ok(Maze.state === "idle" && P.marble === "hanging", "but with no marble the tray stays empty");
});

test("bauble: tilting swings it, and only a tall lit flame with the thread swung into it burns through", () => {
  run(1.5, () => Z.tiltBauble(1));
  assert.ok(P.swingA > 0.2, "it swings toward the flame");
  run(1.5, () => Z.tiltBauble(-1));
  assert.ok(P.swingA < -0.2, "and away");
  run(2, () => Z.tiltBauble(1));
  assert.ok(P.marble === "hanging" && P.thread === 0, "unlit");
  Z.strikeFlint(); run(0.5);
  run(3, () => Z.tiltBauble(1));
  assert.ok(P.marble === "hanging" && P.thread === 0, "lit but short: the glass swings past");
  Z.letGo();
  Z.raiseCandle(1);
  run(3);
  assert.ok(P.marble === "hanging" && P.thread === 0, "tall but hanging straight");
  run(3, () => Z.tiltBauble(0.4));
  assert.ok(P.marble === "hanging" && P.thread === 0, "a little swing doesn't reach");
  run(1.2, () => Z.tiltBauble(1));
  assert.ok(P.marble === "hanging" && P.thread > 0.2, "swung into the flame, it smoulders");
  Z.letGo(); run(3);
  assert.ok(P.marble === "hanging" && P.thread === 0, "swing it away and it goes cold");
  Z.raiseCandle(-0.1);
  run(4, () => Z.tiltBauble(1));
  assert.ok(P.marble === "hanging" && P.thread === 0, "not quite all the way up");
  Z.raiseCandle(1);
  run(2, () => Z.tiltBauble(1));
  assert.notEqual(P.marble, "hanging", "long enough and it snaps");
  Z.letGo(); run(4);
  assert.ok(P.marble === "inside" && Maze.state === "idle", "it rolls into the box and waits");
  P.drawerUnlocked = true;
  go("drawer");
  openDrawer();
  run(1);
  assert.ok(P.marble === "tray" && Maze.state === "rolling", "the drawer opens: the maze is live");
});

test("bauble: burned after the drawer's out, the marble still arrives", () => {
  Object.assign(P, { drawerUnlocked: true, drawer: 1, drawerOpen: true });
  burnThread();
  run(5);
  assert.ok(P.marble === "tray" && Maze.state === "rolling");
});

test("the slip waits to be read, and the marble alone doesn't open the door", () => {
  go("drawer");
  Z.mazeGoal(); run(2);
  assert.ok(P.slip === 1 && P.view === "drawer" && !P.cine && P.door === 0);
});

test("marble out: caught at the side window, pulled out, tilted up the wall to knock the window's hook off", () => {
  Z.touchSideport(); run(0.5);
  assert.equal(P.marble, "hanging", "nothing at the side window before the maze");
  Z.mazeGoal(); run(2);
  assert.equal(P.marble, "side");
  Z.touchSideport(); run(0.3);
  assert.equal(P.marble, "hooked", "touching the glass catches it on the magnet");
  times(10, () => { Z.dragSideport(0.05); run(DT); });
  assert.equal(P.marble, "out", "dragging it out pulls it");
  run(3);
  assert.ok(P.marble === "run" && !P.cine && WallRun.state === "rolling", "it rolls to the foot of the wall run");
  run(2);
  assert.ok(WallRun.rail === 0 && WallRun.s === 0, "untilted it sits in the cup");
  let top = 0;
  run(8, () => { Z.tiltRun(1); top = Math.max(top, WallRun.rail); });
  assert.ok(top <= 1 && P.marble === "run", "one tilt never gets past the first turn");
  Z.letGo(); run(6);
  assert.ok(WallRun.rail === 1 && WallRun.s === 0, "let go at the turn and the cup there holds it");
  climbWall();
  assert.ok(P.marble === "sill" && !P.windowLatched, "right, left, right takes it to the top");
  run(1);
  assert.ok(P.hookUp > 0.9, "the hook flips up");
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

test("window: hooked shut from the start, it only opens a crack", () => {
  Z.flipLatch();
  times(12, () => Z.pushWindow(0.1));
  assert.ok(!P.windowOpen && P.window > 0.1 && P.window <= 0.2, "a crack, then the hook catches");
  P.view = "window";
  assert.match(Z.hintText(), /hooked/);
  times(12, () => Z.pushWindow(-0.1));
  assert.equal(P.window, 0, "and it shuts again");
});

test("window: it needs the catch undone, and it shuts again", () => {
  P.windowLatched = false;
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
  Object.assign(P, { mazeDone: true, drawerOpen: true });
  run(1.5);
  Z.requestRestore(); run(1);
  assert.ok(P.birdState === "lid" && P.birdAwake && !P.windowOpen && P.window === 0 && !P.latchOpen && !P.jam,
    "called back: on the bow, window shut");
  assert.ok(P.mazeDone && P.drawerOpen && P.shutterUp && !P.windowLatched, "nothing before her is lost");
  heard.length = 0;
  run(3);
  assert.deepEqual(heard, Z.SONG, "and she sings again");
  ring(...Z.SONG); run(5);
  go("window"); openWindow(); run(5.5);
  assert.ok(P.birdState === "gone" && P.lidAjar && !P.jam, "then the usual way out works");
});

test("trap: opened while she's asleep, she leaves the moment she's up", () => {
  P.windowLatched = false;
  openWindow(); run(2);
  assert.ok(P.birdState === "inside" && !P.jam);
  freeRobin(); run(11);
  assert.equal(P.jam, "flown");
  run(1); Z.requestRestore(); run(3);
  assert.ok(P.birdState === "lid" && !P.windowOpen && !P.jam, "called back, the window's shut and she stays");
});

test("shutting the window again before she wakes is safe", () => {
  P.windowLatched = false;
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

// the maze: in at the bottom left, out at the top right, by turning the box over. Gravity is real.
const BOTTOM = 33, UNDER = 27, SHELF = 17, CEILING = 7;   // the marble's height resting on each surface
const on = (h) => Math.abs(Maze.y - h) < 0.5;
// lean the tray toward the tray's own right (k > 0): turned over from the drawer front, the picture is turned
// round, so that's the screen's left
const roll = (seconds, k) => tray(seconds, Maze.byHand ? -k : k);
function climbMaze() {
  Z.turnTray(); run(1); roll(4, -1); roll(3, 1);   // over: left to the gap, up it, right to the stub
  Z.turnTray(); run(1); roll(3, 1);                // back: onto the shelf, under the stub
  Z.turnTray(); run(1);                            // over again: into the hole
}
// gravity with the phone turned this many degrees clockwise (0 = upright, 180 = upside down)
const turned = (deg) => [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];

test("maze: over, through the gap onto the ceiling; back, under the stub; over again, into the hole", () => {
  go("drawer");
  Maze.start();
  assert.ok(on(BOTTOM) && Maze.x < 10, "comes in at the bottom left");
  tray(3, 1);
  assert.ok(on(BOTTOM) && Maze.x > 70, "leaned right it rolls the whole bottom, but nothing takes it up");
  Z.turnTray(); run(0.2);
  assert.ok(Maze.turn > 0.3 && Maze.turn < 3, "the drawer front turns the box round steadily, not all at once");
  run(1);
  assert.ok(Maze.turn === Math.PI && Maze.byHand && on(UNDER), "turned over: up against the shelf's underside");
  tray(4, 1);
  assert.ok(on(CEILING) && Maze.x < 53.2, "leaning screen-right (the tray's left, the picture's turned round): up the gap");
  tray(3, -1);
  assert.ok(on(CEILING) && Maze.x > 40 && Maze.x < 53.2, "leaning screen-left (the tray's right): the stub stops it");
  Z.turnTray(); run(1);
  assert.ok(Maze.turn === 0 && !Maze.byHand && on(SHELF), "back the right way up: onto the shelf");
  tray(3, 1);
  assert.ok(on(SHELF) && Maze.x > 70 && Maze.state === "rolling", "under the stub to the wall, short of the hole");
  Z.turnTray(); run(1);
  assert.ok(P.mazeDone, "over again: up into the hole");
});

test("maze: mistakes just drop it back", () => {
  go("drawer");
  Maze.start();
  [Maze.x, Maze.y] = [60, SHELF];
  tray(4, -1);
  assert.ok(on(BOTTOM), "rolling left on the shelf upright, back through the gap to the bottom");
  assert.ok(!P.jam && Maze.state === "rolling");
  [Maze.x, Maze.y] = [70, BOTTOM];
  Z.turnTray(); run(1);
  roll(4, -1);
  roll(4, 1);
  assert.ok(on(CEILING) && Maze.x < 53.2 && Maze.state === "rolling", "upside down, the stub won't let it past");
});

test("maze: the drawer front only turns the box in the drawer, and stepping away puts it back", () => {
  go("drawer");
  Maze.start();
  Z.turnTray();
  assert.ok(Maze.byHand);
  go("room");
  assert.ok(Maze.turn === 0 && !Maze.byHand, "leaving the drawer turns it back the right way up");
  Z.turnTray();
  assert.ok(!Maze.byHand, "out in the room it does nothing");
});

test("maze: on a phone, down is just down, at any angle", () => {
  go("drawer");
  Maze.start();
  const hold = (seconds, deg) => run(seconds, () => Z.tiltTray(...turned(deg)));
  hold(3, 15);
  assert.ok(on(BOTTOM) && Maze.x > 70, "leaned right: along the bottom");
  hold(2, 90);
  assert.ok(Maze.x > 72 && Maze.y > 28, "on its side: against the right wall");
  hold(3, -15);
  hold(1, 180);
  assert.ok(on(UNDER) && Maze.flips === 1, "turned over: the shelf's underside");
  hold(4, 165);
  assert.ok(on(CEILING) && Maze.x < 53.2, "leaning its way: up the gap, stopped by the stub");
  hold(1, 0); hold(3, 15);
  assert.ok(on(SHELF) && Maze.x > 70, "back up: onto the shelf and under the stub");
  Z.turnTray();
  assert.ok(!Maze.byHand && Maze.turn === 0, "while the phone's tilt is in charge, the drawer front doesn't turn it");
  hold(1.5, 165); run(0.5);
  assert.ok(P.mazeDone, "over again: into the hole");
});

test("maze: spinning it round at any speed never wedges the marble in a wall", () => {
  const spots = [[8, BOTTOM], [72, BOTTOM], [32, UNDER], [32, SHELF], [52, CEILING], [72, SHELF], [8, CEILING]];
  for (const spot of spots)
    for (const speed of [-400, -170, 170, 400])
      for (let delay = 0; delay <= 12; delay += 3) {
        Maze.reset(); Maze.start();
        [Maze.x, Maze.y] = spot;
        for (let f = 1; f <= 120; f++) {
          Maze.setGravity(...turned(f > delay ? ((f - delay) * speed) / 30 : 0));
          Maze.step(DT);
          assert.ok(Maze.state !== "rolling" || !Maze.blocked(Maze.x, Maze.y), `${spot} ${speed} ${delay}`);
        }
      }
});

test("wall run on a phone: a rail only climbs once it's leaned past the rail's own slope", () => {
  WallRun.start();
  for (let i = 0; i < 150; i++) WallRun.step(DT, ...turned(10));
  assert.ok(WallRun.rail === 0 && WallRun.s < 1, "10 degrees: not enough for the first rail");
  for (let i = 0; i < 150; i++) WallRun.step(DT, ...turned(25));
  assert.equal(WallRun.rail, 1, "25 degrees: up it goes");
  WallRun.reset();
});

test("there is always a hint", () => {
  for (const v of ["room", "slot", "drawer", "door", "window", "lid"]) {
    P.view = v;
    assert.ok(Z.hintText().length > 5);
  }
});
