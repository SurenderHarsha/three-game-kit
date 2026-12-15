// SPDX-License-Identifier: CC0-1.0
// Recipe 02 — Three-lane auto-runner (executable port)
import { clamp, damp } from '../lib/math.js';
import { chaseCamera } from '../lib/camera.js';
import { trail } from '../lib/fx.js';

export default {
  setup(ctx) {
    const { scene, camera, pawn, state, actions, hud } = ctx;
    const view = chaseCamera(camera, pawn, { height: 4 });
    const streak = trail(scene, pawn);
    Object.assign(state, { lane: 0, distance: 0, speed: 12, laneLock: 0 });
    pawn.rotation.y = 0;

    ctx._streak = streak; ctx._view = view;

    window.__game = {
      update(dt) {
        const s = actions.axis('steer');
        if (s > 0.6 && state.laneLock !== 1) { state.lane = clamp(state.lane - 1, -1, 1); state.laneLock = 1; }
        else if (s < -0.6 && state.laneLock !== -1) { state.lane = clamp(state.lane + 1, -1, 1); state.laneLock = -1; }
        else if (Math.abs(s) < 0.3) state.laneLock = 0;
        pawn.position.x = damp(pawn.position.x, -state.lane * 3, 14, dt);
        pawn.position.z += state.speed * dt;
        state.distance += state.speed * dt;
        state.speed = Math.min(30, state.speed + 0.12 * dt);
        streak.update(dt);
        hud.score(Math.floor(state.distance), 'METERS');
      },
      camera(dt) { view.update(dt); },
      reset() {
        Object.assign(state, { lane: 0, distance: 0, speed: 12, laneLock: 0 });
        pawn.position.set(0, 0, 40); pawn.rotation.set(0, 0, 0);
        streak.reset?.(); view.reset?.();
        hud.score(0, 'METERS');
      }
    };
  },

  async checks(ctx, { check }) {
    const { state, step, setPad } = ctx;
    // 1) held right -> lane clamps at exactly -1 (analog lockout: no ratchet)
    setPad({ axes: [0.9, 0], buttons: [] });
    step(120, 1 / 60);
    check('lane clamps at -1', state.lane === -1, `lane=${state.lane}`);
    setPad(null);
    // 2) speed caps at exactly 30 m/s (recipe ramp = +0.12 m/s per second)
    setPad({ axes: [0, -1], buttons: [] });
    step(60 * 170, 1 / 60);
    check('speed caps at 30 m/s', Math.abs(state.speed - 30) < 0.01, `speed=${state.speed.toFixed(2)}`);
    // 3) distance is monotonically increasing
    const d0 = state.distance;
    step(120, 1 / 60);
    check('distance monotonic', state.distance > d0, `dist ${d0.toFixed(0)}->${state.distance.toFixed(0)}`);
  }
};