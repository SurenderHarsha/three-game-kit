// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — machine.js kit helper
// Import via import map: 'lib/machine.js' -> './lib/machine.js'
// const game = machine('menu', { menu: {}, playing: {} })
export function machine(initial, states, context = {}) {
  if (!Object.hasOwn(states, initial)) {
    throw new Error(`Unknown initial state: ${initial}`);
  }

  let current = null;
  let elapsed = 0;
  let transitioning = false;
  const queue = [];

  function go(next, data) {
    if (!Object.hasOwn(states, next)) {
      throw new Error(`Unknown state: ${next}`);
    }

    queue.push({ next, data });
    if (transitioning) return;

    transitioning = true;

    try {
      let count = 0;

      while (queue.length) {
        if (++count > 32) {
          throw new Error('State transition loop');
        }

        const item = queue.shift();
        if (item.next === current) continue;

        const previous = current;

        if (previous !== null) {
          states[previous].exit?.(context, item.next, item.data, api);
        }

        current = item.next;
        elapsed = 0;

        states[current].enter?.(context, previous, item.data, api);
      }
    } finally {
      queue.length = 0;
      transitioning = false;
    }
  }

  function update(dt) {
    elapsed += dt;
    states[current].update?.(context, dt, api);
  }

  function reset(data) {
    if (transitioning) throw new Error('Cannot reset during transition');

    if (current !== null) {
      // S-fix: exit() runs UNDER the transition guard — a transition requested
      // from a reset callback throws instead of nesting, and an exit() calling
      // reset() cannot recurse.
      transitioning = true;
      try {
        states[current].exit?.(context, initial, data, api);
      } finally {
        transitioning = false;
      }
    }

    current = null;
    elapsed = 0;
    go(initial, data);
  }

  const api = {
    go, update, reset, context,
    is(name) { return name === current; },
    get state() { return current; },
    get elapsed() { return elapsed; }
  };

  go(initial);

  return api;
}
