/** Turns the otter drawing into the app icon and, with a path argument, a sheet of every mood for review. */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cut } from '../src/renderer/shared/grid.ts';
import { drawOtter as whole, moods, palette, SIZE, withAir } from '../src/renderer/shared/otter.ts';
const drawOtter = (...a: Parameters<typeof whole>) => cut(whole(...a));
import { looks, startSet } from '../src/shared/looks.ts';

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
// Windows shortcuts need an .ico. That is a small header with the same picture behind it, 256 wide.
const small = png(256, 256, (x, y) => { const u = Math.floor((x - 24) / 4), v = Math.floor((y - 24) / 4); return u >= 0 && v >= 0 && u < SIZE && v < SIZE ? palette[face[v * SIZE + u]!]! : ''; }), head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(small.length, 14); head.writeUInt32LE(22, 18); writeFileSync('resources/icon.ico', Buffer.concat([head, small]));
const sheet = process.argv[2];
if (sheet) { const s = 4, cols = 7, rows = Math.ceil(moods.length / cols), cell = SIZE * s + 12, frames = moods.map((m) => drawOtter(m, { time: m === 'snow' ? 15 : m === 'play' ? 2.6 : 0.9, blink: false, mouth: 0.6 })); writeFileSync(sheet, png(cols * cell, rows * cell, (x, y) => { const i = Math.floor(y / cell) * cols + Math.floor(x / cell), px = Math.floor((x % cell) / s), py = Math.floor((y % cell) / s); return (frames[i] && px < SIZE && py < SIZE && palette[frames[i]![py * SIZE + px]!]) || '#dfeeea'; })); console.info(moods.join(' ')); }
// A second path makes a picture of the six looks: each one dressed, and then with five of its toys.
if (process.argv[3]) {
  const s = 4, cell = SIZE * s + 12, cols = 6, rows = looks.map((l) => { const wear = startSet(l.id).slice(0, 3), toys = startSet(l.id).slice(3); return [null, ...[0, 2, 4, 6, 7].map((i) => toys[i]!)].map((toy) => { const mood = !toy ? 'idle' : toy === 'winter.snowman' ? 'snow' : 'play', frame = { time: toy === 'winter.snowman' ? 15 : toy ? 2.6 : 3.1, blink: false, mouth: 0.6, wear, thing: toy }; return cut(withAir(whole(mood, frame), mood, frame)); }); }).flat();
  writeFileSync(process.argv[3], png(cols * cell, looks.length * cell, (x, y) => { const i = Math.floor(y / cell) * cols + Math.floor(x / cell), px = Math.floor((x % cell) / s), py = Math.floor((y % cell) / s); return (px < SIZE && py < SIZE && palette[rows[i]![py * SIZE + px]!]) || '#dfeeea'; }));
}
