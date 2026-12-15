// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — water.js kit helper
// Import via import map: 'lib/water.js' -> './lib/water.js'
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { rng } from './random.js';

function makeNormals(seed = 1, size = 128) {
  const random = rng(seed);
  const data = new Uint8Array(size * size * 4);

  for (let i = 0; i < size * size; i++) {
    const x = random.float(-0.22, 0.22);
    const y = random.float(-0.22, 0.22);
    const z = Math.sqrt(1 - x * x - y * y);

    data[i * 4] = Math.round((x * 0.5 + 0.5) * 255);
    data[i * 4 + 1] = Math.round((y * 0.5 + 0.5) * 255);
    data[i * 4 + 2] = Math.round((z * 0.5 + 0.5) * 255);
    data[i * 4 + 3] = 255;
  }

  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return texture;
}

// const sea = water(scene, { y: 0 })
export function water(scene, {
  size = 1200,
  y = 0,
  resolution = 512,
  normals = null,
  seed = 1,
  color = 0x073e50,
  sunColor = 0xfff1d8,
  sunDirection = [-0.5, 0.8, 0.3],
  distortion = 3.7,
  reflectivity = 0.32,
  speed = 1,
  low = false
} = {}) {
  const geometry = new THREE.PlaneGeometry(size, size);
  const ownsNormals = !normals;
  const normalMap = normals ?? makeNormals(seed);

  let mesh;
  let time = 0;

  if (low) {
    mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.36,
        metalness: 0.05
      })
    );
  } else {
    mesh = new Water(geometry, {
      textureWidth: resolution,
      textureHeight: resolution,
      waterNormals: normalMap,
      sunDirection: new THREE.Vector3().fromArray(sunDirection).normalize(),
      sunColor,
      waterColor: color,
      distortionScale: distortion,
      fog: Boolean(scene.fog)
    });

    const uniforms = mesh.material.uniforms;

    // Water.js revisions differ in exposed uniforms.
    // Never assume an undocumented option took effect.
    if (uniforms.reflectivity) {
      uniforms.reflectivity.value = reflectivity;
    }
  }

  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  scene.add(mesh);

  function update(dt) {
    time += dt * speed;
    const uniform = mesh.material.uniforms?.time;
    if (uniform) uniform.value = time;
  }

  function reset() {
    time = 0;
    update(0);
  }

  function dispose() {
    mesh.removeFromParent();

    // Use a public Water disposal method when available.
    if (typeof mesh.dispose === 'function') mesh.dispose();

    geometry.dispose();
    mesh.material.dispose();

    if (ownsNormals) normalMap.dispose();
  }

  return {
    mesh,
    update,
    reset,
    dispose,
    get time() { return time; },
    get hasReflectivity() {
      return Boolean(mesh.material.uniforms?.reflectivity);
    }
  };
}
