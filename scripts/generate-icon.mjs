import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// Generate a crisp 1024x1024 RGBA PNG for the native macOS app icon
const SIZE = 1024;
const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));

function setPixel(x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const idx = y * (SIZE * 4 + 1) + 1 + x * 4;
  raw[idx] = r;
  raw[idx + 1] = g;
  raw[idx + 2] = b;
  raw[idx + 3] = a;
}

function fillRect(x0, y0, w, h, r, g, b, a = 255) {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      setPixel(x, y, r, g, b, a);
    }
  }
}

// Background: Deep carbon obsidian squircle (#0C0E12) with subtle #242A34 rim
const pad = 72;
const rad = 196;
for (let y = 0; y < SIZE; y++) {
  raw[y * (SIZE * 4 + 1)] = 0; // filter byte
  for (let x = 0; x < SIZE; x++) {
    const cx = Math.min(Math.max(x, pad + rad), SIZE - pad - rad);
    const cy = Math.min(Math.max(y, pad + rad), SIZE - pad - rad);
    const dist = Math.hypot(x - cx, y - cy);
    if (dist <= rad) {
      if (dist >= rad - 10) {
        setPixel(x, y, 42, 50, 62, 255); // crisp bezel rim
      } else {
        setPixel(x, y, 14, 17, 22, 255); // deep obsidian body
      }
    }
  }
}

// Inner terminal window frame
fillRect(172, 184, 680, 56, 24, 29, 37, 255); // top header bar
fillRect(172, 240, 680, 4, 48, 56, 68, 255); // hairline divider

// 3 subtle macOS window dots in icon header
const dots = [
  [214, 212, 240, 98, 93],
  [252, 212, 232, 176, 75],
  [290, 212, 74, 222, 128],
];
for (const [dx, dy, r, g, b] of dots) {
  for (let y = dy - 11; y <= dy + 11; y++) {
    for (let x = dx - 11; x <= dx + 11; x++) {
      if (Math.hypot(x - dx, y - dy) <= 10.5) setPixel(x, y, r, g, b, 255);
    }
  }
}

// Bold geometric "P" emblem in crisp off-white (#EEF1F5)
fillRect(240, 318, 76, 408, 238, 241, 245, 255); // vertical stem
fillRect(240, 318, 248, 74, 238, 241, 245, 255); // top bar
fillRect(240, 486, 248, 72, 238, 241, 245, 255); // mid bar
fillRect(428, 318, 74, 240, 238, 241, 245, 255); // right loop stem

// 4 parallel lane bars on the right (PLAN, THINK, CREATE, VOICE)
fillRect(574, 322, 218, 56, 232, 176, 75, 255); // PLAN Amber
fillRect(574, 418, 176, 56, 91, 188, 224, 255); // THINK Cyan
fillRect(574, 514, 218, 56, 74, 222, 128, 255); // CREATE Mint
fillRect(574, 610, 146, 56, 242, 148, 87, 255); // VOICE Copper

// Signal indicator bar along bottom
fillRect(240, 774, 552, 24, 36, 43, 54, 255);
fillRect(240, 774, 340, 24, 74, 222, 128, 255);

// PNG encoder helpers
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  makeChunk("IHDR", ihdr),
  makeChunk("IDAT", zlib.deflateSync(raw, { level: 6 })),
  makeChunk("IEND", Buffer.alloc(0)),
]);

const buildDir = path.join(process.cwd(), "build");
const iconsetDir = path.join(buildDir, "icon.iconset");
mkdirSync(iconsetDir, { recursive: true });
const masterPng = path.join(buildDir, "icon.png");
writeFileSync(masterPng, png);

const sizes = [16, 32, 64, 128, 256, 512];
for (const s of sizes) {
  execFileSync("sips", ["-z", String(s), String(s), masterPng, "--out", path.join(iconsetDir, `icon_${s}x${s}.png`)]);
  execFileSync("sips", ["-z", String(s * 2), String(s * 2), masterPng, "--out", path.join(iconsetDir, `icon_${s}x${s}@2x.png`)]);
}

execFileSync("iconutil", ["-c", "icns", iconsetDir, "-o", path.join(buildDir, "icon.icns")]);
rmSync(iconsetDir, { recursive: true, force: true });
console.log("Generated native macOS icon at build/icon.icns");
