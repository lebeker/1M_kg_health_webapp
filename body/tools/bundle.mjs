#!/usr/bin/env node
/* body/ -> one self-contained HTML file that opens from file://

   A page opened from file:// cannot fetch() a sidecar .glb, and the kg skill ships a file, not a
   server. So every model is embedded gzip+base64 in a <script type="application/json">, and
   GLTFLoader is pointed at a blob: URL built from it. Nothing else in the page changes.

   usage: node body/tools/bundle.mjs [--out dist/body.html]
*/
import { readFileSync, writeFileSync, readdirSync, mkdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const outPath = args.includes("--out") ? args[args.indexOf("--out") + 1] : join(root, "..", "dist", "body.html");

const html = readFileSync(join(root, "index.html"), "utf8");
const escapeScript = (code) => code.replace(/<\/script>/gi, "<\\/script>");
const mb = (n) => (n / 1048576).toFixed(2) + " MB";

/* 1. the models: gzip first (the GLB payloads are mostly uncompressed mesh data) */
const names = readdirSync(join(root, "models")).filter((f) => f.endsWith(".glb")).sort();
const assets = {};
let raw = 0, packed = 0;
for (const file of names) {
  const buf = readFileSync(join(root, "models", file));
  const gz = gzipSync(buf, { level: 6 });
  assets[file.replace(/\.glb$/, "")] = gz.toString("base64");
  raw += buf.length; packed += gz.length;
}

/* 2. the shim: GLTFLoader reads the embedded copy instead of a URL */
const shim = `
/* ---- single-file build: the models are in the page, not beside it ---- */
(function () {
  const el = document.getElementById("kg-assets");
  if (!el || !window.THREE || !THREE.GLTFLoader) return;
  const A = JSON.parse(el.textContent);
  const orig = THREE.GLTFLoader.prototype.load;
  const decode = (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (typeof DecompressionStream !== "function") return Promise.resolve(bytes.buffer);
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  };
  THREE.GLTFLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    const m = /([^/]+)\\.glb(?:\\?.*)?$/.exec(String(url));
    const b64 = m && A[m[1]];
    if (!b64) return orig.call(this, url, onLoad, onProgress, onError);
    decode(b64).then((buf) => {
      const blob = URL.createObjectURL(new Blob([buf], { type: "model/gltf-binary" }));
      orig.call(this, blob, (gltf) => { URL.revokeObjectURL(blob); onLoad && onLoad(gltf); }, onProgress,
                (e) => { URL.revokeObjectURL(blob); onError && onError(e); });
    }).catch((e) => onError && onError(e));
  };
})();
`;

/* 3. assets + shim go in front of the app's own script (while the anchor is still a src tag) */
const anchor = `<script src="lib/d3-force-3d.min.js"></script>`;
if (!html.includes(anchor)) throw new Error("the d3-force-3d script tag moved: bundle.mjs cannot place the assets");
let out = html.replace(anchor,
  `${anchor}\n<script id="kg-assets" type="application/json">${escapeScript(JSON.stringify(assets))}</script>\n<script>${shim}</script>`);

/* 4. the libraries: <script src="lib/x.js"> becomes the file's own source */
out = out.replace(/<script src="([^"]+)"><\/script>/g, (_m, src) => {
  const code = readFileSync(join(root, src), "utf8");
  return `<script>\n/* inlined: ${src} */\n${escapeScript(code)}\n</script>`;
});

/* 5. write it */
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, out);
console.log(`models: ${names.length} · raw ${mb(raw)} · gzipped ${mb(packed)}`);
console.log(`wrote ${outPath} — ${mb(statSync(outPath).size)}`);
