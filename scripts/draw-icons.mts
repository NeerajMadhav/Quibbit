/** Turns the otter drawing into the app icon and, with a path argument, a sheet of every mood for review. */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { drawOtter, moods, palette, SIZE } from '../src/renderer/shared/otter.ts';

const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]), head = Buffer.alloc(4), tail = Buffer.alloc(4); head.writeUInt32BE(data.length); tail.writeUInt32BE(crc(body)); return Buffer.concat([head, body, tail]); };
function png(w: number, h: number, at: (x: number, y: number) => string): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x, y); if (!c) continue; const o = y * (w * 4 + 1) + 1 + x * 4; raw.writeUInt32BE(((parseInt(c.slice(1), 16) << 8) | 255) >>> 0, o); }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync('resources', { recursive: true });
const face = drawOtter('idle', { time: 0.1, blink: false, mouth: 0 });
writeFileSync('resources/icon.png', png(SIZE * 10, SIZE * 10, (x, y) => palette[face[Math.floor(y / 10) * SIZE + Math.floor(x / 10)]!]!));
const sheet = process.argv[2];
if (sheet) { const s = 4, cols = 7, rows = Math.ceil(moods.length / cols), cell = SIZE * s + 12, frames = moods.map((m) => drawOtter(m, { time: 0.9, blink: false, mouth: 0.6 })); writeFileSync(sheet, png(cols * cell, rows * cell, (x, y) => { const i = Math.floor(y / cell) * cols + Math.floor(x / cell), px = Math.floor((x % cell) / s), py = Math.floor((y % cell) / s); return (frames[i] && px < SIZE && py < SIZE && palette[frames[i]![py * SIZE + px]!]) || '#dfeeea'; })); console.info(moods.join(' ')); }
