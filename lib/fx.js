// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — fx.js kit helper
// Import via import map: 'lib/fx.js' -> './lib/fx.js'
import * as THREE from 'three';
import { rng } from './random.js';
import { clamp } from './math.js';

// const sparks = particles(scene)
export function particles(scene, {
  capacity = 512,
  color = 0xffcf70,
  size = 0.18,
  life = 0.8,
  speed = 4,
  gravity = -5,
  spread = 1,
  seed = 1,
  opacity = 0.9,
  additive = false
} = {}) {
  if (!Number.isInteger(capacity) || capacity < 1 || !(life > 0)) {
    throw new RangeError('particles: invalid capacity or lifetime');
  }

  const random = rng(seed);
  const positions = new Float32Array(capacity * 3);
  const velocities = new Float32Array(capacity * 3);
  const remaining = new Float32Array(capacity);

  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(positions, 3);

  attribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', attribute);
  geometry.setDrawRange(0, 0);

  const material = new THREE.PointsMaterial({
    color,
    size,
    opacity,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  let count = 0;
  let carry = 0;

  // sparks.emit(pawn.position, 20)
  function emit(position, amount = 12, direction = null) {
    const before = count;

    for (let i = 0; i < Math.floor(amount) && count < capacity; i++) {
      const j = count * 3;

      positions[j] = position.x;
      positions[j + 1] = position.y;
      positions[j + 2] = position.z;

      velocities[j] =
        ((direction?.x ?? 0) + random.float(-spread, spread)) * speed;

      velocities[j + 1] =
        ((direction?.y ?? 0.8) + random.float(-spread, spread)) * speed;

      velocities[j + 2] =
        ((direction?.z ?? 0) + random.float(-spread, spread)) * speed;

      remaining[count] = life * random.float(0.65, 1);
      count++;
    }

    geometry.setDrawRange(0, count);
    attribute.needsUpdate = true;

    return count - before;
  }

  // sparks.stream(pawn.position, 30, dt)
  function stream(position, rate, dt, direction = null) {
    carry += Math.max(0, rate) * dt;
    const n = Math.floor(carry);
    carry -= n;

    return n > 0 ? emit(position, n, direction) : 0;
  }

  function remove(index) {
    count--;

    if (index === count) return;

    remaining[index] = remaining[count];

    for (let axis = 0; axis < 3; axis++) {
      positions[index * 3 + axis] = positions[count * 3 + axis];
      velocities[index * 3 + axis] = velocities[count * 3 + axis];
    }
  }

  function update(dt) {
    for (let i = count - 1; i >= 0; i--) {
      remaining[i] -= dt;

      if (remaining[i] <= 0) {
        remove(i);
        continue;
      }

      const j = i * 3;

      velocities[j + 1] += gravity * dt;

      positions[j] += velocities[j] * dt;
      positions[j + 1] += velocities[j + 1] * dt;
      positions[j + 2] += velocities[j + 2] * dt;
    }

    geometry.setDrawRange(0, count);
    attribute.needsUpdate = true;
  }

  function reset() {
    count = 0;
    carry = 0;
    random.reset();
    geometry.setDrawRange(0, 0);
  }

  function dispose() {
    points.removeFromParent();
    geometry.dispose();
    material.dispose();
  }

  return {
    points, emit, stream, update, reset, dispose,
    get count() { return count; }
  };
}

// const ribbon = trail(scene, pawn)
export function trail(scene, target, {
  capacity = 48,
  interval = 0.025,
  life = 1.2,
  color = 0x8edfff,
  opacity = 0.8
} = {}) {
  if (!Number.isInteger(capacity) || capacity < 2 || !(interval > 0)) {
    throw new RangeError('trail: invalid configuration');
  }

  const positions = new Float32Array(capacity * 3);
  const ages = new Float32Array(capacity);

  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(positions, 3);
  attribute.setUsage(THREE.DynamicDrawUsage);

  geometry.setAttribute('position', attribute);
  geometry.setDrawRange(0, 0);

  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false
  });

  const line = new THREE.Line(geometry, material);
  line.frustumCulled = false;
  scene.add(line);

  const position = new THREE.Vector3();

  let count = 0;
  let elapsed = 0;
  let lastSample = -1;                       // sim-time of the last sampled point

  function update(dt, enabled = true) {
    elapsed += dt;

    for (let i = 0; i < count; i++) ages[i] += dt;

    while (count > 0 && ages[count - 1] >= life) count--;

    if (enabled && (elapsed >= interval || count === 0)) {
      // S-fix: a pause between samples (game paused, trail disabled) must not
      // draw a long streaking segment across the gap — clear before sampling.
      if (count > 0 && lastSample >= 0 && pausedBetween() > 0.25) count = 0;
      lastSample = elapsed;
      elapsed %= interval;

      target.getWorldPosition(position);

      const keep = Math.min(count, capacity - 1);

      positions.copyWithin(3, 0, keep * 3);
      ages.copyWithin(1, 0, keep);

      position.toArray(positions, 0);
      ages[0] = 0;
      count = keep + 1;
    }

    geometry.setDrawRange(0, count);
    attribute.needsUpdate = true;
  }

  function pausedBetween() {
    return elapsed - lastSample;
  }

  function reset() {
    count = 0;
    elapsed = 0;
    geometry.setDrawRange(0, 0);
  }

  function dispose() {
    line.removeFromParent();
    geometry.dispose();
    material.dispose();
  }

  return { line, update, reset, dispose };
}

// const wave = shockwave(scene)
export function shockwave(scene, {
  color = 0x8deaff,
  duration = 0.65,
  radius = 8,
  opacity = 0.8
} = {}) {
  const geometry = new THREE.RingGeometry(0.87, 1, 48);

  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  scene.add(mesh);

  let age = 0;

  function trigger(position) {
    mesh.position.copy(position);
    mesh.position.y += 0.03;
    mesh.scale.setScalar(0.01);
    mesh.visible = true;
    material.opacity = opacity;
    age = 0;
  }

  function update(dt) {
    if (!mesh.visible) return;

    age += dt;
    const t = duration > 0 ? clamp(age / duration) : 1;

    mesh.scale.setScalar(Math.max(0.01, radius * (1 - (1 - t) ** 2)));
    material.opacity = opacity * (1 - t);

    if (t >= 1) mesh.visible = false;
  }

  function reset() {
    mesh.visible = false;
    age = 0;
  }

  function dispose() {
    mesh.removeFromParent();
    geometry.dispose();
    material.dispose();
  }

  return { mesh, trigger, update, reset, dispose };
}

// const marker = billboard(scene, texture)
export function billboard(scene, texture = null, {
  width = 1,
  height = 1,
  color = 0xffffff,
  opacity = 1,
  depthTest = true
} = {}) {
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    opacity,
    transparent: true,
    depthTest,
    depthWrite: false
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, height, 1);
  scene.add(sprite);

  return {
    sprite,
    dispose() {
      sprite.removeFromParent();
      material.dispose();
    }
  };
}

// const flash = screenFlash()
export function screenFlash({
  parent = globalThis.document?.body,
  color = '#ffffff',
  duration = 0.2,
  opacity = 0.5
} = {}) {
  const element = parent?.ownerDocument?.createElement('div') ?? null;

  if (element) {
    Object.assign(element.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      background: color,
      opacity: '0',
      zIndex: '7'
    });

    parent.appendChild(element);
  }

  let age = duration;
  let value = 0;

  function paint() {
    if (element) element.style.opacity = String(value);
  }

  function trigger() {
    age = 0;
    value = opacity;
    paint();
  }

  function update(dt) {
    age += dt;
    value = duration > 0 ? opacity * (1 - clamp(age / duration)) : 0;
    paint();
  }

  function reset() {
    age = duration;
    value = 0;
    paint();
  }

  return {
    element, trigger, update, reset,
    dispose() { element?.remove(); },
    get opacity() { return value; }
  };
}
