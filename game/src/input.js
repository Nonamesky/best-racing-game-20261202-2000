// input.js — keyboard state for the player car and menu keys.

const down = new Set();
const pressed = new Set();

export function initInput(target) {
  target.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
  });
  target.addEventListener('keyup', (e) => down.delete(e.code));
  target.addEventListener('blur', () => down.clear());
}

export function wasPressed(code) {
  const hit = pressed.has(code);
  if (hit) pressed.delete(code);
  return hit;
}

export function clearPressed() {
  pressed.clear();
}

// The player car's control input: throttle -1..1, steer -1..1, drift flag.
export function readDriveInput() {
  let throttle = 0;
  if (down.has('ArrowUp') || down.has('KeyW')) throttle += 1;
  if (down.has('ArrowDown') || down.has('KeyS')) throttle -= 1;
  let steer = 0;
  if (down.has('ArrowLeft') || down.has('KeyA')) steer -= 1;
  if (down.has('ArrowRight') || down.has('KeyD')) steer += 1;
  return { throttle, steer, drift: down.has('Space') };
}
