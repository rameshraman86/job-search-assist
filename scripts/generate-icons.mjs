/**
 * Pure Node PNG generator for crisp extension icons (16, 32, 48, 128)
 * No native canvas/sharp dependencies needed.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const r = size * 0.22; // rounded square radius

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Normalized coordinates 0..1
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;

      // Signed distance to rounded rectangle
      const dx = Math.max(Math.abs(x + 0.5 - size / 2) - (size / 2 - r - 0.5), 0);
      const dy = Math.max(Math.abs(y + 0.5 - size / 2) - (size / 2 - r - 0.5), 0);
      const dist = Math.hypot(dx, dy) - r;

      let alpha = 1;
      if (dist > 0.75) alpha = 0;
      else if (dist > -0.75) alpha = 0.5 - dist / 1.5;

      if (alpha <= 0) continue;

      // Indigo-to-teal modern gradient background
      const t = (nx * 0.55 + ny * 0.45);
      let R = Math.round(37 + (14 - 37) * t);   // #2563eb -> #0ea5e9 -> #0f766e
      let G = Math.round(99 + (165 - 99) * t);
      let B = Math.round(235 + (164 - 235) * t);

      // Draw crisp white briefing/sparkle glyph:
      // 3 ascending signal bars + small compass/diamond dot
      const inBar1 = nx >= 0.22 && nx <= 0.34 && ny >= 0.55 && ny <= 0.78;
      const inBar2 = nx >= 0.42 && nx <= 0.54 && ny >= 0.40 && ny <= 0.78;
      const inBar3 = nx >= 0.62 && nx <= 0.74 && ny >= 0.25 && ny <= 0.78;
      // Top-left subtle intel pulse dot
      const dotDist = Math.hypot(nx - 0.28, ny - 0.31);
      const inDot = dotDist <= 0.085;

      if (inBar1 || inBar2 || inBar3) {
        R = 255;
        G = 255;
        B = 255;
      } else if (inDot) {
        R = 167;
        G = 243;
        B = 208; // mint accent
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = R;
      rgba[idx + 1] = G;
      rgba[idx + 2] = B;
      rgba[idx + 3] = Math.round(alpha * 255);
    }
  }

  return encodePNG(size, size, rgba);
}

export function generateIcons(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    const png = renderIcon(size);
    fs.writeFileSync(path.join(outDir, `icon${size}.png`), png);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateIcons(path.resolve(process.cwd(), 'dist/icons'));
}
