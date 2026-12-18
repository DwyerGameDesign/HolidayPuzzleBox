// The page: fits the picture to the window, runs the loop and looks after the few buttons around it.

import * as Z from "./puzzle.js";
import * as Anim from "./anim.js";
import * as Input from "./input.js";
import { Fx } from "./fx.js";
import { Maze } from "./maze.js";
import { Save } from "./save.js";
import { setMuted, unlock } from "./sfx.js";
import { stage, resize, render, playEffect, updateEffects, clearEffects } from "./scene/view.js";

const $ = (id) => document.getElementById(id);
const canvas = $("game"), box = $("stage"), ctx = canvas.getContext("2d", { alpha: false });
const back = $("back"), hint = $("hint"), sound = $("sound"), restart = $("restart"), again = $("again"), tilt = $("tilt"), note = $("note");

// ---------------------------------------------------------------- size

// An art pixel is always a whole number of screen pixels, so they all come out the same size; the room just shows
// a little more wall and table to fill what's left over.
let image = null;
function fit() {
  const vw = innerWidth, vh = innerHeight, dpr = devicePixelRatio || 1, tall = vw / vh < 1.2;
  const want = tall ? vw / 345 : Math.min(vw / 400, vh / 240);
  const s = Math.max(1, Math.floor(want * dpr + 0.15)) / dpr;
  const w = Math.min(640, Math.ceil(vw / s)), h = Math.min(tall ? 440 : 360, Math.ceil(vh / s));
  resize(w, h);
  canvas.width = w;
  canvas.height = h;
  image = new ImageData(stage.img, w, h);
  box.style.width = canvas.style.width = w * s + "px";
  box.style.height = canvas.style.height = h * s + "px";
  Input.setScale(s);
}
addEventListener("resize", fit);

// ---------------------------------------------------------------- buttons

let noteT = 0;
function say(text, seconds = 6) {
  note.textContent = text;
  note.classList.add("up");
  noteT = seconds;
}
function hush() {
  noteT = 0;
  note.classList.remove("up");
}
const label = () => {
  sound.setAttribute("aria-pressed", String(!Save.data.muted));
  sound.textContent = Save.data.muted ? "Sound off" : "Sound on";
};
sound.onclick = () => {
  unlock();
  setMuted(!Save.data.muted);
  label();
};
hint.onclick = () => say(Z.hintText());
back.onclick = () => Z.go("room");
restart.onclick = () => {
  hush();
  Z.requestReset();
};
// flown off empty-beaked: call her back to the bow. Anything else starts the box over.
again.onclick = () => {
  hush();
  if (Z.state().jam === "flown") Z.requestRestore();
  else Z.requestReset();
};
tilt.onclick = async () => {
  if (!(await Input.startTilt())) say("No tilt here. Drag the tray to lean it.");
  else say("Tilt your phone left and right.");
};
// a button that isn't needed is gone for the keyboard too
const show = (el, on) => { if (el.hidden === on) el.hidden = !on; };
function page(P, dt) {
  // turned from the drawer front: the whole picture turns round with the box, as the Playdate would in your hands
  const turn = Maze.turn ? `rotate(${Maze.turn.toFixed(3)}rad)` : "";
  if (box.style.transform !== turn) box.style.transform = turn;
  show(back, P.view !== "room" && !P.cine);
  show(again, (P.jam && P.jamT > 1) || P.showCard);
  show(restart, !P.solved && !P.jam && P.started !== null);
  show(hint, !P.solved && !P.jam);
  show(tilt, ((P.view === "drawer" && Maze.state === "rolling") || (P.view === "room" && P.candleLit && P.candleH > 0.9 && P.marble === "hanging") || (P.view === "room" && P.marble === "run")) && Input.tiltable());
  again.textContent = P.solved ? "Wrap it up again" : P.jam === "flown" ? "Call her back" : "Try again";
  if (P.jam && P.jamT > 1 && P.jamT - dt <= 1) say(Z.hintText(), 1e9);
  if (noteT > 0 && (noteT -= dt) <= 0) hush();
}

// ---------------------------------------------------------------- loop

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const setCalm = () => { Fx.calm = calm.matches; };
calm.addEventListener("change", setCalm);

let last = 0, cost = 5, slow = false, skip = false;
function frame(now) {
  requestAnimationFrame(frame);
  // a slow device draws every other frame and stays smooth enough; the rules still run every time
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!(dt > 0)) return;
  Input.update(dt);
  if (!Fx.update(dt)) {
    Anim.update(dt);
    const P = Z.state();
    Maze.update(dt, P.view === "drawer" && P.zoom > 0.95 && !Z.locked());
    Z.update(dt);
    updateEffects(dt);
  }
  page(Z.state(), dt);
  if (cost > 12) slow = true;
  else if (cost < 8) slow = false;      // well clear of the line, so it doesn't flicker between the two
  skip = slow && !skip;
  if (skip) return;
  const t0 = performance.now();
  render(now / 1000);
  ctx.putImageData(image, 0, 0);
  cost += (performance.now() - t0 - cost) * 0.05;
}

Z.hooks.effect = playEffect;
Z.hooks.reset = clearEffects;
Z.reset();
setCalm();
label();
fit();
Input.init(canvas, $("spots"));
say("A present, and it's locked. Touch things and see what they do.", 7);
requestAnimationFrame((t) => {
  last = t;
  requestAnimationFrame(frame);
});

if (DEBUG) globalThis.PB = { Z, Maze, Fx, Save, stage, cost: () => cost };
