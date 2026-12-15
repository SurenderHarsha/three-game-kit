// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — events.js kit helper
// Import via import map: 'lib/events.js' -> './lib/events.js'
// const events = emitter()
export function emitter() {
  const topics = new Map();

  // const unsubscribe = events.on('score', updateScore)
  function on(name, fn) {
    if (!topics.has(name)) topics.set(name, new Set());

    const listeners = topics.get(name);
    listeners.add(fn);

    return () => off(name, fn);
  }

  // events.once('start', playIntro)
  function once(name, fn) {
    const unsubscribe = on(name, (...args) => {
      unsubscribe();
      fn(...args);
    });

    return unsubscribe;
  }

  function off(name, fn) {
    const listeners = topics.get(name);
    if (!listeners) return false;

    const removed = listeners.delete(fn);
    if (!listeners.size) topics.delete(name);

    return removed;
  }

  // events.emit('score', 100)
  function emit(name, ...args) {
    const listeners = topics.get(name);
    if (!listeners) return;

    for (const fn of [...listeners]) {
      if (listeners.has(fn)) fn(...args);
    }
  }

  function clear(name) {
    // S-fix: clear the listener SETS (not just remove from the map) so an
    // emission already in progress stops delivering on the next callback —
    // identical semantics to off() during emission.
    if (name === undefined) {
      for (const listeners of topics.values()) listeners.clear();
      topics.clear();
    } else {
      topics.get(name)?.clear();
      topics.delete(name);
    }
  }

  return { on, once, off, emit, clear };
}
