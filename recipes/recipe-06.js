// SPDX-License-Identifier: CC0-1.0
// Recipe 06 — Boss encounter: rhythm guardian (executable port)
import { machine } from '../lib/machine.js';
import { shockwave } from '../lib/fx.js';

export default {
  setup(ctx) {
    const { scene, pawn, state, actions, time, hud } = ctx;
    const wave = shockwave(scene, { radius: 12 });
    Object.assign(state, { harmony: 0, beat: 0, matched: false, started: false });
    const encounter = machine('intro', {
      intro: { enter() { hud.toast('MATCH THE RHYTHM'); } },
      rhythm: { enter() { hud.subtitle('Press SPACE on each pulse'); } },
      complete: { enter() { hud.subtitle('Guardian awakened!'); } }
    });
    function scheduleIntro() { time.after(2, () => encounter.go('rhythm')); }
    scheduleIntro();

    ctx._encounter = encounter; ctx._wave = wave;

    window.__game = {
      update(dt) {
        if (encounter.is('rhythm') || !state.started) state.beat += dt;
        state.started = true;
        if (state.beat >= 1) { state.beat -= 1; wave.trigger(pawn.position); }
        if (encounter.is('rhythm') && actions.pressed('jump') && state.beat < 0.18 && !state.matched) {
          state.harmony++; state.matched = true;
        }
        if (state.beat >= 0.18) state.matched = false;
        if (state.harmony >= 8) encounter.go('complete');
        hud.bar('HARMONY', state.harmony, 8); wave.update(dt);
      },
      camera() {},              // retain the template orbit camera
      reset() {
        Object.assign(state, { harmony: 0, beat: 0, matched: false, started: false });
        pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
        encounter.reset?.(); wave.reset?.(); time.reset(); scheduleIntro();
        hud.bar('HARMONY', 0, 8);
      }
    };
  },

  async checks(ctx, { check }) {
    const { state, step, press } = ctx;
    const enc = ctx._encounter;
    // 1) intro schedule -> rhythm at t=2s
    step(121, 1 / 60);
    check('rhythm entered at t=2', enc.is('rhythm'), `state=${enc.state}`);

    // 2) deterministic on-beat triggers: force the window, one score per window.
    for (let i = 0; i < 8; i++) {
      state.beat = 0.05; press('Space', 0.02);       // edge lands inside the window -> scores
      state.beat = 0.05; press('Space', 0.02);       // SAME window -> matched latch blocks
      check('counted at most once per window', state.harmony === i + 1, `harmony=${state.harmony}`);
      if (state.harmony !== i + 1) break;            // stop early if a window glitched
      state.beat = 0.9; step(6, 1 / 60);             // pass the window -> matched resets
    }
    step(10, 1 / 60);
    check('eight matches complete the encounter', enc.state === 'complete', `state=${enc.state} harmony=${state.harmony}`);
    check('harmony == 8', state.harmony === 8, `harmony=${state.harmony}`);
  }
};