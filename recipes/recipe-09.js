// SPDX-License-Identifier: CC0-1.0
// Recipe 09 — Aerial flock sanctuary (executable port)
import { boids } from '../lib/ai.js';
import { topDownCamera } from '../lib/camera.js';

export default {
  setup(ctx) {
    const { scene, camera, pawn, state, rng, hud, low } = ctx;
    const BIRD_SEED = 1234;
    const birds = [];
    function scatterBirds() {
      rng.reset(BIRD_SEED);
      for (let i = 0; i < (low ? 16 : 48); i++) {
        let bird = birds[i];
        if (!bird) { bird = pawn.clone(); scene.add(bird); birds.push(bird); }
        bird.scale.setScalar(0.25);
        bird.position.set(rng.float(-8, 8), rng.float(3, 6), rng.float(-8, 8));
      }
    }
    scatterBirds();
    pawn.position.set(0, 0, 0);
    const flock = boids(birds, { center: pawn.position, returnRadius: 14 });
    const view = topDownCamera(camera, pawn, { height: 36 });

    ctx._birds = birds; ctx._flock = flock; ctx._view = view; ctx._scatterBirds = scatterBirds;

    window.__game = {
      update(dt) { flock.update(dt); hud.score(flock.count, 'BIRDS'); },
      camera(dt) { view.update(dt); },
      reset() {
        pawn.position.set(0, 0, 0); pawn.rotation.set(0, Math.PI / 2, 0);
        scatterBirds();
        flock.reset?.(); view.reset?.();
        hud.score(flock.count, 'BIRDS');
      }
    };
  },

  async checks(ctx, { check }) {
    const { step, reset } = ctx;
    const flock = ctx._flock;
    const expected = ctx.low ? 16 : 48;
    check('flock count equals requested count', flock.count === ctx._birds.length && flock.count === expected,
      `count=${flock.count} expected=${expected}`);
    // seeded replay: identical seeds + reset reproduce the placement exactly
    const before = ctx._birds[0].position.clone();
    step(60, 1 / 60);
    const afterStep = ctx._birds[0].position.clone();
    reset();
    const afterReset = ctx._birds[0].position.clone();
    check('identical seeds reproduce positions', before.equals(afterReset), 'replay');
    check('simulation moves the flock', !before.equals(afterStep), 'motion');
  }
};