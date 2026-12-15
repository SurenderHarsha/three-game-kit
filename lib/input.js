// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — input.js kit helper
// Import via import map: 'lib/input.js' -> './lib/input.js'
import { clamp } from './math.js';

export const DEFAULT_BINDINGS = Object.freeze({
  forward: { keys: ['KeyW', 'ArrowUp'], buttons: [12] },
  reverse: { keys: ['KeyS', 'ArrowDown'], buttons: [13] },
  left:    { keys: ['KeyA', 'ArrowLeft'], buttons: [14] },
  right:   { keys: ['KeyD', 'ArrowRight'], buttons: [15] },
  jump:    { keys: ['Space'], buttons: [0] },
  action:  { keys: ['KeyE'], buttons: [2] },
  boost:   { keys: ['ShiftLeft', 'ShiftRight'], buttons: [1] },
  confirm: { keys: ['Enter'], buttons: [0] },
  pause:   { keys: ['Escape'], buttons: [9] },
  reset:   { keys: ['KeyR'], buttons: [8] }
});

// deadzone(0.1, 0.05) -> inactive
export function deadzone(x, y, threshold = 0.15) {
  x = clamp(x, -1, 1);
  y = clamp(y, -1, 1);

  const active = Math.hypot(x, y) > threshold;

  return {
    x: active ? x : 0,
    y: active ? y : 0,
    active
  };
}

// const actions = actionMap({ keys, joy: input.joy })
export function actionMap({
  keys = new Set(),
  joy = null,
  bindings = DEFAULT_BINDINGS,
  gamepadDeadzone = 0.18
} = {}) {
  const table = {};
  const current = new Set();
  const previous = new Set();
  const virtual = new Set();

  const axes = {
    steer: 0,
    throttle: 0
  };

  let source = 'keyboard';

  function bind(name, { keys = [], buttons = [] } = {}) {
    table[name] = {
      keys: [...keys],
      buttons: [...buttons]
    };
  }

  for (const [name, binding] of Object.entries(bindings)) {
    bind(name, binding);
  }

  function down(name) {
    return current.has(name);
  }

  function pressed(name) {
    return current.has(name) && !previous.has(name);
  }

  function released(name) {
    return !current.has(name) && previous.has(name);
  }

  // Pass a gamepad explicitly. Use null for keyboard/touch only.
  function update(pad = null) {
    previous.clear();
    for (const name of current) previous.add(name);
    current.clear();

    for (const [name, binding] of Object.entries(table)) {
      const keyboard = binding.keys.some(code => keys.has(code));
      const button = binding.buttons.some(index => {
        const b = pad?.buttons?.[index];
        return Boolean(b?.pressed || b?.value > 0.5);
      });

      if (keyboard || button || virtual.has(name)) {
        current.add(name);
      }
    }

    const stick = deadzone(
      pad?.axes?.[0] ?? 0,
      pad?.axes?.[1] ?? 0,
      gamepadDeadzone
    );

    if (joy?.active) {
      source = 'joystick';
      axes.steer = clamp(joy.steer, -1, 1);
      axes.throttle = clamp(joy.throttle, -1, 1);
    } else if (stick.active) {
      source = 'gamepad';
      axes.steer = stick.x;
      axes.throttle = -stick.y;
    } else {
      source = 'keyboard';
      axes.steer = Number(down('right')) - Number(down('left'));
      axes.throttle = Number(down('forward')) - Number(down('reverse'));
    }
  }

  // actions.set('jump', true) for touch action buttons or tests.
  function set(name, held) {
    if (held) virtual.add(name);
    else virtual.delete(name);
  }

  function reset() {
    keys.clear();
    virtual.clear();
    current.clear();
    previous.clear();
    axes.steer = 0;
    axes.throttle = 0;
    source = 'keyboard';
  }

  return {
    update, bind, down, pressed, released, set, reset,
    axis(name) { return axes[name] ?? 0; },
    get source() { return source; },
    get bindings() {
      return JSON.parse(JSON.stringify(table));
    }
  };
}

// const pad = firstGamepad()
export function firstGamepad(nav = globalThis.navigator) {
  try {
    const pads = nav?.getGamepads?.() ?? [];
    return Array.from(pads).find(p => p?.connected) ?? null;
  } catch {
    return null;
  }
}
