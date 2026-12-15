// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — camera.js kit helper
// Import via import map: 'lib/camera.js' -> './lib/camera.js'
import { Vector3, Quaternion, Euler } from 'three';
import { clamp, damp, lerp } from './math.js';

// const follow = chaseCamera(camera, pawn)
export function chaseCamera(camera, target, {
  distance = 9,
  height = 4,
  lookHeight = 1,
  lookAhead = 2,
  followRate = 7,
  minY = 0.5
} = {}) {
  const position = new Vector3();
  const rotation = new Quaternion();
  const desired = new Vector3();
  const focus = new Vector3();
  const direction = new Vector3();

  let initialized = false;

  function update(dt = 0) {
    target.getWorldPosition(position);
    target.getWorldQuaternion(rotation);

    direction.set(0, 0, 1).applyQuaternion(rotation);
    direction.y = 0;

    if (direction.lengthSq() < 1e-10) direction.set(0, 0, 1);
    direction.normalize();

    desired.copy(position).addScaledVector(direction, -distance);
    desired.y = Math.max(minY, position.y + height);

    focus.copy(position).addScaledVector(direction, lookAhead);
    focus.y += lookHeight;

    if (!initialized) {
      camera.position.copy(desired);
      initialized = true;
    } else {
      camera.position.lerp(desired, damp(0, 1, followRate, dt));
    }

    camera.position.y = Math.max(minY, camera.position.y);
    camera.lookAt(focus);
  }

  function reset() {
    initialized = false;
    update(0);
  }

  reset();

  return { update, reset };
}

// const overhead = topDownCamera(camera, pawn)
export function topDownCamera(camera, target, {
  height = 24,
  offsetZ = 0,
  followRate = 10
} = {}) {
  const focus = new Vector3();
  const desired = new Vector3();
  const look = new Vector3();
  let initialized = false;

  function update(dt = 0) {
    target.getWorldPosition(focus);

    desired.copy(focus);
    desired.y += height;
    desired.z += offsetZ;

    if (!initialized) {
      camera.position.copy(desired);
      initialized = true;
    } else {
      camera.position.lerp(desired, damp(0, 1, followRate, dt));
    }

    // Fixed world orientation, including a directly vertical view.
    const oldUp = camera.up.clone();
    camera.up.set(0, 0, -1);

    look.copy(camera.position);
    look.y -= height;
    look.z -= offsetZ;

    camera.lookAt(look);
    camera.up.copy(oldUp);
  }

  function reset() {
    initialized = false;
    update(0);
  }

  reset();

  return { update, reset };
}

// const eyes = firstPersonCamera(camera, pawn)
export function firstPersonCamera(camera, target, {
  height = 1.6,
  forward = 0.2,
  yaw = 0,
  pitch = 0,
  maxPitch = 1.45
} = {}) {
  const position = new Vector3();
  const rotation = new Quaternion();
  const offset = new Vector3();
  const localLook = new Quaternion();
  const euler = new Euler(0, 0, 0, 'YXZ');

  const initialYaw = yaw;
  const initialPitch = pitch;

  function look(dx, dy) {
    yaw -= dx;
    pitch = clamp(pitch - dy, -maxPitch, maxPitch);
  }

  function update() {
    target.getWorldPosition(position);
    target.getWorldQuaternion(rotation);

    offset.set(0, height, forward).applyQuaternion(rotation);
    camera.position.copy(position).add(offset);

    // Three cameras look along local -Z; kit actors face +Z.
    euler.set(pitch, Math.PI + yaw, 0, 'YXZ');
    localLook.setFromEuler(euler);
    camera.quaternion.copy(rotation).multiply(localLook);
  }

  function reset() {
    yaw = initialYaw;
    pitch = initialPitch;
    update();
  }

  reset();

  return { look, update, reset };
}

// const dolly = dollyCamera(camera, [0, 4, -10], [0, 1, 0])
export function dollyCamera(camera, endPosition, endFocus, {
  duration = 3,
  easing = t => t * t * (3 - 2 * t)
} = {}) {
  const start = camera.position.clone();
  const end = new Vector3().fromArray(endPosition);
  const finalFocus = new Vector3().fromArray(endFocus);
  const initialFocus = new Vector3();
  const focus = new Vector3();

  camera.getWorldDirection(initialFocus);
  initialFocus.multiplyScalar(10).add(start);

  let elapsed = 0;

  function update(dt = 0) {
    elapsed += dt;

    const t = duration <= 0 ? 1 : clamp(elapsed / duration);
    const k = easing(t);

    camera.position.lerpVectors(start, end, k);
    focus.lerpVectors(initialFocus, finalFocus, k);
    camera.lookAt(focus);

    return t >= 1;
  }

  function reset() {
    elapsed = 0;
    update(0);
  }

  return {
    update, reset,
    get done() { return elapsed >= duration; }
  };
}

// const fx = cameraFX(camera)
export function cameraFX(camera, {
  shakeFrequency = 32,
  kickDecay = 8
} = {}) {
  const offset = new Vector3();
  const local = new Vector3();

  let age = 0;
  let duration = 0;
  let strength = 0;
  let fovOffset = 0;
  let appliedFov = 0;

  // Call before the base camera controller writes its next pose.
  function begin() {
    camera.position.sub(offset);
    offset.set(0, 0, 0);

    if (appliedFov !== 0) {
      camera.fov -= appliedFov;
      appliedFov = 0;
      camera.updateProjectionMatrix();
    }
  }

  // fx.shake(0.15, 0.3)
  function shake(amount = 0.15, seconds = 0.3) {
    age = 0;
    strength = amount;
    duration = Math.max(0, seconds);
  }

  // fx.kick(8)
  function kick(degrees = 8) {
    fovOffset += degrees;
  }

  // Call after the base camera controller.
  function update(dt) {
    age += dt;

    if (age < duration) {
      const amplitude = strength * (1 - age / duration);
      const t = age * shakeFrequency;

      local.set(
        Math.sin(t * 2.71),
        Math.sin(t * 3.93),
        0
      ).multiplyScalar(amplitude);

      offset.copy(local).applyQuaternion(camera.quaternion);
      camera.position.add(offset);
    }

    fovOffset = damp(fovOffset, 0, kickDecay, dt);
    if (Math.abs(fovOffset) < 0.001) fovOffset = 0;

    appliedFov = clamp(camera.fov + fovOffset, 1, 175) - camera.fov;

    if (appliedFov !== 0) {
      camera.fov += appliedFov;
      camera.updateProjectionMatrix();
    }
  }

  function reset() {
    begin();
    age = duration = strength = fovOffset = 0;
  }

  return { begin, update, shake, kick, reset };
}

// camera.fov = speedFOV(state.v, 12)
export function speedFOV(speed, maxSpeed, base = 62, extra = 12) {
  return lerp(base, base + extra, clamp(Math.abs(speed) / Math.max(0.001, maxSpeed)));
}
