// SPDX-License-Identifier: CC0-1.0
// Recipe 10 — Cinematic waypoint tour (executable port)
import { waypoints } from '../lib/ai.js';
import { dollyCamera, chaseCamera } from '../lib/camera.js';
import { machine } from '../lib/machine.js';

export default {
  setup(ctx) {
    const { camera, pawn, state, hud } = ctx;
    const route = [{ x: 0, z: 0 }, { x: 15, z: 10 }, { x: 0, z: 25 }];
    const guide = waypoints(pawn, route, { loop: false, speed: 5 });
    const follow = chaseCamera(camera, pawn);
    const intro = dollyCamera(camera, [12, 10, -12], [0, 1, 0], { duration: 4 });
    const tour = machine('intro', {
      intro: { enter() { hud.subtitle('Welcome to the valley'); } },
      moving: { enter() { follow.reset(); hud.subtitle('Follow the guide'); } },
      done: { enter() { hud.subtitle('Tour complete'); } }
    });

    ctx._guide = guide; ctx._intro = intro; ctx._tour = tour; ctx._follow = follow; ctx._route = route;

    window.__game = {
      update(dt) {
        if (tour.is('moving')) {
          guide.update(dt);
          if (guide.done) tour.go('done');
        }
        state.tour = tour.state;
        hud.score(guide.index, 'WAYPOINT');
      },
      camera(dt) {
        if (tour.is('intro')) {
          if (intro.update(dt)) tour.go('moving');
        } else {
          follow.update(dt);
        }
      },
      reset() {
        pawn.position.set(route[0].x, 0, route[0].z); pawn.rotation.set(0, Math.PI / 2, 0);
        tour.reset?.(); guide.reset?.(); follow.reset(); intro.reset?.();
        hud.subtitle(''); hud.score(0, 'WAYPOINT');
        state.tour = tour.state;
      }
    };
  },

  async checks(ctx, { check, near }) {
    const { state, pawn, step } = ctx;
    const tour = ctx._tour;
    // 1) intro lasts exactly four simulation seconds
    step(239, 1 / 60);
    check('intro holds at t=3.98s', tour.state === 'intro', `state=${tour.state}`);
    step(2, 1 / 60);
    check('intro completes at t=4s', tour.state === 'moving', `state=${tour.state}`);
    // 2) guide walks the pawn along the route to the final waypoint
    step(60 * 25, 1 / 60);
    check('tour exits into done', tour.state === 'done', `state=${tour.state}`);
    check('pawn reaches final waypoint', near(pawn.position.x, 0, 0.5) && near(pawn.position.z, 25, 0.5),
      `pawn=(${pawn.position.x.toFixed(1)},${pawn.position.z.toFixed(1)})`);
    // 3) manual stepping reproduces the same final state (determinism)
    ctx.reset();
    step(60 * 25, 1 / 60);
    check('deterministic replay reaches done', tour.state === 'done', 'replay');
  }
};
