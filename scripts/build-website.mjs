#!/usr/bin/env node
/**
 * Production build of the public website (apps/website).
 *
 * The page sources are React JSX files (js/*.jsx, tweaks-panel.jsx). Instead of compiling them in every
 * visitor's browser with Babel, this compiles them once, in the order index.html lists them, into one
 * minified file js/site.<hash>.js, and points index.html at it. As separate in-browser scripts the files
 * shared one top-level scope (components and React hooks declared in one file are used in the next), so
 * they are compiled into one shared scope; a name declared twice now fails the build instead of the page.
 *
 *   node scripts/build-website.mjs           build and update index.html
 *   node scripts/build-website.mjs --check   fail if index.html does not point at a build of the current sources
 *   node scripts/build-website.mjs --watch   rebuild on every source change (local editing)
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, unlinkSync, watch } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../apps/website");
const html = path.join(root, "index.html");
const SOURCES = ["tweaks-panel.jsx", "js/dynamic.jsx", "js/sections-a.jsx", "js/sections-b.jsx", "js/sections-c.jsx", "js/sections-d.jsx", "js/booking.jsx", "js/brief.jsx", "js/app.jsx"];
const MARK = /<!-- site-bundle -->[\s\S]*?<!-- \/site-bundle -->/;

async function compile() {
  const parts = SOURCES.map((rel) => `/* ${rel} */\n${readFileSync(path.join(root, rel), "utf8")}`);
  const jsx = await transform(`(function () {\n${parts.join("\n")}\n})();`, { loader: "jsx", jsx: "transform", jsxFactory: "React.createElement", jsxFragment: "React.Fragment", target: "es2019", sourcefile: "site.jsx", charset: "utf8" });
  const min = await transform(jsx.code, { loader: "js", minify: true, target: "es2019", charset: "utf8", legalComments: "none" });
  const hash = createHash("sha256").update(min.code).digest("hex").slice(0, 10);
  return { code: min.code, file: `js/site.${hash}.js` };
}

const tag = (file) => `<!-- site-bundle -->\n  <script src="${file}" defer></script>\n  <!-- /site-bundle -->`;

async function build() {
  const { code, file } = await compile();
  for (const f of readdirSync(path.join(root, "js"))) if (/^site\.[0-9a-f]{10}\.js$/.test(f) && `js/${f}` !== file) unlinkSync(path.join(root, "js", f));
  writeFileSync(path.join(root, file), code);
  const page = readFileSync(html, "utf8");
  if (!MARK.test(page)) throw new Error("index.html has no <!-- site-bundle --> block");
  writeFileSync(html, page.replace(MARK, tag(file)));
  console.log(`website: ${file} (${(code.length / 1024).toFixed(0)} KB)`);
}

if (process.argv.includes("--check")) {
  const { file } = await compile();
  const page = readFileSync(html, "utf8");
  let ok = page.includes(`src="${file}"`);
  try { readFileSync(path.join(root, file)); } catch { ok = false; }
  if (!ok) { console.error(`website build is stale: run "pnpm build:website" (expected ${file})`); process.exit(1); }
  console.log(`website build is current (${file})`);
} else {
  await build();
  if (process.argv.includes("--watch")) {
    let t;
    for (const rel of SOURCES) watch(path.join(root, rel), () => { clearTimeout(t); t = setTimeout(() => build().catch((e) => console.error(e.message)), 150); });
    console.log("website: watching sources");
  }
}
