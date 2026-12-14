import * as THREE from 'three';

// The end-on glow sits at the socket. Start the streak just inside it so the
// two blend smoothly when looking straight down the exhaust.
export const fighterExhaustGeometry = new THREE.BufferGeometry();
fighterExhaustGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
  -1, 0, -1,  1, 0, -1,  1, 0, 1,  -1, 0, 1,
  -.9, -.06, 0,  .9, -.06, 0,  -.9, .16, 0,  .9, .16, 0,  -.9, 1, 0,  .9, 1, 0,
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

// Pack the glowing opening and tapered flame into one shared texture. The
// normal exhaust keeps its original UVs and falloff when Boost is released.
const resolution = 64;
const inset = .5 / (2 * resolution);
fighterExhaustGeometry.setAttribute('uv1', new THREE.Float32BufferAttribute([
  0, inset, 1, inset, 1, .5 - inset, 0, .5 - inset,
  0, .5 + inset, 1, .5 + inset, 0, .58, 1, .58, 0, 1, 1, 1,
], 2));
const flame = new Uint8Array(resolution * resolution * 2 * 4);
for (let row = 0; row < 2 * resolution; row++) {
  const face = row < resolution;
  const t = (row % resolution) / (resolution - 1);
  const width = (1 - .82 * t) * (.94 + .06 * Math.cos(t * 6 * Math.PI));
  for (let col = 0; col < resolution; col++) {
    const x = 2 * col / (resolution - 1) - 1;
    const r = face ? Math.hypot(x, 2 * t - 1) : Math.abs(x) / width;
    const heat = Math.max(0, 1 - r * r - (face ? 0 : t * .9));
    const opacity = face
      ? 1 - THREE.MathUtils.smoothstep(r, .48, .96)
      : THREE.MathUtils.smoothstep(t, 0, .09) * (1 - t) ** .9 * Math.max(0, 1 - r * r) ** 2;
    const offset = (row * resolution + col) * 4;
    flame[offset] = 255;
    flame[offset + 1] = 40 + 212 * heat ** 3;
    flame[offset + 2] = 6 + 220 * heat ** 6;
    flame[offset + 3] = Math.round(255 * opacity);
  }
}
const boostMap = new THREE.DataTexture(flame, resolution, 2 * resolution);
boostMap.channel = 1;
boostMap.colorSpace = THREE.SRGBColorSpace;
boostMap.magFilter = boostMap.minFilter = THREE.LinearFilter;
boostMap.needsUpdate = true;

export function fighterExhaustMaterial(mode: 'normal' | 'boost'): THREE.MeshBasicMaterial {
  const boost = mode === 'boost';
  const material = new THREE.MeshBasicMaterial({
    color: boost ? 0xffffff : 0xff853e, map: boost ? boostMap : falloff, toneMapped: !boost,
    transparent: true, opacity: 0, depthWrite: false,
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
