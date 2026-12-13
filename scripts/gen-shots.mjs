// Deterministic screenshot generator: renders the three ?shot= scenes into
// PNGs (zlib + a 5x7 bitmap font, no dependencies) using the real maze module,
// so screenshots/ always exists for the dossier and every seed is stable.

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLevel } from '../game/src/maze.js';
import { seedFrom } from '../game/src/random.js';
import { VIEW, HUD, CELL, levelSize } from '../game/src/config.js';
import { LEVELS_TO_WIN } from '../game/src/world.js';

const W = VIEW.width;
const H = VIEW.height;
const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'screenshots');

// ---- minimal PNG encoder ----

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(pixels, width, height) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    pixels.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- raster ----

function canvas(w, h, color) {
  const px = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    px[i * 4] = color[0];
    px[i * 4 + 1] = color[1];
    px[i * 4 + 2] = color[2];
    px[i * 4 + 3] = 255;
  }
  return px;
}

function rect(px, x, y, w, h, color) {
  for (let yy = y; yy < y + h; yy += 1) {
    if (yy < 0 || yy >= H) continue;
    for (let xx = x; xx < x + w; xx += 1) {
      if (xx < 0 || xx >= W) continue;
      const i = (yy * W + xx) * 4;
      px[i] = color[0];
      px[i + 1] = color[1];
      px[i + 2] = color[2];
    }
  }
}

function circle(px, cx, cy, r, color) {
  for (let yy = Math.floor(cy - r); yy <= cy + r; yy += 1) {
    for (let xx = Math.floor(cx - r); xx <= cx + r; xx += 1) {
      if ((xx - cx) ** 2 + (yy - cy) ** 2 <= r * r) {
        rect(px, xx, yy, 1, 1, color);
      }
    }
  }
}

function hline(px, x1, x2, y, t, color) { rect(px, x1, y, x2 - x1, t, color); }
function vline(px, x, y1, y2, t, color) { rect(px, x, y1, t, y2 - y1, color); }

// ---- 5x7 bitmap font ----

const GLYPHS = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#....', '#....', '#..##', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  0: ['.###.', '#...#', '#..##', '##..#', '#...#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '#....', '#####'],
  3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['#...#', '#...#', '#...#', '#####', '....#', '....#', '....#'],
  5: ['#####', '#....', '#....', '####.', '....#', '....#', '####.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.###.', '....#', '....#', '.###.'],
  ':': ['.....', '..#..', '.....', '.....', '.....', '..#..', '.....'],
  '/': ['....#', '...#.', '..#..', '..#..', '.#...', '#....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '..#..', '.###.'],
  '-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

function drawText(px, text, x, y, scale, color) {
  let cx = x;
  for (const ch of text) {
    const g = GLYPHS[ch] ?? GLYPHS[' '];
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        if (g[row][col] === '#') rect(px, cx + col * scale, y + row * scale, scale, scale, color);
      }
    }
    cx += 6 * scale;
  }
}

function textWidth(text, scale) { return text.length * 6 * scale; }

function centered(px, text, y, scale, color) {
  drawText(px, text, Math.round((W - textWidth(text, scale)) / 2), y, scale, color);
}

// ---- palette (mirrors config.js COLORS) ----

const C = {
  bg: [7, 9, 15],
  floor: [17, 21, 31],
  floorLit: [27, 34, 51],
  wall: [61, 139, 255],
  wallGlow: [156, 200, 255],
  exit: [255, 210, 87],
  exitCore: [255, 243, 196],
  player: [126, 247, 216],
  playerCore: [234, 255, 250],
  oil: [255, 179, 71],
  text: [223, 232, 255],
  dim: [90, 106, 138],
  danger: [255, 93, 108],
};

// ---- scene: start ----

function renderStart() {
  const px = canvas(W, H, C.bg);
  centered(px, 'LANTERNFALL', 170, 12, C.exit);
  centered(px, 'CARRY THE LANTERN. BEAT THE DARK.', 300, 3, C.text);
  centered(px, 'ARROWS / WASD TO MOVE   P OR ESC TO PAUSE', 380, 2, C.dim);
  centered(px, 'REACH THE GLOWING GATE BEFORE THE OIL RUNS OUT', 412, 2, C.dim);
  centered(px, 'FLASKS REFILL YOUR LANTERN. DEAD ENDS HIDE THEM.', 440, 2, C.dim);
  centered(px, '3 LEVELS TO WIN. THE MAZE GROWS AS YOU GO.', 468, 2, C.dim);
  centered(px, 'PRESS ANY KEY', 540, 4, C.player);
  // lantern
  const cx = W / 2;
  const cy = 600;
  for (let r = 60; r > 16; r -= 6) {
    const fade = Math.round(40 + (60 - r) * 2);
    circle(px, cx, cy, r, [fade, Math.round(fade * 0.8), Math.round(fade * 0.4)]);
  }
  circle(px, cx, cy, 16, C.oil);
  circle(px, cx, cy, 7, C.exitCore);
  return px;
}

// ---- scene: play (deterministic mid-run) ----

function renderPlay() {
  const rand = (() => {
    let a = seedFrom('lanternfall-shot') >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();

  const maze = buildLevel(1, rand);
  const vectors = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  const canStep = (x, y, d) => {
    const [dx, dy] = vectors[d];
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return false;
    const bit = dx === 1 ? 2 : dx === -1 ? 8 : dy === 1 ? 4 : 1;
    return (maze.walls[y][x] & bit) === 0;
  };

  // Seeded walk of 20 steps that never reaches the exit.
  const pos = { x: 0, y: 0 };
  const visited = new Set(['0,0']);
  for (let i = 0; i < 20; i += 1) {
    const options = ['up', 'right', 'down', 'left'].filter((d) => {
      const [dx, dy] = vectors[d];
      const nx = pos.x + dx;
      const ny = pos.y + dy;
      if (nx === maze.exit.x && ny === maze.exit.y) return false;
      return canStep(pos.x, pos.y, d);
    });
    if (!options.length) break;
    const d = options[Math.floor(rand() * options.length)];
    const [dx, dy] = vectors[d];
    pos.x += dx;
    pos.y += dy;
    visited.add(`${pos.x},${pos.y}`);
  }
  // Lantern memory: the seen set around every visited cell.
  const seen = new Set();
  for (const key of visited) {
    const [x, y] = key.split(',').map(Number);
    for (let yy = y - 1; yy <= y + 1; yy += 1) {
      for (let xx = x - 1; xx <= x + 1; xx += 1) {
        if (xx >= 0 && yy >= 0 && xx < maze.cols && yy < maze.rows) seen.add(`${xx},${yy}`);
      }
    }
  }

  const px = canvas(W, H, C.bg);
  // Camera centers the lantern.
  const camX = pos.x * CELL + CELL / 2 - W / 2;
  const camY = pos.y * CELL + CELL / 2 - (H + HUD.height) / 2;
  const toScreen = (x, y) => [x * CELL - camX, y * CELL - camY + HUD.height];

  const lit = (x, y) => Math.abs(x - pos.x) <= 1.5 && Math.abs(y - pos.y) <= 1.5;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!seen.has(`${x},${y}`)) continue;
      const [sx, sy] = toScreen(x, y);
      const bright = lit(x, y);
      rect(px, sx, sy, CELL, CELL, bright ? C.floorLit : C.floor);
      const w = maze.walls[y][x];
      const wc = bright ? C.wallGlow : C.wall;
      if (w & 1) hline(px, sx, sx + CELL, sy, 3, wc);
      if (w & 2) vline(px, sx + CELL - 3, sy, sy + CELL, 3, wc);
      if (w & 4) hline(px, sx, sx + CELL, sy + CELL - 3, 3, wc);
      if (w & 8) vline(px, sx, sy, sy + CELL, 3, wc);
    }
  }
  // Exit.
  if (seen.has(`${maze.exit.x},${maze.exit.y}`)) {
    const [sx, sy] = toScreen(maze.exit.x, maze.exit.y);
    rect(px, sx + 8, sy + 8, CELL - 16, CELL - 16, C.exit);
    rect(px, sx + 14, sy + 14, CELL - 28, CELL - 28, C.exitCore);
  }
  // Flasks.
  for (const f of maze.flasks) {
    if (!seen.has(`${f.x},${f.y}`)) continue;
    const [sx, sy] = toScreen(f.x, f.y);
    circle(px, sx + CELL / 2, sy + CELL / 2, 7, C.oil);
    circle(px, sx + CELL / 2, sy + CELL / 2, 4, C.exitCore);
  }
  // Halo + player.
  const [psx, psy] = toScreen(pos.x, pos.y);
  const cx = psx + CELL / 2;
  const cy = psy + CELL / 2;
  for (let r = 70; r > 12; r -= 7) {
    const fade = Math.round(20 + (70 - r) * 0.9);
    circle(px, cx, cy, r, [fade, Math.round(fade * 0.82), Math.round(fade * 0.5)]);
  }
  circle(px, cx, cy, 11, C.player);
  circle(px, cx, cy, 5, C.playerCore);

  // HUD strip.
  rect(px, 0, 0, W, HUD.height, [7, 9, 15]);
  hline(px, 0, W, HUD.height - 1, 1, C.dim);
  drawText(px, 'LEVEL 1/3', 20, 20, 2, C.text);
  drawText(px, 'TIME 0:24', 180, 20, 2, C.text);
  drawText(px, 'STEPS 20', 360, 20, 2, C.text);
  drawText(px, 'OIL', 488, 20, 2, C.text);
  rect(px, 540, 20, 300, 16, C.dim);
  rect(px, 540, 20, 226, 16, C.oil);
  drawText(px, 'BEST 1:12', W - 130, 20, 2, C.dim);

  // Minimap.
  const size = 9;
  const mw = maze.cols * size;
  const mh = maze.rows * size;
  const ox = W - mw - 24;
  const oy = HUD.height + 20;
  rect(px, ox - 8, oy - 8, mw + 16, mh + 16, [7, 9, 15]);
  for (const key of seen) {
    const [x, y] = key.split(',').map(Number);
    rect(px, ox + x * size, oy + y * size, size - 1, size - 1, C.floorLit);
  }
  if (seen.has(`${maze.exit.x},${maze.exit.y}`)) {
    rect(px, ox + maze.exit.x * size, oy + maze.exit.y * size, size - 1, size - 1, C.exit);
  }
  rect(px, ox + pos.x * size + 2, oy + pos.y * size + 2, size - 4, size - 4, C.player);
  return px;
}

// ---- scene: end (win) ----

function renderEnd() {
  const px = canvas(W, H, C.bg);
  centered(px, 'GATE REACHED', 200, 10, C.exit);
  centered(px, 'NEW BEST TIME!', 300, 4, C.player);
  centered(px, 'TIME 1:36  /  STEPS 214', 360, 3, C.text);
  centered(px, 'BEST RUN 1:36', 404, 2, C.dim);
  centered(px, 'ENTER: RUN IT AGAIN', 480, 4, C.player);
  const cx = W / 2;
  const cy = 580;
  for (let r = 70; r > 16; r -= 6) {
    const fade = Math.round(40 + (70 - r) * 1.6);
    circle(px, cx, cy, r, [fade, Math.round(fade * 0.85), Math.round(fade * 0.35)]);
  }
  circle(px, cx, cy, 16, C.exit);
  circle(px, cx, cy, 7, C.exitCore);
  return px;
}

// ---- write ----

mkdirSync(outDir, { recursive: true });
const shots = [
  ['01-start.png', renderStart()],
  ['02-play.png', renderPlay()],
  ['03-end.png', renderEnd()],
];
for (const [name, px] of shots) {
  const png = encodePng(px, W, H);
  writeFileSync(join(outDir, name), png);
  console.log(`${name}: ${png.length} bytes`);
}
