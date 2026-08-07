/**
 * Generates build/icon.png (1024x1024) — the app icon.
 *
 * Mark: three waveform bars turning into three lines of text, i.e. speech → text.
 * Drawn from signed distance fields so it stays crisp when Electron/electron-builder
 * downscale it to 16px taskbar icons. Run with `node build/make-icon.mjs`.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const SIZE = 1024;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "icon.png");

const BG_TOP = [47, 146, 104]; // --accent lightened
const BG_BOTTOM = [22, 84, 58];
const FG = [255, 255, 255];

/** Distance from p to a rounded rect, negative inside. */
function sdRoundRect(px, py, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(px - cx) - halfW + radius;
  const dy = Math.abs(py - cy) - halfH + radius;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  return outside + Math.min(Math.max(dx, dy), 0) - radius;
}

/** Coverage of a shape at a pixel centre; 1px linear ramp across the edge. */
function coverage(distance) {
  return Math.min(Math.max(0.5 - distance, 0), 1);
}

// Vertical waveform bars: [centreX, height]
const BARS = [
  [250, 300],
  [362, 470],
  [474, 380],
];
const BAR_WIDTH = 68;

// Horizontal text lines: [startX, endX, centreY]
const LINES = [
  [586, 836, 400],
  [586, 786, 512],
  [586, 736, 624],
];
const LINE_HEIGHT = 68;

function markCoverage(x, y) {
  let alpha = 0;
  for (const [cx, height] of BARS) {
    alpha = Math.max(
      alpha,
      coverage(sdRoundRect(x, y, cx, 512, BAR_WIDTH / 2, height / 2, BAR_WIDTH / 2))
    );
  }
  for (const [startX, endX, cy] of LINES) {
    alpha = Math.max(
      alpha,
      coverage(
        sdRoundRect(x, y, (startX + endX) / 2, cy, (endX - startX) / 2, LINE_HEIGHT / 2, LINE_HEIGHT / 2)
      )
    );
  }
  return alpha;
}

function buildPixels() {
  const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
  let offset = 0;
  for (let y = 0; y < SIZE; y++) {
    raw[offset++] = 0; // PNG filter: none
    const py = y + 0.5;
    const t = y / (SIZE - 1);
    for (let x = 0; x < SIZE; x++) {
      const px = x + 0.5;
      const tile = coverage(sdRoundRect(px, py, SIZE / 2, SIZE / 2, SIZE / 2, SIZE / 2, 224));
      const mark = markCoverage(px, py) * tile;
      for (let c = 0; c < 3; c++) {
        const bg = BG_TOP[c] + (BG_BOTTOM[c] - BG_TOP[c]) * t;
        raw[offset++] = Math.round(bg + (FG[c] - bg) * mark);
      }
      raw[offset++] = Math.round(tile * 255);
    }
  }
  return raw;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // colour type RGBA

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(buildPixels(), { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

fs.writeFileSync(OUT, png);
console.log(`wrote ${OUT} (${png.length} bytes)`);
