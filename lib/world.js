// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — world.js kit helper
// Import via import map: 'lib/world.js' -> './lib/world.js'
import * as THREE from 'three';
import { clamp } from './math.js';
import { rng, fbm } from './random.js';

// const sky = gradientSky(scene)
export function gradientSky(scene, {
  radius = 1600,
  top = 0x1a2540,
  horizon = 0xb9c2d6,
  bottom = 0xf2ead8
} = {}) {
  const geometry = new THREE.SphereGeometry(radius, 32, 24);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);

  const a = new THREE.Color(top);
  const b = new THREE.Color(horizon);
  const c = new THREE.Color(bottom);
  const color = new THREE.Color();

  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i) / radius;

    if (y >= 0) {
      color.copy(b).lerp(a, Math.pow(y, 0.65));
    } else {
      color.copy(b).lerp(c, -y);
    }

    color.toArray(colors, i * 3);
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  scene.add(mesh);

  return {
    mesh,
    update(camera) {
      camera.getWorldPosition(mesh.position);
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    }
  };
}

// const fog = setFog(scene, { near: 80, far: 450 })
export function setFog(scene, {
  color = 0xc8d4e8,
  near = 120,
  far = 900,
  density = null
} = {}) {
  const previous = scene.fog;

  const fog = density === null
    ? new THREE.Fog(color, near, far)
    : new THREE.FogExp2(color, density);

  scene.fog = fog;

  return {
    fog,
    dispose() {
      if (scene.fog === fog) scene.fog = previous;
    }
  };
}

// const land = terrain(scene, { seed: 42 })
export function terrain(scene, {
  size = 400,
  segments = 128,
  amplitude = 12,
  frequency = 0.015,
  seed = 1,
  base = 0,
  color = 0x557844,
  octaves = 4,
  sample = null
} = {}) {
  if (!(size > 0) || !Number.isInteger(segments) || segments < 1) {
    throw new RangeError('terrain: invalid size or segments');
  }

  const noise = fbm(seed, { octaves });

  const geometry = new THREE.PlaneGeometry(
    size, size, segments, segments
  );

  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  const heights = new Float32Array(pos.count);

  let min = Infinity;
  let max = -Infinity;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    const y = sample
      ? sample(x, z)
      : base + amplitude * noise(x * frequency, z * frequency);

    heights[i] = y;
    pos.setY(i, y);

    min = Math.min(min, heights[i]);
    max = Math.max(max, heights[i]);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 1
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  scene.add(mesh);

  const half = size / 2;
  const stride = segments + 1;

  // Query an untransformed, origin-centered terrain.
  // Outside coordinates clamp to the nearest terrain edge.
  function height(x, z) {
    const u = clamp((x + half) / size) * segments;
    const v = clamp((z + half) / size) * segments;

    const ix = Math.min(segments - 1, Math.floor(u));
    const iz = Math.min(segments - 1, Math.floor(v));

    const fx = u - ix;
    const fz = v - iz;

    const i = iz * stride + ix;

    const a = heights[i];
    const b = heights[i + stride];
    const c = heights[i + stride + 1];
    const d = heights[i + 1];

    // PlaneGeometry triangles are (a,b,d) and (b,c,d).
    if (fx + fz <= 1) {
      return a + fx * (d - a) + fz * (b - a);
    }

    return c + (1 - fx) * (b - c) + (1 - fz) * (d - c);
  }

  function contains(x, z) {
    return Math.abs(x) <= half && Math.abs(z) <= half;
  }

  return {
    mesh, height, contains, heights, min, max, size, segments,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    }
  };
}

// const trees = scatter(scene, { kind: 'tree', height: land.height })
export function scatter(scene, {
  kind = 'tree',
  count = 300,
  size = 300,
  seed = 1,
  height = () => 0,
  minScale = 0.75,
  maxScale = 1.35,
  minY = -Infinity,
  maxY = Infinity,
  avoidRadius = 0,
  accept = null,
  geometry = null,
  material = null,
  castShadow = false
} = {}) {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError('scatter: invalid count');
  }

  const random = rng(seed);

  const ownsGeometry = !geometry;
  const ownsMaterial = !material;

  if (!geometry) {
    if (kind === 'rock') {
      geometry = new THREE.DodecahedronGeometry(0.8, 0);
      geometry.scale(1, 0.7, 0.9);
      geometry.translate(0, 0.45, 0);
    } else if (kind === 'grass') {
      geometry = new THREE.ConeGeometry(0.15, 0.65, 4);
      geometry.translate(0, 0.325, 0);
    } else {
      geometry = new THREE.ConeGeometry(1.25, 4, 7);
      geometry.translate(0, 2, 0);
    }
  }

  if (!material) {
    const color = kind === 'rock'
      ? 0x777b7d
      : kind === 'grass' ? 0x72a54b : 0x285b35;

    material = new THREE.MeshStandardMaterial({
      color,
      roughness: 1,
      flatShading: true
    });
  }

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();

  let placed = 0;

  for (let attempt = 0; attempt < count * 10 && placed < count; attempt++) {
    const x = random.float(-size / 2, size / 2);
    const z = random.float(-size / 2, size / 2);
    const y = height(x, z);

    if (!Number.isFinite(y) || y < minY || y > maxY) continue;
    if (x * x + z * z < avoidRadius * avoidRadius) continue;
    if (accept && !accept(x, y, z)) continue;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, random.float(0, Math.PI * 2), 0);
    dummy.scale.setScalar(random.float(minScale, maxScale));
    dummy.updateMatrix();

    mesh.setMatrixAt(placed++, dummy.matrix);
  }

  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;

  if (placed > 0) mesh.computeBoundingSphere();

  scene.add(mesh);

  return {
    mesh,
    count: placed,
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      if (ownsGeometry) geometry.dispose();
      if (ownsMaterial) material.dispose();
    }
  };
}
