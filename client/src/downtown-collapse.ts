import * as THREE from 'three';
import type { ObstacleBounds } from './world';
import { GRANULAR_GRAIN_GLSL } from './monster-victory';

const IGNITION_DELAY = .35;
const WAVE_SPEED = 6200;
const DISSOLVE_SECONDS = 2.3;
const ASH_SECONDS = 1.45;
const GRAIN_SIZE = 20;
const GRAINS_PER_BUILDING = 24;
const MAX_GRAINS = 12_000;

type Strike = { impact: THREE.Vector3; at: number };

/** Temporary, visual-only destruction of the authored downtown skyline. */
export class DowntownCollapse {
  private readonly clock = { value: 0 };
  private readonly originals = new Map<THREE.Mesh, THREE.Material>();
  private readonly materials = new Map<THREE.Material, THREE.Material>();
  private readonly previousVisibility: boolean;
  private readonly ash: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly endAt: number;
  private surfacesActive = false;

  constructor(scene: THREE.Scene, private readonly district: THREE.Group, strikes: readonly Strike[], buildings: readonly ObstacleBounds[]) {
    this.previousVisibility = district.visible;
    district.updateWorldMatrix(true, true);
    // Bound the wave using the actual render geometry, including landmark spires.
    const bounds = new THREE.Box3().setFromObject(district);
    this.endAt = Math.min(...strikes.map(({ impact, at }) =>
      at + IGNITION_DELAY + Math.hypot(
        Math.max(Math.abs(bounds.min.x - impact.x), Math.abs(bounds.max.x - impact.x)),
        Math.max(Math.abs(bounds.min.z - impact.z), Math.abs(bounds.max.z - impact.z)),
      ) / WAVE_SPEED)) + DISSOLVE_SECONDS + ASH_SECONDS;

    const waves = { value: strikes.map(({ impact, at }) => new THREE.Vector3(impact.x, impact.z, at + IGNITION_DELAY)) };
    district.traverse(object => {
      if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
      const original: THREE.Material = object.material;
      this.originals.set(object, original);
      if (this.materials.has(original)) return;
      const material = original.clone();
      material.customProgramCacheKey = () => `${original.customProgramCacheKey()}-downtown-collapse-${strikes.length}`;
      material.onBeforeCompile = (shader, renderer) => {
        original.onBeforeCompile.call(material, shader, renderer);
        shader.uniforms.collapseWaves = waves;
        shader.uniforms.collapseTime = this.clock;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
          uniform vec3 collapseWaves[${strikes.length}];
          varying vec3 vCollapseSurface;
          varying float vCollapseArrival;`).replace('#include <project_vertex>', `#include <project_vertex>
          vec4 surface = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            surface = instanceMatrix * surface;
          #endif
          vCollapseSurface = (modelMatrix * surface).xyz;
          vCollapseArrival = 10000.0;
          for (int strike = 0; strike < ${strikes.length}; strike++) {
            vec3 wave = collapseWaves[strike];
            vCollapseArrival = min(vCollapseArrival, wave.z + distance(vCollapseSurface.xz, wave.xy) / ${WAVE_SPEED}.0);
          }`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
          uniform float collapseTime;
          varying vec3 vCollapseSurface;
          varying float vCollapseArrival;
          ${GRANULAR_GRAIN_GLSL}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float collapseProgress = (collapseTime - vCollapseArrival) / ${DISSOLVE_SECONDS};
          float grain = granularGrain(vCollapseSurface / ${GRAIN_SIZE}.0);
          if (collapseProgress >= 1.0 || grain < collapseProgress) discard;`).replace('#include <color_fragment>', `#include <color_fragment>
          if (collapseProgress > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.19, 0.09),
            (1.0 - smoothstep(0.0, 0.14, grain - collapseProgress)) * 0.65);`);
      };
      this.materials.set(original, material);
    });

    const geometry = new THREE.BufferGeometry();
    const count = Math.min(MAX_GRAINS, buildings.length * GRAINS_PER_BUILDING);
    const origins = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    const drift = new Float32Array(count * 3), release = new Float32Array(count);
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const building = buildings[Math.floor(i * buildings.length / count)]!;
      const angle = i * 2.399963;
      const fx = Math.sin(angle), fz = Math.cos(angle);
      const side = Math.max(Math.abs(fx), Math.abs(fz));
      const x = building.x + building.halfX * fx / side, z = building.z + building.halfZ * fz / side;
      const y = (building.baseY ?? 0) + building.height * (.1 + .9 * ((i * .618034) % 1));
      const j = i * 3;
      origins[j] = x;
      origins[j + 1] = y;
      origins[j + 2] = z;
      drift[j] = fx * 110 + 95;
      drift[j + 1] = 65 + (i % 11) * 15;
      drift[j + 2] = fz * 110;
      color.setHex(i % 13 === 0 ? 0xe8a565 : i % 3 === 0 ? 0xb9a492 : 0x756557).toArray(colors, j);
      const cell = Math.sin(Math.floor(x / GRAIN_SIZE) * 12.9898 + Math.floor(y / GRAIN_SIZE) * 78.233 +
        Math.floor(z / GRAIN_SIZE) * 37.719) * 43758.5453;
      let arrival = Infinity;
      for (const wave of waves.value) {
        arrival = Math.min(arrival, wave.z + Math.hypot(x - wave.x, z - wave.y) / WAVE_SPEED);
      }
      release[i] = arrival + (cell - Math.floor(cell)) * DISSOLVE_SECONDS;
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(origins, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('ashDrift', new THREE.BufferAttribute(drift, 3));
    geometry.setAttribute('ashRelease', new THREE.BufferAttribute(release, 1));
    const material = new THREE.PointsMaterial({ size: 70, vertexColors: true, transparent: true, depthWrite: false });
    material.customProgramCacheKey = () => 'downtown-collapse-ash';
    material.onBeforeCompile = shader => {
      shader.uniforms.collapseTime = this.clock;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        uniform float collapseTime;
        attribute vec3 ashDrift;
        attribute float ashRelease;
        varying float vAshAge;`).replace('#include <project_vertex>', `
        vAshAge = collapseTime - ashRelease;
        float driftTime = clamp(vAshAge, 0.0, ${ASH_SECONDS});
        transformed += ashDrift * driftTime + vec3(0.0, 85.0 * driftTime * driftTime, 0.0);
        #include <project_vertex>`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAshAge;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vAshAge <= 0.0 || vAshAge >= ${ASH_SECONDS}) discard;
          diffuseColor.a *= (1.0 - smoothstep(0.25, 0.73, length(gl_PointCoord - 0.5)))
            * smoothstep(0.0, 0.12, vAshAge) * (1.0 - smoothstep(0.25, ${ASH_SECONDS}, vAshAge));`);
    };
    this.ash = new THREE.Points(geometry, material);
    this.ash.name = 'downtown-collapse-ash';
    this.ash.visible = false;
    this.ash.frustumCulled = false;
    scene.add(this.ash);
  }

  update(time: number): void {
    this.clock.value = time;
    if (time >= this.endAt) {
      this.district.visible = false;
      this.ash.visible = false;
      return;
    }
    if (!this.surfacesActive) {
      for (const [mesh, original] of this.originals) mesh.material = this.materials.get(original)!;
      this.surfacesActive = true;
    }
    this.ash.visible = true;
  }

  dispose(): void {
    this.district.visible = this.previousVisibility;
    for (const [mesh, material] of this.originals) mesh.material = material;
    for (const material of this.materials.values()) material.dispose();
    this.ash.removeFromParent();
    this.ash.geometry.dispose();
    this.ash.material.dispose();
  }
}
