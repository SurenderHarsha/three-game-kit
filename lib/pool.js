// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — pool.js kit helper
// Import via import map: 'lib/pool.js' -> './lib/pool.js'
// const stars = pool(() => new THREE.Vector3() { capacity: 100 })
export function pool(create, {
  capacity = 128,
  preallocate = 0,
  onAcquire = null,
  onRelease = null,
  onDispose = null
} = {}) {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new RangeError('pool: invalid capacity');
  }

  const free = [];
  const active = new Set();
  let created = 0;

  function make() {
    const item = create();
    if (item == null) throw new Error('pool: create returned no object');
    created++;
    return item;
  }

  for (let i = 0; i < Math.min(capacity, preallocate); i++) {
    free.push(make());
  }

  function acquire(...args) {
    if (!free.length && created >= capacity) return null;

    const item = free.length ? free.pop() : make();
    active.add(item);
    // S-fix: a throwing onAcquire rolls back the lease so the item is neither
    // active-without-owner nor lost — pool invariants survive callback errors.
    try { onAcquire?.(item, ...args); }
    catch (err) { active.delete(item); free.push(item); throw err; }
    return item;
  }

  function release(item) {
    if (!active.delete(item)) return false;
    try { onRelease?.(item); }
    catch (err) { active.add(item); throw err; }
    free.push(item);
    return true;
  }

  function reset() {
    for (const item of [...active]) release(item);
  }

  function dispose() {
    reset();
    for (const item of free) onDispose?.(item);
    free.length = 0;
    created = 0;
  }

  return {
    acquire, release, reset, dispose,
    forEach(fn) { active.forEach(fn); },
    get size() { return active.size; },
    get allocated() { return created; },
    get available() { return capacity - active.size; }
  };
}
