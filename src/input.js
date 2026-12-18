// Turns fingers, mouse, keyboard and phone tilt into pushes on the things in hotspots.js.
// Each spot also has a real (invisible) button laid over it, so Tab, focus rings and screen readers just work.

import * as Z from "./puzzle.js";
import { unlock } from "./sfx.js";
import { spots, trayLive } from "./hotspots.js";
import { Maze } from "./maze.js";
import { stage, camera } from "./scene/view.js";

const MIN_TOUCH = 44;       // css pixels: nothing is harder to hit than this
let canvas, layer, scale = 1;
let grab = null;            // { spot, id, x, y, x0, t, moved, vx, vy }
let holdKey = null;         // a spot held down from the keyboard
let autoHold = 0;           // seconds left of a hold started by a plain click (screen readers)
let keyboard = false;       // was the last input a key?
const arrows = new Set();
const buttons = new Map();

export const setScale = (s) => { scale = s; };

// css pixels on the canvas -> room coordinates, with the camera where it is now
// (with the box turned from the drawer front, the picture is turned round by Maze.turn: so are the touches)
function toRoom(e) {
  const r = canvas.getBoundingClientRect(), [k, cx, cy] = camera(), t = Maze.turn;
  const c = Math.cos(t), s = Math.sin(t), ox = e.clientX - (r.left + r.right) / 2, oy = e.clientY - (r.top + r.bottom) / 2;
  const px = ox * c + oy * s, py = -ox * s + oy * c;   // turned back round, from the picture's middle
  return { x: (px / scale) / k + cx, y: (py / scale) / k + cy, per: scale * k, flip: Math.cos(t) < 0 ? -1 : 1 };
}

/** The spot under a point: the smallest one it's inside, or else the nearest within reach of a fingertip. */
function spotAt(p) {
  let best = null, score = Infinity;
  for (const s of spots(Z.state())) {
    if (!s.tap && !s.drag && !s.hold && !s.lean) continue;
    const dx = Math.max(s.x - p.x, 0, p.x - s.x - s.w), dy = Math.max(s.y - p.y, 0, p.y - s.y - s.h);
    const padX = Math.max(3, (MIN_TOUCH / p.per - s.w) / 2), padY = Math.max(3, (MIN_TOUCH / p.per - s.h) / 2);
    if (dx > padX || dy > padY) continue;
    const d = dx || dy ? 1e6 + Math.hypot(dx, dy) : s.w * s.h;
    if (d < score) { score = d; best = s; }
  }
  return best;
}
const settled = (P) => (P.view === "room" ? P.zoom < 0.25 : P.zoom > 0.75);

// ---------------------------------------------------------------- pointer

function down(e) {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  keyboard = false;
  unlock();
  const P = Z.state();
  if (Z.locked() || !settled(P)) return;
  const p = toRoom(e), spot = spotAt(p);
  if (!spot) return;
  e.preventDefault();
  if (grab) return;
  canvas.setPointerCapture(e.pointerId);
  grab = { spot, view: P.view, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, moved: false, vx: 0, vy: 0 };
  canvas.style.cursor = spot.drag || spot.lean ? "grabbing" : "pointer";
}
function move(e) {
  if (!grab) {
    if (e.pointerType !== "mouse") return;
    const s = Z.locked() ? null : spotAt(toRoom(e));
    canvas.style.cursor = !s ? "default" : s.drag || s.lean ? "grab" : "pointer";
    return;
  }
  if (e.pointerId !== grab.id) return;
  const g = grab, p = toRoom(e), dx = e.clientX - g.x, dy = e.clientY - g.y;
  // a little slack, so a tap with a shaky finger stays a tap
  if (!g.moved && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 5) return;
  g.moved = true;
  const dt = Math.max(1, e.timeStamp - g.t) / 1000, ease = Math.min(1, dt * 25);
  g.vx += (dx / p.per / dt - g.vx) * ease;
  g.vy += (dy / p.per / dt - g.vy) * ease;
  Object.assign(g, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  if (Z.state().view !== g.view) return;
  g.spot.drag?.((dx / p.per) * p.flip, (dy / p.per) * p.flip, p);
  g.spot.lean?.((e.clientX - g.x0) / p.per);
}
function up(e) {
  if (!grab || e.pointerId !== grab.id) return;
  const g = grab;
  grab = null;
  canvas.style.cursor = "default";
  const here = Z.state().view === g.view && e.type === "pointerup";
  if (here && !g.moved) g.spot.tap?.();
  // a finger that stopped before lifting isn't flicking
  else if (here) g.spot.release?.(...(e.timeStamp - g.t > 80 ? [0, 0] : [g.vx, g.vy]));
  Z.letGo();
}

// ---------------------------------------------------------------- keyboard

const ARROW = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
const focused = () => {
  const list = spots(Z.state());
  return list.find((s) => buttons.get(s.id) === document.activeElement) ?? null;
};
const firstSpot = () => spots(Z.state()).find((s) => !s.mouse) ?? null;

function keydown(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  keyboard = true;
  unlock();
  const P = Z.state(), dir = ARROW[e.key];
  if (dir) {
    if (e.target.closest?.(".ui")) return;
    e.preventDefault();
    let s = focused();
    if (!s && P.view !== "room") {
      s = firstSpot();
      buttons.get(s?.id)?.focus();
    }
    if (s?.keys?.[dir]) {
      if (!s.keys.step) arrows.add(dir);
      else if (!e.repeat) s.keys[dir]();
      return;
    }
    if (e.repeat) return;
    if (P.view === "room" && dir === "left") buttons.get("flint")?.focus();        // the candle is worked from here
    else if (P.view === "room" && dir === "up" && P.lidAjar) {        // the loose lid lifts from here
      buttons.get("heave")?.focus();
      arrows.add(dir);
    } else if (P.view === "room") Z.go({ up: "slot", down: "drawer", right: "window" }[dir]);
    else moveFocus(dir === "right" || dir === "down" ? 1 : -1);
    return;
  }
  if (e.key === "Escape" || e.key === "Backspace") {
    e.preventDefault();
    if (P.view === "room") document.activeElement?.blur();
    Z.go("room");
  } else if (e.key === "a" || e.key === "A" || e.key === "b" || e.key === "B") {
    if (!e.repeat) Z.ringBell(e.key.toUpperCase() === "A" ? "hi" : "lo");
  } else if ((e.key === "f" || e.key === "F") && P.view === "drawer" && trayLive()) {
    if (!e.repeat) Z.turnTray();
  }
  else if (e.key === " " || e.key === "Enter") {
    const s = focused();
    if (s?.hold) {
      e.preventDefault();
      holdKey = s;
    }
  }
}
function keyup(e) {
  if (ARROW[e.key]) {
    if (arrows.delete(ARROW[e.key]) && !grab) Z.letGo();
  } else if (holdKey && (e.key === " " || e.key === "Enter")) {
    holdKey = null;
    e.preventDefault();
    Z.letGo();
  }
}
function moveFocus(d) {
  const list = spots(Z.state()).filter((s) => !s.mouse), i = list.findIndex((s) => buttons.get(s.id) === document.activeElement);
  buttons.get(list[Math.max(0, Math.min(list.length - 1, i + d))]?.id)?.focus();
}

/** Everything is let go: the page was left, or lost focus. */
export function drop() {
  grab = holdKey = null;
  autoHold = 0;
  arrows.clear();
  if (Z.state()) Z.letGo();
}

// ---------------------------------------------------------------- tilt

let tiltBase = null, tilting = false, trayTurn = 0;
// Gravity in g, in the frame of the screen turned this many degrees (x right, y down): in the phone's own frame from
// its angles, then turned round into the screen's. Only the part in the screen's plane: lying flat, hardly any.
function gravity(e, turn) {
  const b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180, a = (turn * Math.PI) / 180;
  const dx = Math.cos(b) * Math.sin(g), dy = Math.sin(b);
  return [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)];
}
export const tiltable = () => "DeviceOrientationEvent" in window && matchMedia("(pointer: coarse)").matches && !tilting && window.isSecureContext;
export async function startTilt() {
  try {
    if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== "granted") return false;
  } catch { return false; }
  tilting = true;
  let was = null;
  addEventListener("deviceorientation", (e) => {
    const P = Z.state();
    // the tray in its close-up; out in the room, the marble on the wall run, or else the bauble by a lit candle
    const what = e.gamma === null || grab ? null
      : trayLive() && P.view === "drawer" ? "tray"
      : P.view === "room" && P.marble === "run" ? "run"
      : P.view === "room" && P.candleLit && P.marble === "hanging" ? "bauble" : null;
    const turn = screen.orientation?.angle ?? window.orientation ?? 0;
    if (what !== was) {
      if (was === "bauble") Z.tiltBauble(0);
      if (was === "run") Z.gravityRun(null);
      if (what === "tray") {
        // the maze needs the page to stay put when the phone's turned over: ask it to (some browsers allow it),
        // and work in the screen's frame as it was when the tray went live, in case it turns round anyway
        trayTurn = turn;
        screen.orientation?.lock?.(screen.orientation.type).catch(() => {});
      } else if (was === "tray") screen.orientation?.unlock?.();
      tiltBase = null;
      was = what;
    }
    if (!what) return;
    // gravity is real in the maze and on the wall run: down is just down, at any angle
    if (what === "tray") return Z.tiltTray(...gravity(e, trayTurn));
    if (what === "run") return Z.gravityRun(gravity(e, turn));
    const v = turn === 90 ? e.beta : turn === 270 || turn === -90 ? -e.beta : e.gamma;
    tiltBase ??= v;                       // however it's being held is level
    Z.tiltBauble((v - tiltBase) / 20);
  });
  return true;
}

// ---------------------------------------------------------------- per frame

function press(id) {
  const s = spots(Z.state()).find((q) => q.id === id);
  if (s?.tap) s.tap();
  else if (s?.hold) autoHold = 0.7;
}

/** Line the buttons up with the spots on screen. */
function layButtons(P) {
  const list = Z.locked() || !settled(P) ? null : spots(P).filter((s) => !s.mouse);
  if (!list) return;
  const hadFocus = layer.contains(document.activeElement), ids = new Set(list.map((s) => s.id));
  for (const [id, b] of buttons) if (!ids.has(id)) {
    b.remove();
    buttons.delete(id);
  }
  const [k, cx, cy] = camera(P);
  for (const s of list) {
    let b = buttons.get(s.id);
    if (!b) {
      b = document.createElement("button");
      b.type = "button";
      b.addEventListener("click", () => press(s.id));
      buttons.set(s.id, b);
      layer.append(b);
    }
    if (b.getAttribute("aria-label") !== s.label) b.setAttribute("aria-label", s.label);
    const css = `left:${(((s.x - cx) * k + stage.w / 2) * scale).toFixed(0)}px;top:${(((s.y - cy) * k + stage.h / 2) * scale).toFixed(0)}px;width:${(s.w * k * scale).toFixed(0)}px;height:${(s.h * k * scale).toFixed(0)}px`;
    if (b.dataset.css !== css) b.style.cssText = b.dataset.css = css;
  }
  // zooming with the keyboard lands on the first thing there
  if (keyboard && (hadFocus || document.activeElement === document.body) && !layer.contains(document.activeElement))
    buttons.get(list[0]?.id)?.focus({ preventScroll: true });
}

export function update(dt) {
  const P = Z.state();
  if (grab?.spot.hold) grab.spot.hold(dt);
  if (holdKey) holdKey.hold(dt);
  if (autoHold > 0) {
    Z.windKey(dt);
    if ((autoHold -= dt) <= 0) Z.letGo();
  }
  if (arrows.size) {
    const s = focused();
    for (const d of arrows) s?.keys?.[d]?.(dt);
  }
  layButtons(P);
}

export function init(cv, spotLayer) {
  canvas = cv;
  layer = spotLayer;
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  addEventListener("keydown", keydown);
  addEventListener("keyup", keyup);
  addEventListener("blur", drop);
  document.addEventListener("visibilitychange", () => document.hidden && drop());
}
