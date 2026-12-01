// Keyboard and pointer input for the skiff. Held keys give a thrust direction (WASD / arrows);
// the pointer gives an aim direction (relative to the skiff), and the primary mouse button fires
// the tractor pulse. One-shot presses (start / restart / pause / fire) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_FIRE = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const FIRE = new Set(['KeyJ', 'KeyK']);

/**
 * `target` is the canvas. `toWorld(clientX, clientY)` maps a pointer's client position to
 * playfield coordinates (the renderer owns the scale), so this module keeps no layout maths.
 */
export function createInput(target, toWorld) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;
  let pointerDown = false;
  let spaceHeld = false;
  const pointer = { x: 0, y: 0, seen: false };

  function recordPointer(event) {
    const p = toWorld(event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.seen = true;
  }

  window.addEventListener('keydown', (event) => {
    let handled = true;
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'Space') {
      // Space starts/restarts a run and, held, fires the pulse.
      spaceHeld = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (FIRE.has(event.code)) {
      spaceHeld = true;
    } else handled = false;
    if (handled) event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (event.code === 'Space' || FIRE.has(event.code)) spaceHeld = false;
  });

  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
    pointerDown = false;
    spaceHeld = false;
  });

  target.addEventListener('pointermove', recordPointer);
  target.addEventListener('pointerdown', (event) => {
    recordPointer(event);
    if (event.button === 0) pointerDown = true;
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) pointerDown = false;
  });

  return {
    held,
    pointer,
    pointerFiring() {
      return pointerDown || spaceHeld;
    },
    /** -1, 0 or 1 on each axis: held keys, both pressed cancelling out. */
    thrust() {
      return {
        x: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        y: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
