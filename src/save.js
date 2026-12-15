// Best time and the sound setting. Storage can be blocked (private windows, some browsers for files opened from
// disk); the game then just forgets them when the page closes.

const KEY = "puzzlebox";
export const Save = { data: { best: null, muted: false } };

if (globalThis.document) {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && typeof d === "object") {
      Save.data.muted = d.muted === true;
      if (Number.isFinite(d.best) && d.best > 0) Save.data.best = d.best;
    }
  } catch {}
}

Save.write = () => {
  if (!globalThis.document) return;
  try { localStorage.setItem(KEY, JSON.stringify(Save.data)); } catch {}
};
Save.recordSolve = (seconds) => {
  if (Save.data.best === null || seconds < Save.data.best) Save.data.best = seconds;
  Save.write();
};
