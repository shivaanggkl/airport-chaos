import * as THREE from 'three';

// A streak and an end-on glow share a single draw per existing plume layer.
// Local Y starts at the socket and stretches with power.
export const fighterExhaustGeometry = new THREE.BufferGeometry();
fighterExhaustGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
  -1, 0, -1,  1, 0, -1,  1, 0, 1,  -1, 0, 1,
  -.9, 0, 0,  .9, 0, 0,  -.9, .16, 0,  .9, .16, 0,  -.9, 1, 0,  .9, 1, 0,
], 3));
fighterExhaustGeometry.setAttribute('uv', new THREE.Float32BufferAttribute([
  0, 0, 1, 0, 1, 1, 0, 1,
  0, 0, 1, 0, 0, .5, 1, .5, 0, 1, 1, 1,
], 2));
fighterExhaustGeometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 5, 7, 6, 6, 7, 8, 7, 9, 8]);

// Smooth falloff to transparent edges, shared by all local and remote jets.
const size = 32;
const pixels = new Uint8Array(size * size * 4).fill(255);
for (let i = 0; i < size * size; i++) {
  const x = 2 * (i % size) / (size - 1) - 1;
  const y = 2 * Math.floor(i / size) / (size - 1) - 1;
  pixels[i * 4 + 3] = Math.round(255 * Math.max(0, 1 - x * x - y * y) ** 3);
}
const falloff = new THREE.DataTexture(pixels, size, size);
falloff.magFilter = falloff.minFilter = THREE.LinearFilter;
falloff.needsUpdate = true;

export function fighterExhaustMaterial(color: number): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    color, map: falloff, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
  });
  // Only the streak (local Z = 0) pivots around the exhaust axis. This keeps
  // it soft at every orbit angle without a per-frame CPU update.
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      if (position.z == 0.0) {
        vec3 eye = -modelViewMatrix[3].xyz;
        vec2 across = vec2(dot(eye, modelViewMatrix[2].xyz), -dot(eye, modelViewMatrix[0].xyz));
        transformed.xz = position.x * across / max(length(across), 0.00001);
      }
    `);
  };
  return material;
}
