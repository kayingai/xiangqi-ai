import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "cloudflare-records", "public");
mkdirSync(dest, { recursive: true });

const files = [
  ".nojekyll",
  "index.html",
  "app.js",
  "engine.js",
  "xiangqi.js",
  "i18n.js",
  "style.css",
  "model-data.js",
  "model.json",
];

for (const file of files) {
  copyFileSync(join(root, file), join(dest, file));
}
console.log("Copied site files into cloudflare-records/public");
