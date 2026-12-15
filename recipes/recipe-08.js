// SPDX-License-Identifier: CC0-1.0
// Recipe 08 — Animal companion adventure (executable port)
import { distanceXZ } from '../lib/math.js';
import { chase } from '../lib/ai.js';
import { chaseCamera } from '../lib/camera.js';

export default {
  setup(ctx) {
    const { scene, camera, pawn, state, actions, hud } = ctx;
    const friend = pawn.clone();
    friend.scale.setScalar(0.55);
    friend.position.set(4, 0, 35);            // companion ROOT on the ground
    scene.add(friend);
    const companion = chase(friend, pawn, { speed: 9, stopRadius: 2 });
    const view = chaseCamera(camera, pawn);

    ctx._friend = friend; ctx._companion = companion; ctx._view = view;

    window.__game = {
      update(dt) {
        pawn.rotation.y -= actions.axis('steer') * 2 * dt;
        const stepDist = actions.axis('throttle') * 6 * dt;
        pawn.position.x += Math.sin(pawn.rotation.y) * stepDist;
        pawn.position.z += Math.cos(pawn.rotation.y) * stepDist;
        friend.position.y = 0;                // keep grounded
        companion.update(dt);
        state.distance = distanceXZ(friend.position, pawn.position);
        hud.bar('FRIENDSHIP', 100 - Math.min(100, state.distance * 4));
      },
      camera(dt) { view.update(dt); },
      reset() {
        pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
        friend.position.set(4, 0, 35); friend.rotation.set(0, 0, 0);
        companion.reset?.(); view.reset?.();
        state.distance = distanceXZ(friend.position, pawn.position);
      }
    };
  },

  async checks(ctx, { check }) {
    const { state, step } = ctx;
    const start = state.distance;
    check('companion starts with a gap to close', start > 3.5, `dist=${start.toFixed(2)}`);
    step(240, 1 / 60);                        // ~4s of chasing
    check('companion closes toward the stop radius (~2m)', state.distance < 3.0, `dist=${state.distance.toFixed(2)}`);
    step(300, 1 / 60);
    check('separation converges to ~2m', Math.abs(state.distance - 2) < 0.4, `dist=${state.distance.toFixed(2)}`);
    check('companion stays grounded', ctx._friend.position.y === 0, `y=${ctx._friend.position.y}`);
  }
};