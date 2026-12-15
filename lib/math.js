// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — math.js kit helper
// Import via import map: 'lib/math.js' -> './lib/math.js'
import { Vector2 } from 'three';

export const TAU = Math.PI * 2;

// clamp(14, 0, 10) -> 10
export function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

// lerp(10, 20, 0.5) -> 15
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// speed = damp(speed, 20, 5, dt)
export function damp(a, b, rate, dt) {
  return lerp(a, b, -Math.expm1(-Math.max(0, rate) * Math.max(0, dt)));
}

// smoothstep(0, 10, 5) -> 0.5
export function smoothstep(min, max, value) {
  if (min === max) return value < min ? 0 : 1;
  const t = clamp((value - min) / (max - min));
  return t * t * (3 - 2 * t);
}

// radians(90) -> Math.PI / 2
export function radians(degrees) {
  return degrees * Math.PI / 180;
}

// degrees(Math.PI) -> 180
export function degrees(angle) {
  return angle * 180 / Math.PI;
}

// wrapAngle(3 * Math.PI) -> -Math.PI
export function wrapAngle(angle) {
  return ((angle + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

// angleDelta(currentHeading, desiredHeading)
export function angleDelta(from, to) {
  return wrapAngle(to - from);
}

// h = lerpAngle(h, targetHeading, 0.1)
export function lerpAngle(from, to, t) {
  return from + angleDelta(from, to) * t;
}

// h = dampAngle(h, targetHeading, 8, dt)
export function dampAngle(from, to, rate, dt) {
  return from + damp(0, angleDelta(from, to), rate, dt);
}

// const p = v2(10, 30)
// Vector2.y represents world Z.
export function v2(x = 0, z = 0) {
  return new Vector2(x, z);
}

// const dir = forward(heading)
export function forward(heading, out = new Vector2()) {
  return out.set(Math.sin(heading), Math.cos(heading));
}

// const h = headingTo(0, 0, 10, 0)
export function headingTo(x, z, targetX, targetZ) {
  return Math.atan2(targetX - x, targetZ - z);
}

// distanceXZ(pawn.position, goal.position)
export function distanceXZ(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

// moveTowards(10, 20, 2) -> 12
export function moveTowards(value, target, maxDelta) {
  const d = target - value;
  return value + Math.sign(d) * Math.min(Math.abs(d), Math.max(0, maxDelta));
}

// remap(5, 0, 10, 0, 100) -> 50
export function remap(value, inMin, inMax, outMin, outMax) {
  if (inMin === inMax) return outMin;
  return lerp(outMin, outMax, (value - inMin) / (inMax - inMin));
}
