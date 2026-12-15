// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — random.js kit helper
// Import via import map: 'lib/random.js' -> './lib/random.js'
import { lerp } from './math.js';

// const random = rng(42)
export function rng(seed = 1) {
  let initial = seed >>> 0;
  let state = initial;

  // Mulberry32: deterministic, non-cryptographic generator.
  function next() {
    state = (state + 0x6D2B79F5) >>> 0;
    let x = state;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }

  function float(min = 0, max = 1) {
    return min + (max - min) * next();
  }

  function int(min, max) {
    return Math.floor(float(min, max + 1));
  }

  function pick(items) {
    return items.length ? items[int(0, items.length - 1)] : undefined;
  }

  function chance(probability = 0.5) {
    return next() < probability;
  }

  function reset(newSeed = initial) {
    initial = newSeed >>> 0;
    state = initial;
  }

  return {
    next, float, int, pick, chance, reset,
    get state() { return state; },
    set state(value) { state = value >>> 0; }
  };
}

// const noise = noise2D(42); const height = noise(3.5, 7.2)
export function noise2D(seed = 1) {
  function hash(x, y) {
    let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  }

  function fade(t) {
    return t * t * (3 - 2 * t);
  }

  return function noise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const tx = fade(x - ix);
    const ty = fade(y - iy);

    const a = lerp(hash(ix, iy), hash(ix + 1, iy), tx);
    const b = lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), tx);

    return lerp(a, b, ty);
  };
}

// const hills = fbm(42); hills(x * 0.02, z * 0.02)
export function fbm(seed = 1, {
  octaves = 4,
  persistence = 0.5,
  lacunarity = 2
} = {}) {
  const noise = noise2D(seed);

  return function sample(x, z) {
    let sum = 0;
    let weight = 1;
    let total = 0;
    let frequency = 1;

    for (let i = 0; i < octaves; i++) {
      sum += noise(x * frequency, z * frequency) * weight;
      total += weight;
      weight *= persistence;
      frequency *= lacunarity;
    }

    return total ? sum / total : 0;
  };
}
