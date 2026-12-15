# Three Game Kit — Game Recipes (canonical compositions)

Consume helpers from ./lib/*.js (see templates/game-boilerplate.html header + SKILL.md).
Every recipe assumes the boilerplate's window.__* hooks (__time/__rng/__actions/__hud/...).
Recipe order: harder games first; each lists WHICH helpers compose it plus glue code.

---
6. Acceptance numbers.
7. Asset and performance requirements.

The following recipes use original game concepts. Their snippets are gameplay kernels, not complete games or finished art direction.

## J.1 Shared recipe contract

For consistency, the examples below assume the Section K integration:

```js
const actions = window.__actions;
const hud = window.__hud;
const time = window.__time;
const random = window.__rng;
```

`scene`, `camera`, `pawn`, `state`, `THREE`, and `low` are existing template variables.

Composition contract (, hardened): keep `simulate()` as the ONLY simulation entry point. Implement gameplay in `updateGame(dt)`; install a custom camera by overriding `updateGameCamera(dt)` (the template default is `updateOrbitCamera(dt)`) — NEVER drive the camera from inside `updateGame()`, because `simulate()` calls the camera seam itself. Merge lib imports into the existing module imports — do NOT redeclare existing bindings (clamp/time/random/actions/hud already exist). Replace `resetGame()` to reset your own state.

Use the following imports as needed. A production game imports only its selected helpers.

```js
import { clamp, damp, distanceXZ } from './lib/math.js';
import { machine } from './lib/machine.js';
import { saveStore } from './lib/save.js';
import { fixedStep } from './lib/time.js';
import {
  chaseCamera, topDownCamera, dollyCamera, firstPersonCamera
} from './lib/camera.js';
import { terrain, scatter } from './lib/world.js';
import { water } from './lib/water.js';
import { particles, shockwave, trail } from './lib/fx.js';
import { chase, waypoints, boids } from './lib/ai.js';
import { menuState } from './lib/hud.js';
```

The recipe snippets deliberately expose their gameplay values on `state` so the existing `__inspect()` can observe them.

---

## Recipe 01 — Top-down tank-style obstacle arena

**Concept:** steer an armored crawler around an obstacle course, collecting energy gates.

**Compose:** `topDownCamera`, `actionMap`, `damp`, `shockwave`, `createHUD`.

```js
const view = topDownCamera(camera, pawn, { height: 30 });
const pulse = shockwave(scene);
const gate = new THREE.Vector3(10, 1.1, 20);
Object.assign(state, { score: 0, h: 0, v: 0, justCollected: 0 });
function updateGame(dt) {
  state.h -= actions.axis('steer') * 2.6 * dt;
  state.v = damp(state.v, actions.axis('throttle') * 8, 6, dt);
  pawn.rotation.y = state.h;
  pawn.position.x += Math.sin(state.h) * state.v * dt;
  pawn.position.z += Math.cos(state.h) * state.v * dt;
  // : one pickup per gate visit — recollect is blocked until the gate is
  // relocated AND the 0.5s lockout expires (no same-frame double score).
  if (distanceXZ(pawn.position, gate) < 2 && time.now > state.justCollected) {
    pulse.trigger(gate); gate.x = random.float(-20, 20); gate.z = random.float(-20, 20);
    state.justCollected = time.now + 0.5;
    hud.score(++state.score);
  }
  pulse.update(dt); hud.speed(state.v);
}
function updateGameCamera(dt) { view.update(dt); }              // : camera lives HERE
function resetGame() {
  Object.assign(state, { score: 0, h: 0, v: 0, justCollected: 0 });
  pawn.position.set(0, 1.1, 40); pawn.rotation.set(0, 0, 0);
  gate.set(10, 1.1, 20); pulse.reset?.(); view.reset?.();
  hud.score(0);
}
```

**Acceptance:** forward speed approaches 8 m/s; right steering reduces heading; entering a gate increments score exactly once before relocation.

Production adds visible gate geometry sharing `gate` coordinates and authored obstacle collision.

---

## Recipe 02 — Three-lane auto-runner

**Compose:** `chaseCamera`, `actionMap`, `damp`, `trail`, `createHUD`.

For a +Z-forward camera, movement toward the player's screen-right corresponds to decreasing world X.

```js
const view = chaseCamera(camera, pawn, { height: 4 });
const streak = trail(scene, pawn);
Object.assign(state, { lane: 0, distance: 0, speed: 12, laneLock: 0 });
pawn.rotation.y = 0;
function updateGame(dt) {
  // -02: analog threshold lane changes with lockout — a held input cannot
  // ratchet multiple lanes; the mapping keeps lane in exactly [-1,0,1].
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
}
function updateGameCamera(dt) { view.update(dt); }               //
function resetGame() {
  Object.assign(state, { lane: 0, distance: 0, speed: 12, laneLock: 0 });
  pawn.position.set(0, 0, 40); pawn.rotation.set(0, 0, 0);
  streak.reset?.(); view.reset?.();
  hud.score(0, 'METERS');
}
```

**Acceptance:** lane range is exactly `[-1,1]`; maximum speed is 30 m/s; distance is monotonically increasing.

---

## Recipe 03 — Chase-camera vehicle

**Compose:** `chaseCamera`, `actionMap`, `damp`, `particles`, `createHUD`.

```js
const view = chaseCamera(camera, pawn, { distance: 10, height: 3.5 });
const dust = particles(scene, { color: 0xc3a77a, speed: 1.5 });
Object.assign(state, { h: 0, v: 0 });
function updateGame(dt) {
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
}
function updateGameCamera(dt) { view.update(dt); }               //
function resetGame() {
  Object.assign(state, { h: 0, v: 0 });
  pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
  view.reset?.(); dust.dispose?.();
  hud.speed(0);
}
```

**Acceptance:** maximum forward speed 26 m/s; minimum reverse speed −8 m/s; D turns screen-right from the default chase view.

---

## Recipe 04 — Marshmallow platformer

**Compose:** `fixedStep`, `actionMap`, `chaseCamera`, `shockwave`.

```js
const view = chaseCamera(camera, pawn, { distance: 7 });
const landing = shockwave(scene, { radius: 2 });
Object.assign(state, { vy: 0, grounded: true, jumpQueued: false });
const physics = fixedStep(dt => {
  if (state.jumpQueued && state.grounded) state.vy = 9;
  state.jumpQueued = false;
  state.vy -= 23 * dt;
  pawn.position.y += state.vy * dt;
  pawn.position.x -= actions.axis('steer') * 6 * dt;
  const grounded = pawn.position.y <= 0;   // feet at y=0 ( ground-root contract)
  if (grounded && !state.grounded) landing.trigger(new THREE.Vector3(pawn.position.x, 0, pawn.position.z));
  if (grounded) { pawn.position.y = 0; state.vy = 0; }  // feet on ground ( ground-root contract)
  state.grounded = grounded;
});
function updateGame(dt) { state.jumpQueued ||= actions.pressed('jump'); physics.update(dt); landing.update(dt); }
function updateGameCamera(dt) { view.update(dt); }               //  (replacement code, not a note)
function resetGame() {
  Object.assign(state, { vy: 0, grounded: true, jumpQueued: false });
  pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
  physics.reset(); landing.reset?.(); view.reset?.();
}
```

**Acceptance:** stationary jump reaches approximately 1.7 m above the standing position; no double jump; landing returns the pawn FEET to `y=0` (ground-root contract, -04).

Replace the flat floor check with platform queries for the full game.

---

## Recipe 05 — Collectible clicker

**Compose:** `saveStore`, `timeline`, `actionMap`, `particles`, `createHUD`.

```js
const save = saveStore('cloud-clicker', { coins: 0 });
const glitter = particles(scene, { color: 0xffd744 });
state.coins = save.data.coins;
let cancelScale = null;
function collect() {
  state.coins++;
  save.patch({ coins: state.coins });
  hud.score(state.coins, 'COINS');
  glitter.emit(pawn.position, 12);
  cancelScale?.();
  pawn.scale.setScalar(1.18);
  cancelScale = time.tween(pawn.scale, { x: 1, y: 1, z: 1 }, 0.2);
}
// -05: pointer activates are QUEUED through the simulation (deterministic
// stepping) and drags (orbiting) are excluded from clicks via a move distance.
let clickQueue = 0, downX = 0, downY = 0;
canvas.addEventListener('pointerdown', e => { downX = e.clientX; downY = e.clientY; clickQueue = time.now + 0.25; });
canvas.addEventListener('pointermove', e => {
  if (clickQueue && Math.hypot(e.clientX - downX, e.clientY - downY) > 8) clickQueue = 0;
});
function updateGame(dt) {
  if (actions.pressed('action') || (clickQueue && clickQueue <= time.now)) collect();
  clickQueue = 0;
  glitter.update(dt);
}
function resetGame() {
  save.patch({ coins: state.coins });          // persist first
  Object.assign(state, { coins: save.data.coins });
  pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
  pawn.scale.setScalar(1);
  clickQueue = 0;
  hud.score(state.coins, 'COINS');
}
```

**Acceptance:** each activation adds exactly one coin; a reload restores coins when storage is available.

Retain the template camera for this recipe, or position a stationary camera explicitly.

---

## Recipe 06 — Boss encounter: rhythm guardian

**Concept:** an original giant musical guardian challenges the player to match its rhythm patterns.

**Compose:** `machine`, `timeline`, `actionMap`, `shockwave`, `createHUD`.

```js
const wave = shockwave(scene, { radius: 12 });
Object.assign(state, { harmony: 0, beat: 0, matched: false });
const encounter = machine('intro', {
  intro: { enter() { hud.toast('MATCH THE RHYTHM'); } },
  rhythm: { enter() { hud.subtitle('Press SPACE on each pulse'); } },
  complete: { enter() { hud.subtitle('Guardian awakened!'); } }
});
// -06: scheduling is a reset-able function; the FIRST beat fires at t=0 so
// the pattern is visible immediately, not after an invisible 1s wait.
function scheduleIntro() { time.after(2, () => encounter.go('rhythm')); }
scheduleIntro();
function updateGame(dt) {
  if (encounter.is('rhythm') || !state.started) state.beat += dt;
  state.started = true;
  if (state.beat >= 1) { state.beat -= 1; wave.trigger(pawn.position); }
  if (encounter.is('rhythm') && actions.pressed('jump') && state.beat < 0.18 && !state.matched) { state.harmony++; state.matched = true; }
  if (state.beat >= 0.18) state.matched = false;
  if (state.harmony >= 8) encounter.go('complete');
  hud.bar('HARMONY', state.harmony, 8); wave.update(dt);
}
function resetGame() {
  Object.assign(state, { harmony: 0, beat: 0, matched: false, started: false });
  pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
  encounter.reset?.(); wave.reset?.(); time.reset(); scheduleIntro();  // reschedule (-06)
  hud.bar('HARMONY', 0, 8);
}
```

**Acceptance:** eight successful matches finish the encounter; repeated presses in one timing window cannot score multiple times.

Retain the template orbit camera or supply a cinematic view.

---

## Recipe 07 — Island boat exploration

**Compose:** `water`, `terrain`, `scatter`, `chaseCamera`, `trail`.

```js
const sea = water(scene, { low, y: 0 });
const island = terrain(scene, { base: -4, amplitude: 16, seed: 9 });
const trees = scatter(scene, { height: island.height, minY: 1, seed: 9 });
const wake = trail(scene, pawn, { color: 0xc8f4ff });
const view = chaseCamera(camera, pawn);
const SPAWN = { x: 0, z: 40 };                       // -07: deterministic water spawn
Object.assign(state, { h: 0, v: 0 });
function updateGame(dt) {
  state.h -= actions.axis('steer') * 1.4 * dt;
  state.v = damp(state.v, actions.axis('throttle') * 14, 1.8, dt);
  const x = pawn.position.x + Math.sin(state.h) * state.v * dt;
  const z = pawn.position.z + Math.cos(state.h) * state.v * dt;
  if (island.contains(x, z) && island.height(x, z) < -0.3) pawn.position.set(x, 0.2, z);
  pawn.rotation.y = state.h;
  sea.update(dt); wake.update(dt, Math.abs(state.v) > 1);
  hud.speed(state.v);
}
function updateGameCamera(dt) { view.update(dt); }               //
function resetGame() {
  Object.assign(state, { h: 0, v: 0 });
  // waterline pivot: the pawn ROOT at y=0 is the waterline — keel sits on the
  // surface, the hull mesh rides as a CHILD above it (-07).
  pawn.position.set(SPAWN.x, 0, SPAWN.z); pawn.rotation.set(0, 0, 0);
  view.reset?.(); wake.reset?.(); sea.reset?.();
  hud.speed(0);
}
```

**Acceptance (deterministic for seed 9):** `island.height(0, 40) < -0.3`, so the boat spawns on open water, remains outside positive-elevation terrain, and shoreline scatter appears only above `y=1`.

---

## Recipe 08 — Animal companion adventure

**Compose:** `chase`, `chaseCamera`, `distanceXZ`, `actionMap`, `createHUD`.

```js
const friend = pawn.clone();
friend.scale.setScalar(0.55);
friend.position.set(4, 0, 35);        // -08: companion ROOT on the ground (y=0); mesh rides as a child
scene.add(friend);
const companion = chase(friend, pawn, { speed: 9, stopRadius: 2 });
const view = chaseCamera(camera, pawn);
function updateGame(dt) {
  pawn.rotation.y -= actions.axis('steer') * 2 * dt;
  const step = actions.axis('throttle') * 6 * dt;
  pawn.position.x += Math.sin(pawn.rotation.y) * step;
  pawn.position.z += Math.cos(pawn.rotation.y) * step;
  friend.position.y = 0;              // keep the companion grounded (root contract)
  companion.update(dt);
  state.distance = distanceXZ(friend.position, pawn.position);
  hud.bar('FRIENDSHIP', 100 - Math.min(100, state.distance * 4));
}
function updateGameCamera(dt) { view.update(dt); }               //
function resetGame() {
  pawn.position.set(0, 0, 40); pawn.rotation.set(0, Math.PI / 2, 0);
  friend.position.set(4, 0, 35); friend.rotation.set(0, 0, 0);
  companion.reset?.(); view.reset?.();
  state.distance = distanceXZ(friend.position, pawn.position);
  hud.bar('FRIENDSHIP', 100 - Math.min(100, state.distance * 4));
}
```

**Acceptance:** companion closes a 20 m gap; stationary separation converges toward 2 m; follower never depends on the camera controller.

---

## Recipe 09 — Aerial flock sanctuary

**Compose:** `boids`, `rng`, `topDownCamera`, `createHUD`.

```js
const BIRD_SEED = 1234;                             // fixed seed => deterministic replays
const birds = [];
function scatterBirds() {                           // -09: reset-able seeded placement
  random.reset(BIRD_SEED);
  for (let i = 0; i < (low ? 16 : 48); i++) {
    let bird = birds[i];
    if (!bird) { bird = pawn.clone(); scene.add(bird); birds.push(bird); }
    bird.scale.setScalar(0.25);
    bird.position.set(random.float(-8, 8), random.float(3, 6), random.float(-8, 8));
  }
}
scatterBirds();
pawn.position.set(0, 0, 0);
const flock = boids(birds, { center: pawn.position, returnRadius: 14 });
const view = topDownCamera(camera, pawn, { height: 36 });
function updateGame(dt) {
  flock.update(dt);
  hud.score(flock.count, 'BIRDS');
}
function updateGameCamera(dt) { view.update(dt); }               //
function resetGame() {
  pawn.position.set(0, 0, 0); pawn.rotation.set(0, Math.PI / 2, 0);
  scatterBirds();                                  // restore seeded placement + center
  flock.reset?.(); view.reset?.();
  hud.score(flock.count, 'BIRDS');
}
```

**Acceptance:** flock count equals the requested low/high count; velocities do not exceed 4 m/s; identical seeds and fixed updates reproduce positions.

---

## Recipe 10 — Cinematic waypoint tour

**Compose:** `dollyCamera`, `waypoints`, `chaseCamera`, `machine`, `createHUD`.

```js
const route = [{ x: 0, z: 0 }, { x: 15, z: 10 }, { x: 0, z: 25 }];
const guide = waypoints(pawn, route, { loop: false, speed: 5 });
const follow = chaseCamera(camera, pawn);
const intro = dollyCamera(camera, [12, 10, -12], [0, 1, 0], { duration: 4 });
const tour = machine('intro', {
  intro: { enter() { hud.subtitle('Welcome to the valley'); } },
  moving: { enter() { follow.reset(); hud.subtitle('Follow the guide'); } },
  done: { enter() { hud.subtitle('Tour complete'); } }
});
function updateGame(dt) {
  if (tour.is('moving')) {
    guide.update(dt);
    if (guide.done) tour.go('done');
  }
  state.tour = tour.state;
  hud.score(guide.index, 'WAYPOINT');
}
// /-10: ALL camera work lives in the camera seam — the dolly runs the
// intro, and only when it finishes does the guide-driven follow take over.
function updateGameCamera(dt) {
  if (tour.is('intro')) {
    if (intro.update(dt)) tour.go('moving');
  } else {
    follow.update(dt);
  }
}
function resetGame() {
  pawn.position.set(route[0].x, 0, route[0].z); pawn.rotation.set(0, Math.PI / 2, 0);
  tour.reset?.(); guide.reset?.(); follow.reset(); intro.reset?.();
  hud.subtitle(''); hud.score(0, 'WAYPOINT');
  state.tour = tour.state;
}
```

**Acceptance:** intro lasts four simulation seconds; final waypoint exits into `done`; manual stepping reaches the same state as fixed-duration simulation.

### Recipe reset requirement ()

Every recipe above ships an explicit `resetGame()` — a cold boot and a later `__reset` must reach the SAME intended initial gameplay state (except explicitly persistent progress such as saved coins).

**Insertion order:** place the recipe's initializers (pawn spawn, `Object.assign(state, …)`, helper construction, schedules) BEFORE the template's boot-time call to `resetGame()`, so the boot sequence

```js
resetGame();          // recipe reset: pawn spawn, state, controllers, FX, schedules
updateGameCamera(0);  // re-initialize the (possibly smoothed) camera controller
syncWorld();          // lockstep sky/light/environment
render();             // correct first frame, even paused
```

produces the recipe's intended start pose. The template performs exactly this sequence at boot and in `__reset`. Recipe `resetGame()` must restore: the chosen pawn spawn (position/rotation/scale), recipe state fields, controller state (call `view.reset()/companion.reset()/…` after re-placing the pawn — a smoothed controller's interpolation restart requires its own reset, not just `update(0)`), fixed-step remainders (`physics.reset()`), scheduled jobs (`time.reset()` then re-schedule), temporary FX, seeded random streams (`random.reset(seed)`), and dynamic objects/pool entries.

Do not assume the template's default vehicle reset is correct for every recipe.

---
