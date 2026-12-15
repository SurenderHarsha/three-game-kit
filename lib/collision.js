// SPDX-License-Identifier: CC0-1.0
// Three Game Kit — collision.js kit helper
// Import via import map: 'lib/collision.js' -> './lib/collision.js'
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

// const wall = staticCollider(mesh)
export function staticCollider(mesh) {
  if (!mesh?.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh) {
    throw new TypeError('staticCollider requires one static Mesh');
  }

  let geometry;
  let bvh;
  let disposed = false;

  const ray = new THREE.Ray();
  const down = new THREE.Vector3(0, -1, 0);
  const direction = new THREE.Vector3();
  const closest = new THREE.Vector3();
  const delta = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const sphere = new THREE.Sphere();

  function rebuild() {
    if (disposed) throw new Error('Collider disposed');

    mesh.updateWorldMatrix(true, false);

    geometry?.dispose();

    geometry = mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    bvh = new MeshBVH(geometry);
  }

  function raycast(origin, dir, maxDistance = Infinity) {
    if (disposed || dir.lengthSq() === 0) return null;

    direction.copy(dir).normalize();
    ray.set(origin, direction);

    return bvh.raycastFirst(
      ray,
      THREE.DoubleSide,
      0,
      maxDistance
    ) ?? null;
  }

  function ground(x, z, startY = 1000, maxDistance = 2000) {
    const origin = new THREE.Vector3(x, startY, z);
    return raycast(origin, down, maxDistance)?.point.y ?? null;
  }

  function overlaps(center, radius = 0.5) {
    if (disposed) return false;
    sphere.set(center, radius);
    return bvh.intersectsSphere(sphere);
  }

  // Mutates center. Returns true when a correction occurred.
  function resolveSphere(center, radius = 0.5, iterations = 3) {
    if (disposed) return false;

    let corrected = false;

    for (let i = 0; i < iterations; i++) {
      let changed = false;
      sphere.set(center, radius);

      bvh.shapecast({
        intersectsBounds: box => box.intersectsSphere(sphere),

        intersectsTriangle: triangle => {
          triangle.closestPointToPoint(center, closest);
          delta.subVectors(center, closest);

          const distance = delta.length();
          if (distance >= radius) return false;

          triangle.getNormal(normal);
          if (distance > 1e-8) {
            // S-fix (caught by the  test): when the center is BEHIND the
            // face (closest point sits on the surface), center->closest points
            // INTO the geometry and pushes deeper. Use the face normal
            // (outward) instead — the classic depenetration direction.
            if (delta.dot(normal) < 0) delta.copy(normal);
            else delta.multiplyScalar(1 / distance);
          } else {
            delta.copy(normal);
          }

          center.addScaledVector(delta, radius - distance + 1e-5);
          sphere.center.copy(center);
          changed = true;
          corrected = true;

          return false;
        }
      });

      if (!changed) break;
    }

    return corrected;
  }

  function dispose() {
    if (disposed) return;

    disposed = true;
    geometry.dispose();
    geometry = null;
    bvh = null;
  }

  rebuild();

  return { raycast, ground, overlaps, resolveSphere, rebuild, dispose };
}
