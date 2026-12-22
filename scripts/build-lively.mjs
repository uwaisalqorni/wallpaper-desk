import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const distDir = path.join(root, "dist");
const livelySrcDir = path.join(root, "lively");
const outDir = path.join(root, "lively-pack");
const fallbackThumb = path.join(root, "src-tauri", "icons", "icon.png");

if (!fs.existsSync(distDir)) {
  throw new Error("Folder dist/ tidak ditemukan. Jalankan `npm.cmd run build` terlebih dahulu.");
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(distDir, outDir, { recursive: true });
fs.copyFileSync(
  path.join(livelySrcDir, "LivelyInfo.json"),
  path.join(outDir, "LivelyInfo.json"),
);
fs.copyFileSync(
  path.join(livelySrcDir, "LivelyProperties.json"),
  path.join(outDir, "LivelyProperties.json"),
);
// Thumbnail & preview (foto RSI) dari folder lively/
let copiedThumb = false;
for (const name of fs.readdirSync(livelySrcDir)) {
  if (/\.(png|jpe?g|gif|webp)$/i.test(name)) {
    fs.copyFileSync(path.join(livelySrcDir, name), path.join(outDir, name));
    copiedThumb = true;
  }
}
if (!copiedThumb && fs.existsSync(fallbackThumb)) {
  fs.copyFileSync(fallbackThumb, path.join(outDir, "lively-thumb.png"));
}

console.log(`Lively Wallpaper pack siap di: ${outDir}`);
