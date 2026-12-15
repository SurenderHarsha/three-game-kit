// SPDX-License-Identifier: CC0-1.0
// Recipe 03 — Chase-camera vehicle (executable port)
import { damp } from '../lib/math.js';
import { chaseCamera } from '../lib/camera.js';
import { particles } from '../lib/fx.js';

export default {
  setup(ctx) {
    const { scene, camera, pawn, state, actions, hud } = ctx;
    const view = chaseCamera(camera, pawn, { distance: 10, height: 3.5 });
    const dust = particles(scene, { color: 0xc3a77a, speed: 1.5 });
    Object.assign(state, { h: 0, v: 0 });

    ctx._dust = dust; ctx._view = view;

    window.__game = {
      update(dt) {
        const throttle = actions.axis('throttle');
        const steer = actions.axis('steer');
        state.v = damp(state.v, throttle * (throttle < 0 ? 8 : 26), 2.5, dt);
        state.h -= steer * (0.4 + Math.abs(state.v) / 18) * dt;
        pawn.rotation.y = state.h;
        pawn.position.x += Math.sin(state.h) * state.v * dt;
        pawn.position.z += Math.cos(state.h) * state.v * dt;
        dust.stream(pawn.position, Math.abs(state.v) * 2, dt);
        dust.update(dt);
        hud.speed(state.v);
      },
      camera(dt) { view.update(dt); },
      reset() {
        Object.assign(state, { h: 0, v: 0 });
        pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
        view.reset?.(); dust.dispose?.();
        hud.speed(0);
      }
    };
  },

  async checks(ctx, { check, near }) {
    const { state, step, setPad } = ctx;
    // 1) forward -> ~26 m/s
    setPad({ axes: [0, -1], buttons: [] });
    step(600, 1 / 60);
    check('forward speed ~26 m/s', near(state.v, 26, 0.5), `v=${state.v.toFixed(2)}`);
    // 2) reverse -> ~-8 m/s
    setPad({ axes: [0, 1], buttons: [] });
    step(600, 1 / 60);
    check('reverse speed ~-8 m/s', near(state.v, -8, 0.5), `v=${state.v.toFixed(2)}`);
    // 3) D (steer +1) turns the bow screen-right => heading decreases
    setPad({ axes: [1, -0.5], buttons: [] });
    const h0 = state.h;
    step(30, 1 / 60);
    check('D turns screen-right (h decreases)', state.h < h0, `h ${h0.toFixed(3)}->${state.h.toFixed(3)}`);
  }
};