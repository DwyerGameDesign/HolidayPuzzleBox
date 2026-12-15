// Bundles src/ into the one self-contained index.html.   node build.mjs [--debug <file>]
// esbuild comes from the pixelfx checkout beside your other web games; point ESBUILD somewhere else if it moves.

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { homedir } from "node:os";

const here = fileURLToPath(new URL(".", import.meta.url));
const where = process.env.ESBUILD || join(homedir(), "Documents", "HTML_Sites", "pixelfx", "node_modules", "esbuild");
let esbuild;
try {
  esbuild = createRequire(import.meta.url)(where);
} catch {
  console.error(`esbuild wasn't found at ${where}\nSet ESBUILD to the folder of an installed copy.`);
  process.exit(1);
}

const d = process.argv.indexOf("--debug"), debug = d > 0;
const out = debug ? process.argv[d + 1] : join(here, "index.html");
const { outputFiles } = await esbuild.build({
  entryPoints: [join(here, "src", "main.js")],
  bundle: true, minify: !debug, write: false, format: "iife", target: "es2022", charset: "utf8",
  define: { DEBUG: String(debug) },
});
// a "</script" inside the code would end the tag early
const js = outputFiles[0].text.replaceAll("</script", "<\\/script");
const credit = `\n/* Pixel art drawing and effects: PixelFX (github.com/patch-gg/pixelfx), MIT License.\n${readFileSync(join(here, "pixelfx", "LICENSE"), "utf8")}\n${readFileSync(join(here, "pixelfx", "NOTICE.md"), "utf8")} */\n`;
const html = readFileSync(join(here, "src", "page.html"), "utf8")
  .replace("/*STYLE*/", () => readFileSync(join(here, "src", "style.css"), "utf8"))
  .replace("/*SCRIPT*/", () => credit + js);
writeFileSync(out, html);
console.log(`${out}  ${(html.length / 1024).toFixed(0)} KB`);
