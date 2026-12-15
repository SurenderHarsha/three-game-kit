// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — time.js kit helper
// Import via import map: 'lib/time.js' -> './lib/time.js'
import { clamp, lerp } from './math.js';

export const ease = Object.freeze({
  linear: t => t,
  inQuad: t => t * t,
  outQuad: t => 1 - (1 - t) ** 2,
  inOut: t => t * t * (3 - 2 * t),
  outCubic: t => 1 - (1 - t) ** 3
});

// const time = timeline()
export function timeline() {
  let now = 0;
  const jobs = new Set();

  // Jobs scheduled during an update begin on the next update.
  function add(run, cancel = () => {}) {
    const job = { run, cancel };
    jobs.add(job);

    return () => {
      if (jobs.delete(job)) cancel();
    };
  }

  // time.after(2, () => startRace())
  function after(seconds, fn) {
    const deadline = now + Math.max(0, seconds);

    return add(() => {
      if (now + 1e-10 < deadline) return false;
      fn();
      return true;
    });
  }

  // const stop = time.every(1, () => score++)
  function every(seconds, fn) {
    if (!Number.isFinite(seconds) || !(seconds > 0)) {
      throw new RangeError('every: seconds must be a finite positive number');
    }
    // : the SAME tolerance guards the due-check and the missed-interval
    // coalescing, so floating-point rounding never leaves the next deadline
    // at (or behind) the current time after a multi-interval update.
    const EPS = 1e-10;
    let deadline = now + seconds;

    return add(() => {
      if (now + EPS < deadline) return false;

      deadline += Math.max(1, Math.floor((now + EPS - deadline) / seconds) + 1) * seconds;
      return fn() === false;
    });
  }

  // time.tween(pawn.position, { y: 5 }, 0.8)
  function tween(target, values, duration = 1, {
    easing = ease.inOut,
    onUpdate = null,
    onComplete = null
  } = {}) {
    const keys = Object.keys(values);
    const start = {};
    const end = { ...values };
    const startTime = now;

    for (const key of keys) {
      if (!Number.isFinite(target[key]) || !Number.isFinite(end[key])) {
        throw new TypeError(`tween: ${key} must be numeric`);
      }
      start[key] = target[key];
    }

    return add(() => {
      const t = duration <= 0 ? 1 : clamp((now - startTime) / duration);
      const k = easing(t);

      for (const key of keys) {
        target[key] = lerp(start[key], end[key], k);
      }

      onUpdate?.(target, t);

      if (t >= 1) {
        onComplete?.(target);
        return true;
      }

      return false;
    });
  }

  // time.run(function* () { yield 1; startRace(); })
  function run(generator) {
    const iterator = typeof generator === 'function' ? generator() : generator;
    let deadline = now;

    return add(() => {
      if (now + 1e-10 < deadline) return false;

      const result = iterator.next();

      if (result.done) return true;

      const delay = result.value ?? 0;
      if (!Number.isFinite(delay) || delay < 0) {
        throw new TypeError('Coroutine must yield nonnegative seconds');
      }

      deadline = now + delay;
      return false;
    }, () => iterator.return?.());
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt < 0) {
      throw new RangeError('timeline.update: invalid dt');
    }

    now += dt;

    for (const job of [...jobs]) {
      if (jobs.has(job) && job.run()) jobs.delete(job);
    }
  }

  function reset() {
    const old = [...jobs];
    jobs.clear();
    now = 0;
    for (const job of old) job.cancel();
  }

  return {
    after, every, tween, run, update, reset,
    get now() { return now; },
    get pending() { return jobs.size; }
  };
}

// const physics = fixedStep(stepPhysics)
export function fixedStep(fn, {
  dt = 1 / 60,
  maxSteps = 5
} = {}) {
  if (!(dt > 0) || !Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new RangeError('Invalid fixed-step configuration');
  }

  let accumulator = 0;

  function update(elapsed) {
    if (!Number.isFinite(elapsed) || elapsed < 0) {
      throw new RangeError('fixedStep.update: invalid elapsed time');
    }

    accumulator = Math.min(accumulator + elapsed, dt * maxSteps);
    let steps = 0;

    while (accumulator + 1e-10 >= dt && steps < maxSteps) {
      fn(dt);
      accumulator = Math.max(0, accumulator - dt);
      steps++;
    }

    return steps;
  }

  return {
    update,
    reset() { accumulator = 0; },
    get alpha() { return accumulator / dt; }
  };
}
