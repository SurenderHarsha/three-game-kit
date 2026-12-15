// SPDX-License-Identifier: CC0-1.0
// Recipe 01 — Top-down tank arena (executable port of game-recipes.md)
import { damp, distanceXZ } from '../lib/math.js';
import { topDownCamera } from '../lib/camera.js';
import { shockwave } from '../lib/fx.js';

export default {
  setup(ctx) {
    const { THREE, scene, camera, pawn, state, actions, time, rng, hud } = ctx;
    const view = topDownCamera(camera, pawn, { height: 30 });
    const pulse = shockwave(scene);
    const gate = new THREE.Vector3(10, 1.1, 20);
    Object.assign(state, { score: 0, h: 0, v: 0, justCollected: 0 });

    ctx._gate = gate; ctx._pulse = pulse; ctx._view = view;

    window.__game = {
      update(dt) {
        state.h -= actions.axis('steer') * 2.6 * dt;
        state.v = damp(state.v, actions.axis('throttle') * 8, 6, dt);
        pawn.rotation.y = state.h;
        pawn.position.x += Math.sin(state.h) * state.v * dt;
        pawn.position.z += Math.cos(state.h) * state.v * dt;
        if (distanceXZ(pawn.position, gate) < 2 && time.now > state.justCollected) {
          pulse.trigger(gate);
          gate.x = rng.float(-20, 20); gate.z = rng.float(-20, 20);
          state.justCollected = time.now + 0.5;
          hud.score(++state.score);
        }
        pulse.update(dt); hud.speed(state.v);
      },
      camera(dt) { view.update(dt); },
      reset() {
        Object.assign(state, { score: 0, h: 0, v: 0, justCollected: 0 });
        pawn.position.set(0, 1.1, 40); pawn.rotation.set(0, 0, 0);
        gate.set(10, 1.1, 20); pulse.reset?.(); view.reset?.();
        hud.score(0);
      }
    };
  },

  async checks(ctx, { check, near }) {
    const { state, pawn, step, setPad } = ctx;
    // 1) throttle -> speed approaches 8 m/s
    setPad({ axes: [0, -1], buttons: [] });
    step(240, 1 / 60);
    check('forward speed ~8 m/s', near(state.v, 8, 0.25), `v=${state.v.toFixed(2)}`);
    // 2) right steering reduces heading
    const h0 = state.h;
    setPad({ axes: [1, -0.6], buttons: [] });
    step(60, 1 / 60);
    check('right steering reduces heading', state.h < h0, `h ${h0.toFixed(3)} -> ${state.h.toFixed(3)}`);
    setPad(null);
    // 3) gate pickup: exactly one score before relocation (lockout)
    step(10, 1 / 60);
    const s0 = state.score;
    ctx._gate.set(pawn.position.x + 0.5, 1.1, pawn.position.z);
    state.justCollected = 0;              // allow immediate pickup for the test
    step(3, 1 / 60);
    check('gate increments exactly once', state.score === s0 + 1, `score ${s0}->${state.score}`);
    step(90, 1 / 60);                     // hold inside the old gate: no second pickup
    check('no immediate recollect (lockout)', state.score === s0 + 1, `score=${state.score}`);
  }
};
