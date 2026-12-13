// Maze model: a perfect maze carved by a recursive backtracker, one exit far
// from the start, and lantern flasks tucked into dead ends. Pure data, no DOM.
// The kit's player.js and world.js read this through canWalk() and buildLevel().

import { levelSize, OIL } from './config.js';

/** Wall bits: N=1 E=2 S=4 W=8. */
const BITS = { up: 1, right: 2, down: 4, left: 8 };
const OPPOSITE = { 1: 4, 2: 8, 4: 1, 8: 2 };
const VECTORS = {
  up: { dx: 0, dy: -1, bit: 1 },
  right: { dx: 1, dy: 0, bit: 2 },
  down: { dx: 0, dy: 1, bit: 4 },
  left: { dx: -1, dy: 0, bit: 8 },
};

class Maze {
  constructor(cols, rows, rand) {
    this.cols = cols;
    this.rows = rows;
    this.walls = [];
    for (let y = 0; y < rows; y += 1) {
      this.walls.push(new Array(cols).fill(15));
    }
    this.carve(rand);
  }

  carve(rand) {
    const { cols, rows, walls } = this;
    const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
    const stack = [[0, 0]];
    visited[0][0] = true;
    while (stack.length) {
      const [x, y] = stack[stack.length - 1];
      const options = Object.values(VECTORS).filter((v) => {
        const nx = x + v.dx;
        const ny = y + v.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny][nx];
      });
      if (!options.length) {
        stack.pop();
        continue;
      }
      const v = options[Math.floor(rand() * options.length)];
      const nx = x + v.dx;
      const ny = y + v.dy;
      walls[y][x] &= ~v.bit;
      walls[ny][nx] &= ~OPPOSITE[v.bit];
      visited[ny][nx] = true;
      stack.push([nx, ny]);
    }
  }

  isDeadEnd(x, y) {
    let open = 0;
    for (const v of Object.values(VECTORS)) {
      if ((this.walls[y][x] & v.bit) === 0) open += 1;
    }
    return open === 1;
  }

  pickExit(rand) {
    // Far corner from the (0,0) start, jittered so two seeds rarely agree.
    return {
      x: this.cols - 1 - Math.floor(rand() * 2),
      y: this.rows - 1 - Math.floor(rand() * 2),
    };
  }

  pickFlasks(rand, exit) {
    const { cols, rows } = this;
    const count = Math.max(2, Math.floor((cols * rows) / OIL.cellsPerFlask));
    const candidates = [];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        if ((x === 0 && y === 0) || (x === exit.x && y === exit.y)) continue;
        if (this.isDeadEnd(x, y)) candidates.push({ x, y });
      }
    }
    const flasks = [];
    while (flasks.length < count && candidates.length) {
      const i = Math.floor(rand() * candidates.length);
      flasks.push(candidates.splice(i, 1)[0]);
    }
    return flasks;
  }
}

/** Whether a step from cell (x,y) toward (dx,dy) is open. */
export function canWalk(maze, x, y, dx, dy) {
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return false;
  const bit = dx === 1 ? 2 : dx === -1 ? 8 : dy === 1 ? 4 : 1;
  return (maze.walls[y][x] & bit) === 0;
}

/** Build level `level` (1-based) from the seeded rand. */
export function buildLevel(level, rand) {
  const { cols, rows } = levelSize(level);
  const maze = new Maze(cols, rows, rand);
  const exit = maze.pickExit(rand);
  return {
    level,
    cols,
    rows,
    walls: maze.walls,
    start: { x: 0, y: 0 },
    exit,
    flasks: maze.pickFlasks(rand, exit),
  };
}

export { BITS, VECTORS };
