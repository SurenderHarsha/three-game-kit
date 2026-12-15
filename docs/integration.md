# Integration Guide

How the game shell, helper modules, and gameplay recipes fit together,
and how to write your own game against the exact runtime contract.

## 1. Runtime architecture

The kit is zero-build: one HTML entry point (the game shell), native
ES modules for helpers and gameplay, and an import map that resolves
the pinned external libraries from a CDN.

```
index.html (game shell)
  ├── import map  → three@0.187.0, three/addons/, three-mesh-bvh@0.10.1
  ├── lib/*.js    → reusable helper modules (relative imports)
  └── gameplay    → installed into the shell via window.__game
```

The shell owns: renderer, camera, input, loading/readiness, asset
loading, the render loop, and deterministic test hooks. Gameplay owns:
rules, movement, scoring, and per-game camera behavior.

## 2. HTML entry-point requirements

- Serve over HTTP (module imports and asset fetches fail on `file://`).
- The import map script must appear BEFORE the module scripts.
- Run it from the repository root, or keep every relative path valid
  when you move a copy (see `README.md` "Build your first game").

## 3. Import map and module resolution

```html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/",
    "three-mesh-bvh": "https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.10.1/build/index.module.js"
  }
}
</script>
```

All pins are exact versions. Do not use `@latest`/`@next` in a game.

## 4. Initialization sequence

1. The shell module creates the canvas, renderer, scene, camera, and
   the auto-wired runtime (`window.__*` hooks).
2. A gameplay module (or recipe) constructs its objects and installs
   `window.__game = { update, camera, reset }`.
3. The shell boots: `applyReset()` runs the gameplay `reset` and the
   camera `camera` hooks once, synchronizes the sky/light, and renders
   the first frame.
4. The render loop steps: input → `time.update(dt)` → `game.update(dt)`
   → `game.camera(dt)` → world sync → `hud.update(dt)` → render.

Simulation advances only when the shell is `__ready` and not `__fatal`
(see §11). Rendering continues while assets are still loading.

## 5. Runtime context: `ctx`

Recipes and demo modules receive a context object with the shell
internals. Each field is also exposed globally as `window.__<name>`:

| Field | Window hook | Type | Description |
|---|---|---|---|
| `THREE` | `__THREE` | namespace | The three.js module |
| `scene` | `__scene` | `THREE.Scene` | Active scene |
| `camera` | `__camera` | `THREE.PerspectiveCamera` | Active camera |
| `pawn` | `__pawn` | `THREE.Object3D` | Default player object (root at ground, y=0) |
| `state` | `__state` | object | Shared mutable game state; expose your gameplay values here for `__inspect()` |
| `actions` | `__actions` | actionMap | Input: `axis('throttle'|'steer')`, `pressed('jump')`, … |
| `time` | `__time` | timeline | `update(dt)`, `after`, `every`, `tween`, `now` (seconds) |
| `rng` | `__rng` | seeded RNG | `float`, `int`, `pick`, `chance`, `reset(seed)` |
| `hud` | `__hud` | createHUD | `speed`, `score`, `bar`, `toast`, `subtitle`, `reset` |
| `low` | `__low` | boolean | True on low-end devices (pre-first-frame heuristic) |
| `step` | `__step` | function | `step(n, dt)` — deterministic n frames of simulation |
| `reset` | `__reset` | function | Full deterministic reset (input, time, RNG, gameplay, camera) |
| `setPad` | `__setGamepad` | function | `setPad({axes, buttons})` — inject a synthetic gamepad for tests |
| `press` | — | function | `press(code, seconds)` — deterministic key tap (harness only) |

## 6. Gameplay interface: `window.__game`

The shell routes every frame and every reset through this object.
Any field may be omitted to keep the shell default:

```js
window.__game = {
  // Called every simulated frame with dt in SECONDS.
  update(dt) { /* gameplay only — never touch the camera here */ },

  // Called every simulated frame AND once at boot/reset with dt=0.
  camera(dt) { /* your camera controller; default is the orbit camera */ },

  // Called at boot and by __reset(). Restore spawn, state, timers, FX.
  reset() { /* restore the exact initial gameplay state */ }
};
```

`simulate()` calls `game.update(dt)` then `game.camera(dt)` then
`syncWorld()`. `applyReset()` calls `game.reset()` then `game.camera(0)`.

## 7. Recipe interface: `setup(ctx)` and `checks(ctx)`

A recipe module exports a default object:

```js
export default {
  setup(ctx) { /* build objects, install window.__game */ },
  checks(ctx, { check, near }) { /* acceptance assertions */ }
};
```

- `setup(ctx)` runs once, before the shell boot reset. It may use every
  field of `ctx` (§5).
- `checks(ctx, { check, near })` runs after a reset; it drives the game
  deterministically with `ctx.step` / `ctx.setPad` / `ctx.press` and
  records results: `check(name, boolean, detail)` and `near(a, b, eps)`.
- The acceptance suite (`scripts/run_recipes.py`) loads each recipe into
  a stamped shell page and requires every check to pass.

## 8. Frame update and simulation timing

- `dt` is in seconds, clamped to 0.05 (50 ms) per frame.
- The animation loop uses the browser clock; `__step(n, dt)` and
  `__tick(dt)` bypass the clock for deterministic testing.
- `time.now` is simulation time in seconds and is advanced by
  `simulate()` — it is deterministic under `__step`.

## 9. Camera ownership

- The shell default camera is `updateOrbitCamera` (drag orbit, wheel
  zoom, R reset), called through the `camera` slot.
- Your custom camera goes in `window.__game.camera(dt)` (or the
  `updateGameCamera(dt)` function if you edit the shell directly).
- Never drive the camera from inside `game.update(dt)` — the shell
  overwrites the pose on the same frame.
- After changing the pawn transform in `reset()`, call your camera
  controller's own reset (a smoothed controller needs it).

## 10. Input handling

`window.__actions` is an `actionMap` (lib/input.js) over three sources:
keyboard, touch joystick (wins while active), and gamepad.

Default bindings:

| Action | Keys | Gamepad buttons |
|---|---|---|
| forward | W / ArrowUp | 12 |
| reverse | S / ArrowDown | 13 |
| left | A / ArrowLeft | 14 |
| right | D / ArrowRight | 15 |
| jump | Space | 0 |
| action | E | 2 |
| boost | ShiftLeft/Right | 1 |
| confirm | Enter | 0 |
| pause | Escape | 9 |
| reset | R | 8 |

Axes (gamepad): `axes[0]` = steer, `axes[1]` = throttle (inverted:
forward is −1). Keyboard: `steer = right − left`,
`throttle = forward − reverse`.

Use `actions.axis(name)` (−1…1) for continuous input and
`actions.pressed(name)` / `actions.released(name)` for edges.

## 11. Loading and readiness states

- `window.__ready` — true once the shell is loaded and every required
  asset has finished; gameplay advances only then.
- `window.__fatal` — true after any fatal failure (WebGL context
  creation, required asset load); the overlay stays and simulation
  stops.
- `window.__assetsPending` — number of in-flight loads.
- A 12-second failsafe force-readies the page even if a script stalls.

## 12. Asset loading and error handling

```js
// Loads a GLB through the shell loader (meshopt/ktx2 aware).
// Returns the glTF on success, or null on failure.
const gltf = await window.__loadGLB('models/boat.glb', {
  required: true,          // failure marks __fatal
  parent: window.__scene,  // attach target
  name: 'boat',
  scale: 1,
  onLoad: (root, gltf) => { /* awaited; throw to fail the load */ },
  onError: (err) => {}
});

// Loads an equirect HDR texture (required failures are fatal).
const texture = await window.__loadHDR('env/studio.hdr', { required: false });
```

On any failure the loader detaches partial models, reports the error,
and (for required loads) sets `__fatal`.

## 13. Reset and resource cleanup

`window.__reset()` restores: input state, joystick/gamepad injection,
`time` (timers rescheduled by your code), seeded RNG, stats, HUD,
camera defaults, then runs your `game.reset()` and `game.camera(0)`.

A recipe reset must restore: the chosen spawn (position/rotation/scale),
recipe state fields, controller state (call the controller's own reset
after re-placing the pawn), fixed-step remainders, scheduled jobs,
temporary FX, seeded random streams, and dynamic objects.

## 14. Deterministic test hooks

| Hook | Effect |
|---|---|
| `__step(n, dt=1/60)` | Run exactly n simulation frames with fixed dt (pauses the live loop) |
| `__tick(dt)` | Run one simulation frame |
| `__pause` | `true`/`false` — stop/resume the live loop |
| `__reset()` | Full deterministic reset (§13) |
| `__inspect()` | JSON snapshot: state, ready, fatal, pending, cam/pawn pose, input source, renderer stats, sim time, RNG state |
| `__setGamepad(pad)` | Inject `{axes, buttons}` as the current gamepad (null clears) |

The render loop and the hooks are the only simulation entry points;
never call game functions directly from page scripts.

## 15. Minimal working gameplay example

```html
<script type="module">
  // After the shell has booted, take over gameplay:
  window.__game = {
    update(dt) {
      const s = window.__actions.axis('steer');
      window.__state.h -= s * 2 * dt;
      window.__pawn.rotation.y = window.__state.h;
      window.__pawn.position.x += Math.sin(window.__state.h) * 4 * dt;
    },
    camera() {},        // keep the shell orbit camera
    reset() {
      window.__pawn.position.set(0, 0, 40);
      window.__pawn.rotation.set(0, Math.PI / 2, 0);
    }
  };
  window.__reset();
</script>
```

Copy `templates/game-boilerplate.html`, append this module before
`</body>`, and refresh.

## 16. Common integration mistakes

- Driving the camera from `game.update(dt)` — the shell overwrites it
  the same frame. Use the `camera` slot.
- Forgetting the import map, or placing it after the module scripts.
- Opening the page via `file://` — module imports fail.
- Assuming `reset()` re-creates objects; restore state explicitly.
- Not resetting smoothed camera/controller state after moving the pawn.
- Mixing wall-clock and simulation time inside one game.
- Setting `required: true` for an asset that is allowed to fail.
- Changing pins in the template without updating `docs/engine-libraries.md`
  and `THIRD_PARTY.md`.
