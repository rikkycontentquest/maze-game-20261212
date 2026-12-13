// Entry point: boots the game, parses ?seed=N and ?shot=start|play|end for
// deterministic screenshots, and keeps the screen-reader status line current.

import { Game } from './game.js';
import { seedFrom } from './random.js';
import { LEVELS_TO_WIN } from './world.js';

const params = new URLSearchParams(window.location.search);
const rawSeed = params.get('seed');
const seed = rawSeed !== null && rawSeed !== '' ? seedFrom(String(rawSeed)) : (Date.now() >>> 0);
const shot = params.get('shot');
const shotMode = ['start', 'play', 'end'].includes(shot) ? shot : null;

const canvas = document.getElementById('game');
canvas.setAttribute('tabindex', '0');
const game = new Game(canvas, seed, shotMode);

const status = document.getElementById('status');
const announce = () => {
  const w = game.world;
  if (game.state === 'start') status.textContent = 'LANTERNFALL. Press any key to begin.';
  else if (game.state === 'end' && game.endInfo?.won) status.textContent = `Gate reached. All ${LEVELS_TO_WIN} levels cleared in ${game.endInfo.time} seconds.`;
  else if (game.state === 'end') status.textContent = 'The oil ran out. Press Enter to try again.';
  else if (w.status === 'level') status.textContent = `Level ${w.level} clear. Press Enter for level ${w.level + 1}.`;
  else if (w.status === 'paused') status.textContent = 'Paused. Press P or Escape to continue.';
  else status.textContent = `Level ${w.level} of ${LEVELS_TO_WIN}, steps ${w.steps}, oil ${Math.round(w.oil)} percent.`;
};
setInterval(announce, 1000);
announce();
