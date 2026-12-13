// One place for every tuning number LANTERNFALL reads: view size, cell size, palette,
// level growth, lantern oil economy and movement feel. No other module hardcodes a look.

export const VIEW = { width: 1200, height: 700 };

/** HUD strip across the top; the maze camera lives below it. */
export const HUD = { height: 56 };

/** World pixels per maze cell. */
export const CELL = 46;

export const COLORS = {
  bg: '#07090f',
  floor: '#11151f',
  floorLit: '#1b2233',
  wall: '#3d8bff',
  wallGlow: '#9cc8ff',
  exit: '#ffd257',
  exitCore: '#fff3c4',
  player: '#7ef7d8',
  playerCore: '#eafffa',
  oil: '#ffb347',
  text: '#dfe8ff',
  dim: '#5a6a8a',
  danger: '#ff5d6c',
};

/** Level n (1-based) builds this maze size, growing forever but slowly. */
export function levelSize(level) {
  const cols = Math.min(9 + (level - 1) * 3, 33);
  const rows = Math.min(7 + (level - 1) * 2, 23);
  return { cols, rows };
}

export const MOVE = {
  /** Seconds of smooth tween per one-cell step. */
  time: 0.11,
};

export const OIL = {
  start: 100,
  drainPerSecond: 1.0,
  drainPerStep: 0.45,
  pickup: 32,
  /** Oil flasks per level, roughly one per this many cells. */
  cellsPerFlask: 14,
};

/** Lantern radius in cells: how far the 3x3-ish halo of sight reaches. */
export const LANTERN_RADIUS = 1;

export const FONT = {
  title: '700 76px "Trebuchet MS", "Segoe UI", sans-serif',
  small: '700 15px "Trebuchet MS", "Segoe UI", sans-serif',
  hud: '700 20px "Courier New", monospace',
  big: '700 34px "Trebuchet MS", "Segoe UI", sans-serif',
};
