// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — stats.js kit helper
// Import via import map: 'lib/stats.js' -> './lib/stats.js'
function session() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

// const stats = frameStats()
export function frameStats({ interval = 0.5 } = {}) {
  let last = null;
  let elapsed = 0;
  let frames = 0;
  let fps = 0;
  let ms = 0;

  // stats.frame(performance.now())
  function frame(timestamp) {
    if (last === null) {
      last = timestamp;
      return false;
    }

    const dt = (timestamp - last) / 1000;
    last = timestamp;

    if (dt <= 0 || dt > 1) {
      elapsed = 0;
      frames = 0;
      return false;
    }

    elapsed += dt;
    frames++;

    if (elapsed < interval) return false;

    fps = frames / elapsed;
    ms = 1000 * elapsed / frames;
    frames = 0;
    elapsed = 0;

    return true;
  }

  function reset() {
    last = null;
    frames = 0;
    elapsed = 0;
    fps = 0;
    ms = 0;
  }

  return {
    frame, reset,
    get fps() { return fps; },
    get ms() { return ms; }
  };
}

// const log = sessionLog()
export function sessionLog({
  key = 'three-kit:log',
  capacity = 100,
  interval = 2,
  storage = session()
} = {}) {
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('sessionLog: invalid capacity');
  if (!Number.isFinite(interval) || interval <= 0) throw new RangeError('sessionLog: invalid interval');
  let entries = [];
  let dirty = false;
  let lastWrite = -Infinity;

  try {
    const parsed = JSON.parse(storage?.getItem(key) ?? '[]');
    if (Array.isArray(parsed)) entries = parsed.slice(-capacity);
  } catch {
    entries = [];
  }

  function flush() {
    if (!dirty) return true;

    try {
      if (!storage) return false;
      storage.setItem(key, JSON.stringify(entries));
      dirty = false;
      return true;
    } catch {
      return false;
    }
  }

  // log.add('fps', { fps: 58 }, performance.now() / 1000)
  function add(type, data = null, seconds = Date.now() / 1000) {
    entries.push({ t: seconds, type, data });

    if (entries.length > capacity) {
      entries.splice(0, entries.length - capacity);
    }

    dirty = true;

    if (seconds - lastWrite >= interval) {
      lastWrite = seconds;
      flush();
    }
  }

  function clear() {
    entries.length = 0;
    dirty = true;
    flush();
  }

  return {
    add, flush, clear,
    get entries() { return entries.slice(); }
  };
}
