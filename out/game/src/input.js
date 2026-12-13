// Keyboard input: arrows and WASD steer, Space/Enter confirms, P or Escape pauses.
// One held direction is read every frame; confirm and pause are edge events taken once.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const DIRECTIONS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
};

const CONFIRM = new Set(['Space', 'Enter', 'NumpadEnter', 'KeyR']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;

  function onKeyDown(event) {
    if (event.code in DIRECTIONS || CONFIRM.has(event.code) || PAUSE.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onBlur() {
    held.clear();
  }
  // A click counts as confirm too, so the title and end screens start with the mouse.
  function onClick() {
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onClick);

  return {
    /** The direction held this frame, newest key first ('up' | 'right' | 'down' | 'left' | null). */
    direction() {
      const codes = [...held].reverse();
      for (const code of codes) if (code in DIRECTIONS) return DIRECTIONS[code];
      return null;
    },
    /** Take the pending confirm/pause actions (and clear them). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Whether a direction is held (for on-screen hints and the step drain). */
    holding() {
      return this.direction() !== null;
    },
  };
}
