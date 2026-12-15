// Every color in the scene. Ramps run dark to bright.

import { ramp, hex } from "../../pixelfx/core/index.js";

// the night wall warms step by step as candlelight reaches it
export const WALL = ramp(["#0d1130", "#141a42", "#1c2352", "#28295c", "#3d3063", "#5a3a62", "#7c485a", "#a15f52", "#c67f50", "#e5a75e", "#f6cd84"]);
export const WOOD = ramp(["#160d18", "#251522", "#38202a", "#4f2d30", "#6b3f37", "#8b5640", "#ad734c", "#cf975f"]);
export const PAPER = ramp(["#3c0a1e", "#5c1024", "#7f182a", "#a52231", "#c73240", "#e2525a"]);
export const PRINT = ramp(["#8a5a52", "#c9967a", "#f2d6ac", "#fff1d2"]);
export const GOLD = ramp(["#4a2410", "#7c4314", "#b87420", "#e7a833", "#ffd766", "#fff3bd"]);
export const BRASS = ramp(["#2b1a14", "#5a3a1e", "#8d6228", "#c0913e", "#e8c36c", "#fff0b4"]);
export const GREEN = ramp(["#0c2420", "#123a30", "#1c5740", "#2c7a50", "#55a566", "#9ad184"]);
export const CREAM = ramp(["#6e5348", "#a98a72", "#d6bd9a", "#f0dfc0", "#fdf5e0"]);
export const SNOW = ramp(["#5a74a8", "#93aed6", "#cfe0f4", "#ffffff"]);
export const NIGHT = ramp(["#0a1034", "#101b4c", "#1a2c68", "#2c4684", "#4c6aa4"]);
export const FLAME = ramp(["#e2541c", "#ff9a2e", "#ffd25a", "#fff6c8"]);

// the two bells, and the fairy lights above them: the small one gold, the big one blue
export const BELL = {
  hi: ramp(["#5c2f10", "#a8661a", "#f0b434", "#ffe588", "#fffbe0"]),
  lo: ramp(["#16305c", "#25589a", "#4a96dc", "#9ad2fa", "#f0fbff"]),
};
export const BULBS = ramp(["#ff5a4e", "#ffc23d", "#57d872", "#4fb4ff", "#e676e8"]);

export const INK = hex("#1a0f1c");
export const WHITE = hex("#ffffff");
export const SHADE = hex("#0a0716");
export const RED = ramp(["#6e1026", "#b41f30", "#e8404a", "#ff8a80"]);
export const ROBIN = {
  ink: hex("#231518"),
  back: ramp(["#4c3226", "#6f4b36", "#93694a"]),
  breast: ramp(["#b8381c", "#ee6230", "#ff9558"]),
  belly: ramp(["#c9b8a6", "#f2e8d8"]),
  beak: hex("#e8a13c"),
};
