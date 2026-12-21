// What can be touched in each view, and what touching it does. Places are in room coordinates.
//
// A spot can have:
//   tap()             a quick press                     drag(dx, dy, at)   moved by this much, in room units
//   hold(dt)          every frame while it's held       release(vx, vy)    let go, at this speed
//   lean(dx)          dragged this far from the start   keys               what the arrow keys do: each is called
// with dt while the key is down, or just once a press if `step` is set
// `mouse: true` leaves it out of the keyboard's and screen readers' list, where another spot already does the job.

import * as Z from "./puzzle.js";
import { Maze } from "./maze.js";
import { SHUTTER, CHECK, DOOR, DIAL, DRAWER, KEY, FLINT, KNOB, BELLS, BOX, lidLift, drawerTop } from "./scene/box.js";
import { WINDOW } from "./scene/room.js";

const { max, min, atan2, PI, cos } = Math;

const knobs = () => [["lo", "Ring the big blue bell"], ["hi", "Ring the small gold bell"]].map(([which, label]) => ({
  id: "knob-" + which, label, x: KNOB[which].x - 8, y: KNOB[which].y - 8, w: 16, h: 16, tap: () => Z.ringBell(which),
}));

const flint = (P) => ({
  id: "flint", label: P.candleLit ? "Flint button on the side of the box. Press to put the candle out" : "Flint button on the side of the box. Press to light the candle",
  ...FLINT, tap: Z.strikeFlint,
});
const candleKeys = {
  up: (dt) => Z.raiseCandle(dt * 0.45), down: (dt) => Z.raiseCandle(-dt * 0.45),
  left: () => Z.tiltBauble(-1), right: () => Z.tiltBauble(1),       // swing the bauble while held
};

// the bauble and the end of its thread, wherever they've swung to. Dragged, it keeps up with the finger.
const bauble = () => {
  const [x, y] = Z.baublePos(), r = Z.BAUBLE_R + 3;
  return {
    id: "bauble", label: "Silver bauble on a thread. Left and right arrows swing it", x: x - r, y: y - r - 14, w: r * 2, h: r * 2 + 14,
    lean: (dx) => Z.tiltBauble(dx / Z.BAUBLE_REACH),
    keys: { left: candleKeys.left, right: candleKeys.right },
  };
};

// the loose lid, heaved up from the room or from its close-up
const heave = (P) => ({
  id: "heave", label: "The loose lid. Hold the up arrow to lift it", x: BOX.x - 4, y: BOX.y - 22 - lidLift(P), w: BOX.w + 8, h: 34,
  drag: (dx, dy) => Z.liftLid(-dy / 19),
  keys: { up: (dt) => Z.liftLid(dt * 1.1) },
});

const VIEWS = {
  room(P) {
    const ly = BOX.y - 12 - lidLift(P), wickY = Z.wick()[1];
    const go = (id, label, view, x, y, w, h) => ({ id, label, x, y, w, h, tap: () => Z.go(view) });
    return [
      go("slot", "Look at the little shutter", "slot", SHUTTER.x - 4, SHUTTER.y - 4, 64, SHUTTER.h + 8),
      { ...flint(P), keys: candleKeys },
      {
        id: "candle", label: `Candle, ${P.candleLit ? "lit" : "not lit"}. Up and down arrows change its height, left and right swing the bauble beside it`,
        x: 66, y: wickY - 22, w: 28, h: 200 - wickY,
        tap: Z.touchCandle,
        drag: (dx, dy) => Z.raiseCandle(-dy / 46),
        lean: (dx) => Z.tiltBauble(dx / 16),
        keys: candleKeys,
      },
      P.marble === "hanging" && bauble(),
      P.birdState === "inside" && go("door", "Look at the door with the dial", "door", DOOR.x - 3, DOOR.y - 3, DOOR.w + 6, DOOR.h + 12),
      go("drawer", "Look at the drawer", "drawer", DRAWER.x, DRAWER.y, DRAWER.w, drawerTop(P) + DRAWER.h - DRAWER.y),
      go("window", "Look at the window", "window", WINDOW.x - 5, WINDOW.y - 5, WINDOW.w + 10, WINDOW.h + 16),
      P.lidAjar && { ...heave(P), tap: () => Z.go("lid") },
      { id: "key", label: "Wind-up key. Hold to wind, then let go", x: KEY.x - 7, y: KEY.y - 12, w: 18, h: 24, hold: Z.windKey },
      (P.marble === "side" || P.marble === "hooked") && {
        id: "sideport", label: P.marble === "side" ? "A marble behind a little round window. Touch to catch it" : "The marble, caught. Touch or drag right to pull it out",
        x: Z.SIDEPORT.x - 9, y: Z.SIDEPORT.y - 9, w: 18, h: 18,
        tap: Z.touchSideport, drag: (dx) => Z.dragSideport(dx / 20),
      },
      P.marble === "run" && {
        id: "wallrun", label: "The marble on the wall run. Left and right arrows tilt it up", x: 290, y: 92, w: 106, h: 84,
        lean: (dx) => Z.tiltRun(dx / 14),
        keys: { left: () => Z.tiltRun(-1), right: () => Z.tiltRun(1) },
      },
      ...knobs(),
      ...(P.lidAjar ? [] : ["lo", "hi"].map((which) => {
        const b = BELLS[which];
        return { id: "bell-" + which, mouse: true, x: 121 + b.dx - b.r - 1, y: ly + b.dy - b.r - 4, w: b.r * 2 + 2, h: b.r * 2 + 4, tap: () => Z.ringBell(which) };
      })),
      !P.lidAjar && { id: "bow", mouse: true, x: 181, y: ly - 11, w: 38, h: 22, tap: () => Z.liftLid(0.01) },
    ];
  },

  slot(P) {
    const check = { id: "check", label: "Check button", x: CHECK.x - 6, y: CHECK.y - 6, w: 12, h: 12, tap: Z.checkCode };
    if (!P.shutterUp) return [{
      id: "shutter", label: "Roller shutter. Hold the up arrow to push it open", ...SHUTTER,
      drag: (dx, dy) => Z.liftShutter(-dy / 21),
      keys: { up: (dt) => Z.liftShutter(dt * 1.1) },
    }, check];
    if (P.drawerUnlocked) return [check];
    const nudge = (i, d) => { Z.spinReel(i, d); Z.flickReel(i, 0); };
    return [0, 1, 2].map((i) => ({
      id: "reel-" + i, label: `${["Left", "Middle", "Right"][i]} wheel: ${NAMES[Z.reelSymbol(i)]}`,
      x: SHUTTER.x + i * 14, y: SHUTTER.y, w: 14, h: SHUTTER.h,
      tap: () => nudge(i, 1),
      drag: (dx, dy) => Z.spinReel(i, -dy / SHUTTER.h),
      release: (vx, vy) => Z.flickReel(i, -vy / SHUTTER.h),
      keys: { step: true, up: () => nudge(i, 1), down: () => nudge(i, -1) },
    })).concat(check);
  },

  drawer(P) {
    if (!P.drawerOpen) return [{
      id: "front", label: "Drawer. Hold the down arrow to pull it", x: DRAWER.x, y: drawerTop(P), w: DRAWER.w, h: DRAWER.h,
      drag: (dx, dy) => Z.pullDrawer(dy / 34),
      keys: { down: (dt) => Z.pullDrawer(dt * 0.9) },
    }];
    if (P.mazeDone) return [{ id: "slip", label: `A slip of paper with three numbers: ${P.combo.join(", ")}`, x: 160, y: 170, w: 80, h: 40 }];
    if (P.marble !== "tray") return [{ id: "tray", label: "An empty marble tray", x: 160, y: 165, w: 80, h: 75 }];
    return [{
      id: "tray", label: "Marble tray. Left and right arrows lean it",
      x: 160, y: 165, w: 80, h: 75,
      lean: (dx) => Z.leanTray(dx / 14),
      keys: { left: () => Z.leanTray(-0.8), right: () => Z.leanTray(0.8) },
    }];
  },

  door(P) {
    if (P.birdState !== "inside") return [];
    return [{
      id: "dial", label: `Dial, pointing at ${Z.dialNumber()}. Left and right arrows turn it. ${P.dialIn} of 3 lamps lit`,
      x: DIAL.x - DIAL.r - 2, y: DIAL.y - DIAL.r - 2, w: DIAL.r * 2 + 4, h: DIAL.r * 2 + 4,
      drag(dx, dy, at) {
        const a = atan2(at.y - DIAL.y, at.x - DIAL.x), b = atan2(at.y - dy - DIAL.y, at.x - dx - DIAL.x);
        let d = a - b;
        if (d > PI) d -= 2 * PI;
        if (d < -PI) d += 2 * PI;
        Z.turnDial((d * 180) / PI);
      },
      keys: { step: true, right: () => Z.turnDial(45), left: () => Z.turnDial(-45) },
    }];
  },

  window(P) {
    const w = WINDOW, mid = w.x + w.w / 2, pw = max(9, (w.w / 2) * cos(min(1, P.window) * 1.4));
    const pane = (side, name) => ({
      id: "pane-" + name, label: `${name} pane. Arrow keys push it open or pull it shut`,
      x: side < 0 ? w.x - 2 : w.x + w.w + 2 - pw, y: w.y - 4, w: pw, h: w.h + 8,
      tap: () => Z.pushWindow(P.latchOpen ? 0.12 : 0.2),
      drag: (dx) => Z.pushWindow((side * dx) / 28),
      keys: {
        left: (dt) => Z.pushWindow(-side * dt * 1.1),
        right: (dt) => Z.pushWindow(side * dt * 1.1),
      },
    });
    return [
      P.window < 0.02 && { id: "latch", label: P.latchOpen ? "Window catch, undone" : "Window catch, fastened", x: mid - 8, y: w.y + 7, w: 18, h: 18, tap: Z.flipLatch },
      pane(-1, "Left"), pane(1, "Right"),
    ];
  },

  lid: (P) => [heave(P)],
  bow: () => [],
};
const NAMES = { star: "star", flake: "snowflake", tree: "tree", bell: "bell", cane: "candy cane" };

export const spots = (P) => VIEWS[P.view](P).filter(Boolean);
export const trayLive = () => Maze.state === "rolling";
