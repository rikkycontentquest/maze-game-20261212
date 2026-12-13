// Player: grid position plus a smooth tween between cells, so movement answers at once
// (a new key can redirect mid-step) while the lantern stays glued to the body.
import { MOVE } from './config.js';
import { canWalk } from './maze.js';

export const DIR_VECTORS = {
  up: { dx: 0, dy: -1 },
  right: { dx: 1, dy: 0 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
};

export function createPlayer(start) {
  return {
    cell: { ...start },
    from: { ...start },
    to: { ...start },
    t: 1,
    facing: 'right',
    steps: 0,
  };
}

/**
 * Advance the walk tween by `dt` seconds. `direction` (up/right/down/left or null) is the key
 * currently held: it starts a new step the moment the old one ends, and can turn a step that
 * just began into a different one without waiting a frame.
 */
export function stepPlayer(player, maze, direction, dt, onStep) {
  if (player.t < 1) {
    player.t = Math.min(1, player.t + dt / MOVE.time);
  }
  if (player.t >= 1 && direction) {
    const vector = DIR_VECTORS[direction];
    if (vector && canWalk(maze, player.cell.x, player.cell.y, vector.dx, vector.dy)) {
      player.from = { ...player.cell };
      player.to = { x: player.cell.x + vector.dx, y: player.cell.y + vector.dy };
      player.t = 0;
      player.facing = direction;
      player.steps += 1;
      if (onStep) onStep(player.to.x, player.to.y);
    }
  }
  const e = player.t < 1 ? player.t * player.t * (3 - 2 * player.t) : 1;
  player.x = player.from.x + (player.to.x - player.from.x) * e;
  player.y = player.from.y + (player.to.y - player.from.y) * e;
}
