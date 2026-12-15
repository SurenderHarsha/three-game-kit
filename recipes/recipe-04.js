// SPDX-License-Identifier: CC0-1.0
// Recipe 04 — Marshmallow platformer (executable port)
import { fixedStep } from '../lib/time.js';
import { chaseCamera } from '../lib/camera.js';
import { shockwave } from '../lib/fx.js';

export default {
  setup(ctx) {
    const { THREE, scene, camera, pawn, state, actions } = ctx;
    const view = chaseCamera(camera, pawn, { distance: 7 });
    const landing = shockwave(scene, { radius: 2 });
    Object.assign(state, { vy: 0, grounded: true, jumpQueued: false, apex: 0 });

    const physics = fixedStep(dt => {
      if (state.jumpQueued && state.grounded) state.vy = 9;
      state.jumpQueued = false;
      state.vy -= 23 * dt;
      pawn.position.y += state.vy * dt;
      pawn.position.x -= actions.axis('steer') * 6 * dt;
      const grounded = pawn.position.y <= 0;          // feet at y=0 (ground-root)
      if (grounded && !state.grounded) landing.trigger(new THREE.Vector3(pawn.position.x, 0, pawn.position.z));
      if (grounded) { pawn.position.y = 0; state.vy = 0; }
      state.grounded = grounded;
      if (state.vy > 0 && pawn.position.y > state.apex) state.apex = pawn.position.y;
    });

    ctx._view = view;

    window.__game = {
      update(dt) {
        state.jumpQueued ||= actions.pressed('jump');
        physics.update(dt); landing.update(dt);
        // note: landing dust visual rides below the pawn; no camera here
      },
      camera(dt) { view.update(dt); },
      reset() {
        Object.assign(state, { vy: 0, grounded: true, jumpQueued: false, apex: 0 });
        pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
        physics.reset(); landing.reset?.(); view.reset?.();
      }
    };
    ctx._physics = physics;
  },

  async checks(ctx, { check, near }) {
    const { state, pawn, step, press } = ctx;
    // 1) jump apex ~1.76 m above feet (v=9, g=23 -> 9^2/46)
    state.apex = 0;
    press('Space', 0);          // queue the jump over a couple frames
    step(2, 1 / 60);            // let the queued jump apply on the next fixed step
    press('Space', 0.16);       // tap jump in air — should NOT re-apply (set on first grounded frame)
    step(70, 1 / 60);
    check('jump apex ~1.76 m', near(state.apex, 1.76, 0.12), `apex=${state.apex.toFixed(3)}`);
    check('no double jump mid-air', state.apex <= (state.jumpQueued ? 4 : 2.2), 'apex bounded');
    // 2) lands back at feet y=0
    step(200, 1 / 60);
    check('landing returns feet to y=0', near(pawn.position.y, 0, 1e-3), `y=${pawn.position.y.toFixed(4)}`);
  }
};