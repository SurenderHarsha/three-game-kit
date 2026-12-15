// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — ai.js kit helper
// Import via import map: 'lib/ai.js' -> './lib/ai.js'
import { Vector2 } from 'three';
import { clamp, dampAngle } from './math.js';
import { rng } from './random.js';

// const velocity = seek(actor.position, goal.position)
export function seek(position, target, speed = 4, out = new Vector2()) {
  out.set(target.x - position.x, target.z - position.z);

  if (out.lengthSq() < 1e-12) return out.set(0, 0);

  return out.setLength(speed);
}

// const velocity = flee(actor.position, obstacle.position)
export function flee(position, target, speed = 4, out = new Vector2()) {
  return seek(position, target, speed, out).negate();
}

// const velocity = arrive(actor.position, goal.position)
export function arrive(position, target, {
  speed = 4,
  slowRadius = 5,
  stopRadius = 0.2
} = {}, out = new Vector2()) {
  out.set(target.x - position.x, target.z - position.z);

  const distance = out.length();

  if (distance <= stopRadius) return out.set(0, 0);

  const amount = clamp(
    (distance - stopRadius) / Math.max(0.001, slowRadius - stopRadius)
  );

  return out.setLength(speed * amount);
}

// const roaming = wander({ seed: 42 })
export function wander({
  seed = 1,
  speed = 2,
  turnRate = 1.8,
  heading = 0
} = {}) {
  const random = rng(seed);
  const initial = heading;
  const velocity = new Vector2();

  function update(dt) {
    heading += random.float(-1, 1) * turnRate * Math.sqrt(Math.max(0, dt));

    return velocity.set(
      Math.sin(heading) * speed,
      Math.cos(heading) * speed
    );
  }

  function reset() {
    random.reset();
    heading = initial;
    velocity.set(0, 0);
  }

  return {
    update, reset,
    get heading() { return heading; }
  };
}

// moveActor(npc, velocity, dt)
export function moveActor(actor, velocity, dt, turnRate = 10) {
  actor.position.x += velocity.x * dt;
  actor.position.z += velocity.y * dt;

  if (velocity.lengthSq() > 1e-10) {
    const heading = Math.atan2(velocity.x, velocity.y);
    actor.rotation.y = dampAngle(actor.rotation.y, heading, turnRate, dt);
  }
}

// const follow = waypoints(npc, [{ x: 0, z: 5 }, { x: 10, z: 5 }])
export function waypoints(actor, points, {
  speed = 4,
  radius = 0.4,
  loop = true,
  turnRate = 10,
  onReach = null
} = {}) {
  let index = 0;
  let done = points.length === 0;
  const velocity = new Vector2();

  function update(dt) {
    if (done) return;

    const target = points[index];
    const dx = target.x - actor.position.x;
    const dz = target.z - actor.position.z;
    const distance = Math.hypot(dx, dz);

    if (distance <= radius) {
      onReach?.(index, target);
      index++;

      if (index >= points.length) {
        if (loop) index = 0;
        else done = true;
      }

      return;
    }

    seek(actor.position, target, speed, velocity);

    if (dt > 0 && velocity.length() * dt > distance) {
      velocity.setLength(distance / dt);
    }

    moveActor(actor, velocity, dt, turnRate);
  }

  function reset() {
    index = 0;
    done = points.length === 0;
    velocity.set(0, 0);
  }

  return {
    update, reset,
    get index() { return index; },
    get done() { return done; }
  };
}

// const follower = chase(npc, pawn)
export function chase(actor, target, {
  speed = 4,
  slowRadius = 5,
  stopRadius = 1,
  turnRate = 10
} = {}) {
  const velocity = new Vector2();
  const settings = { speed, slowRadius, stopRadius };

  function update(dt) {
    arrive(actor.position, target.position, settings, velocity);

    const distance = Math.hypot(
      target.position.x - actor.position.x,
      target.position.z - actor.position.z
    );

    const allowed = Math.max(0, distance - stopRadius);

    if (dt > 0 && velocity.length() * dt > allowed) {
      velocity.setLength(allowed / dt);
    }

    moveActor(actor, velocity, dt, turnRate);
  }

  return {
    update,
    reset() { velocity.set(0, 0); },
    velocity
  };
}

// const flock = boids(birds)
export function boids(actors, {
  limit = 64,
  seed = 1,
  speed = 4,
  maxAcceleration = 8,
  neighborRadius = 6,
  separationRadius = 1.5,
  separation = 2,
  alignment = 0.8,
  cohesion = 0.35,
  center = null,
  returnRadius = 30,
  turnRate = 10
} = {}) {
  const count = Math.min(actors.length, Math.max(0, Math.floor(limit)), 128);
  const random = rng(seed);

  const velocities = Array.from({ length: count }, () => new Vector2());
  const accelerations = Array.from({ length: count }, () => new Vector2());

  const neighbor2 = neighborRadius * neighborRadius;
  const separation2 = separationRadius * separationRadius;

  function reset() {
    random.reset();

    for (let i = 0; i < count; i++) {
      const angle = random.float(0, Math.PI * 2);

      velocities[i].set(
        Math.sin(angle) * speed,
        Math.cos(angle) * speed
      );

      accelerations[i].set(0, 0);
    }
  }

  function update(dt) {
    // Phase 1: read a consistent snapshot of all actor positions.
    for (let i = 0; i < count; i++) {
      const p = actors[i].position;
      const v = velocities[i];
      const a = accelerations[i];

      let sx = 0, sz = 0;
      let ax = 0, az = 0;
      let cx = 0, cz = 0;
      let neighbors = 0;

      for (let j = 0; j < count; j++) {
        if (i === j) continue;

        const q = actors[j].position;
        const dx = q.x - p.x;
        const dz = q.z - p.z;
        const d2 = dx * dx + dz * dz;

        if (d2 > neighbor2) continue;

        neighbors++;
        ax += velocities[j].x;
        az += velocities[j].y;
        cx += dx;
        cz += dz;

        if (d2 < separation2 && d2 > 1e-8) {
          sx -= dx / d2;
          sz -= dz / d2;
        }
      }

      a.set(sx * separation, sz * separation);

      if (neighbors > 0) {
        a.x += (ax / neighbors - v.x) * alignment;
        a.y += (az / neighbors - v.y) * alignment;
        a.x += cx / neighbors * cohesion;
        a.y += cz / neighbors * cohesion;
      }

      if (center) {
        const dx = center.x - p.x;
        const dz = center.z - p.z;
        const distance = Math.hypot(dx, dz);

        if (distance > returnRadius) {
          const k = maxAcceleration / Math.max(0.001, distance);
          a.x += dx * k;
          a.y += dz * k;
        }
      }

      a.clampLength(0, maxAcceleration);
    }

    // Phase 2: integrate only after every acceleration is known.
    for (let i = 0; i < count; i++) {
      const v = velocities[i];

      v.addScaledVector(accelerations[i], dt);
      v.clampLength(0, speed);

      moveActor(actors[i], v, dt, turnRate);
    }
  }

  reset();

  return { update, reset, velocities, count };
}
