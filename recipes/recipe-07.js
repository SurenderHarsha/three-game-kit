// SPDX-License-Identifier: CC0-1.0
// Recipe 07 — Island boat exploration (executable port)
import { damp } from '../lib/math.js';
import { water } from '../lib/water.js';
import { terrain, scatter } from '../lib/world.js';
import { trail } from '../lib/fx.js';
import { chaseCamera } from '../lib/camera.js';

export default {
  setup(ctx) {
    const { scene, camera, pawn, state, actions, hud, low } = ctx;
    const sea = water(scene, { low, y: 0 });
    const island = terrain(scene, { base: -4, amplitude: 16, seed: 9 });
    const trees = scatter(scene, { height: island.height, minY: 1, seed: 9 });
    const wake = trail(scene, pawn, { color: 0xc8f4ff });
    const view = chaseCamera(camera, pawn);
    // Deterministic water spawn (-07): scan the seeded heightfield for the
    // first open-water patch (height < -0.3) so this composition boots right.
    let SPAWN = { x: 0, z: 40 };
    outer:
    for (let z = 0; z < 80; z += 2) {
      for (let x = -24; x <= 24; x += 2) {
        if (island.height(x, z) < -0.3) { SPAWN = { x, z }; break outer; }
      }
    }
    Object.assign(state, { h: 0, v: 0 });

    ctx._water = sea; ctx._island = island; ctx._trees = trees; ctx._view = view; ctx._spawn = SPAWN;

    window.__game = {
      update(dt) {
        state.h -= actions.axis('steer') * 1.4 * dt;
        state.v = damp(state.v, actions.axis('throttle') * 14, 1.8, dt);
        const x = pawn.position.x + Math.sin(state.h) * state.v * dt;
        const z = pawn.position.z + Math.cos(state.h) * state.v * dt;
        if (island.contains(x, z) && island.height(x, z) < -0.3) pawn.position.set(x, 0.2, z);
        pawn.rotation.y = state.h;
        sea.update(dt); wake.update(dt, Math.abs(state.v) > 1);
        hud.speed(state.v);
      },
      camera(dt) { view.update(dt); },
      reset() {
        Object.assign(state, { h: 0, v: 0 });
        pawn.position.set(SPAWN.x, 0, SPAWN.z); pawn.rotation.set(0, 0, 0);
        view.reset?.(); wake.reset?.(); sea.reset?.();
        hud.speed(0);
      }
    };
  },

  async checks(ctx, { check }) {
    const { state, pawn, step, setPad } = ctx;
    const island = ctx._island;
    // 1) deterministic spawn on open water (seed 9)
    check('spawn on open water', island.height(ctx._spawn.x, ctx._spawn.z) < -0.3,
      `h(0,40)=${island.height(0, 40).toFixed(2)}`);
    // 2) terrain is a real, finite heightfield along a diagonal
    let range = 0, ok = true;
    const ys = [];
    for (let i = -8; i <= 8; i++) { const y = island.height(i, i); if (!Number.isFinite(y)) ok = false; ys.push(y); }
    range = Math.max(...ys) - Math.min(...ys);
    check('diagonal terrain finite + non-flat', ok && range > 0.5, `range=${range.toFixed(2)}`);
    // 3) trees placed above y=1 shoreline
    const treeMeshes = ctx._trees.meshes || ctx._trees;
    const count = ctx._trees.count != null ? ctx._trees.count : 0;
    check('scatter created trees', (count > 0), `count=${count}`);
    // 4) throttle moves the boat forward on the water and stays water-bound
    setPad({ axes: [0, -1], buttons: [] });
    step(180, 1 / 60);
    check('boat advances', pawn.position.z > ctx._spawn.z + 4, `z=${pawn.position.z.toFixed(1)}`);
    check('boat stays on waterline', pawn.position.y <= 0.25, `y=${pawn.position.y.toFixed(3)}`);
  }
};