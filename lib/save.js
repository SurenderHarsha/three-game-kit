// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — save.js kit helper
// Import via import map: 'lib/save.js' -> './lib/save.js'
function getLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

// const save = saveStore('my-game', { best: 0 })
export function saveStore(name, defaults = {}, {
  version = 1,
  storage = getLocalStorage(),
  migrate = null
} = {}) {
  const key = `three-kit:${name}`;
  let data = copy(defaults);
  let persistent = storage !== null;

  function load() {
    if (!persistent) return copy(data);

    try {
      const text = storage.getItem(key);
      if (text === null) return copy(data);

      const record = JSON.parse(text);
      let value = record.data;

      if (record.version !== version) {
        value = migrate
          ? migrate(value, record.version, version)
          : copy(defaults);
      }

      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError('Invalid save record');
      }

      data = { ...copy(defaults), ...value };
    } catch {
      // : an invalid/legacy record falls back to defaults WITHOUT disabling
      // persistence — a later valid write must be able to recover the store.
      // Storage unavailability is NOT conflated: write() handles it per call.
    }

    return copy(data);
  }

  function write(value) {
    // : writes must match the SHAPE load() accepts — plain object records
    // only (no arrays/null/primitive roots), so a store that writes cleanly
    // can always be reloaded.
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError('saveStore: write expects a plain object record');
    }
    if (!persistent) {
      data = copy({ ...defaults, ...value });
      return false;
    }
    data = copy({ ...defaults, ...value });

    try {
      storage.setItem(key, JSON.stringify({ version, data }));
      return true;
    } catch {
      persistent = false;
      return false;
    }
  }

  function patch(values) {
    return write({ ...data, ...values });
  }

  function clear() {
    data = copy(defaults);

    try {
      storage?.removeItem(key);
    } catch {
      persistent = false;
    }
  }

  load();

  return {
    load, write, patch, clear,
    get data() { return copy(data); },
    get persistent() { return persistent; }
  };
}
