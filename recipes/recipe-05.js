// SPDX-License-Identifier: CC0-1.0
// Recipe 05 — Collectible clicker (executable port)
import { saveStore } from '../lib/save.js';
import { particles } from '../lib/fx.js';

export default {
  setup(ctx) {
    const { scene, pawn, state, actions, time, hud } = ctx;
    const save = saveStore('cloud-clicker', { coins: 0 });
    const glitter = particles(scene, { color: 0xffd744 });
    state.coins = save.data.coins;
    let cancelScale = null;
    let clickQueue = 0;

    function collect() {
      state.coins++;
      save.patch({ coins: state.coins });
      hud.score(state.coins, 'COINS');
      glitter.emit(pawn.position, 12);
      cancelScale?.();
      pawn.scale.setScalar(1.18);
      cancelScale = time.tween(pawn.scale, { x: 1, y: 1, z: 1 }, 0.2);
    }

    ctx._save = save; ctx._collect = collect;

    window.__game = {
      update(dt) {
        if (actions.pressed('action') || (clickQueue && clickQueue <= time.now)) collect();
        clickQueue = 0;
        glitter.update(dt);
      },
      camera() {},              // retain the template orbit camera
      reset() {
        state.coins = save.data.coins;
        pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
        pawn.scale.setScalar(1);
        clickQueue = 0;
        hud.score(state.coins, 'COINS');
      }
    };
  },

  async checks(ctx, { check }) {
    const { state, press } = ctx;
    // 1) one activation => exactly one coin
    const s0 = state.coins;
    press('KeyE', 0.1);
    step10();
    check('activation adds exactly one coin', state.coins === s0 + 1, `coins ${s0}->${state.coins}`);
    // held activation cannot ratchet more coins
    const s1 = state.coins;
    press('KeyE', 0.3);
    step10();
    check('no ratchet from held input', state.coins === s1 + 1, `coins=${state.coins}`);
    // 2) a fresh store on the same key restores the saved coins
    const { saveStore } = await import('../lib/save.js');
    const reload = saveStore('cloud-clicker', { coins: 0 });
    check('reload restores coins', reload.data.coins === state.coins, `saved=${state.coins} restored=${reload.data.coins}`);
    function step10() { window.__step(10, 1 / 60); }
  }
};