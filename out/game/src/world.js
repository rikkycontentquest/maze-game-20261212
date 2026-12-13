// The run's state and rules: oil burning with time and steps, the lantern's sight, flasks
// refilling the flame, the exit ending a level, and the three levels that win the run.
// Time and steps are counted here, so the HUD, the end screens and the best-time record all
// read the same numbers.

export const LEVELS_TO_WIN = 3;
export const EVENT_NONE = 0;
export const EVENT_LEVEL = 1;
export const EVENT_WIN = 2;
export const EVENT_OVER = 4;

/** Lantern sight in a maze cell, at a world position: within the radius (square halo) of the player. */
export function inSight(player, x, y, radius) {
  return Math.abs(x - player.x) <= radius + 0.5 && Math.abs(y - player.y) <= radius + 0.5;
}

export function createWorld() {
  return {
    level: 1,
    time: 0,
    steps: 0,
    oil: 100,
    maxOil: 100,
    exitOpen: true,
    seen: new Set(),
    flasks: [],
    exit: { x: 0, y: 0 },
    start: { x: 0, y: 0 },
    status: 'play',
  };
}

/** Begin a level: reset the maze-dependent fields, keep the run's time and steps counting. */
export function beginLevel(state, built) {
  state.level = built.level;
  state.seen = new Set();
  state.flasks = built.flasks.map((flask) => ({ ...flask }));
  state.exit = { ...built.exit };
  state.start = { ...built.start };
  state.status = 'play';
}

/** A fresh run from level one. */
export function resetRun(state) {
  state.time = 0;
  state.steps = 0;
  state.oil = state.maxOil;
}

/**
 * One fixed step of the run: `dt` seconds, `moved` whether the player just entered a cell,
 * `oilDrain` per second, `stepDrain` per step, `pickup` per flask, `radius` lantern sight.
 * Returns the events bitmask (EVENT_LEVEL when the exit is reached, EVENT_WIN past the last
 * level, EVENT_OVER when the oil runs out).
 */
export function stepWorld(state, player, dt, moved, rules) {
  if (state.status !== 'play') return EVENT_NONE;
  state.time += dt;
  if (moved) {
    state.steps += 1;
    state.oil -= rules.stepDrain;
  }
  state.oil -= rules.drainPerSecond * dt;

  // The lantern remembers what it lit: cells in sight join the explored set for the minimap.
  for (let y = Math.floor(player.y) - 2; y <= Math.ceil(player.y) + 2; y += 1) {
    for (let x = Math.floor(player.x) - 2; x <= Math.ceil(player.x) + 2; x += 1) {
      if (inSight(player, x, y, rules.radius)) state.seen.add(`${x},${y}`);
    }
  }

  for (const flask of state.flasks) {
    if (!flask.taken && flask.x === player.cell.x && flask.y === player.cell.y) {
      flask.taken = true;
      state.oil = Math.min(state.maxOil, state.oil + rules.pickup);
    }
  }

  if (state.oil <= 0) {
    state.oil = 0;
    state.status = 'over';
    return EVENT_OVER;
  }
  if (player.cell.x === state.exit.x && player.cell.y === state.exit.y) {
    if (state.level >= LEVELS_TO_WIN) {
      state.status = 'won';
      return EVENT_WIN;
    }
    state.status = 'level';
    return EVENT_LEVEL;
  }
  return EVENT_NONE;
}
