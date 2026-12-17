import * as THREE from 'three';
import { aircraftPresentationDimensions, type AircraftType } from './aircraft';
import { aircraftPresentationScale } from '../../shared/aircraft-presentation-scale.mjs';
import { aircraftVisualConfig } from '../../shared/aircraft-visual-rules.mjs';

// Bound the sweep of the wings, fuselage and tail at different heights.
// Each horizontal band becomes a short cylinder that covers every yaw.
export type OrbitBand = { bottom: number; top: number; radius: number };
const bandCount = 24;

export function measureDetailOrbit(root: THREE.Object3D) {
  root.updateWorldMatrix(true, true);
  const point = new THREE.Vector3();
  const bounds = new THREE.Box3();
  const visitVertices = (visit: (point: THREE.Vector3) => void) => {
    root.traverseVisible(mesh => {
      if (!(mesh instanceof THREE.Mesh)) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (!materials.some(material => material.visible && material.opacity > 0)) return;
      const positions = mesh.geometry.getAttribute('position');
      if (!positions) return;
      for (let i = 0; i < positions.count; i++)
        visit(point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld));
    });
  };
  visitVertices(vertex => bounds.expandByPoint(vertex));
  const center = bounds.getCenter(new THREE.Vector3());
  const bands: OrbitBand[] = [];
  const step = Math.max(bounds.max.y - bounds.min.y, 0.001) / bandCount;
  let radiusSquared = 0;
  visitVertices(vertex => {
    const index = Math.min(bandCount - 1, Math.floor((vertex.y - bounds.min.y) / step));
    const { x, y, z } = vertex.sub(center);
    const radialSquared = x * x + z * z;
    radiusSquared = Math.max(radiusSquared, radialSquared + y * y);
    const band = bands[index] ??= { bottom: y, top: y, radius: 0 };
    band.bottom = Math.min(band.bottom, y);
    band.top = Math.max(band.top, y);
    band.radius = Math.max(band.radius, Math.sqrt(radialSquared));
  });
  return { center, radius: Math.sqrt(radiusSquared), floor: bounds.min.y, profile: bands.filter(Boolean) };
}

// Cache the footprint per airframe. Store and Garage can display the same
// model independently while sharing the geometry, material and small texture.
const footprints = new Map<AircraftType, THREE.Mesh>();
function footprint(type: AircraftType): THREE.Mesh {
  const cached = footprints.get(type);
  if (cached) return cached;
  const { span, length } = aircraftPresentationDimensions[type];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const shade = (x: number, z: number, widthRadius: number, lengthRadius: number, opacity: number) => {
    context.save();
    context.translate((x / span + 0.5) * canvas.width, (z / length + 0.5) * canvas.height);
    context.scale(widthRadius * canvas.width / span, lengthRadius * canvas.height / length);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, `rgba(5, 14, 30, ${opacity})`);
    gradient.addColorStop(0.46, `rgba(5, 14, 30, ${opacity * 0.62})`);
    gradient.addColorStop(1, 'rgba(5, 14, 30, 0)');
    context.fillStyle = gradient;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  };
  shade(0, 0, span * 0.43, length * 0.42, 0.55);
  const scale = aircraftPresentationScale[type];
  for (const wheel of aircraftVisualConfig[type].groundContacts)
    shade(wheel.x * scale, wheel.z * scale, span * 0.08, length * 0.075, 0.75);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(span, length), material);
  shadow.rotation.x = -Math.PI / 2;
  footprints.set(type, shadow);
  return shadow;
}

export function createDetailShadow(type: AircraftType, orbit: ReturnType<typeof measureDetailOrbit>): THREE.Mesh {
  const shadow = footprint(type).clone();
  shadow.position.copy(orbit.center).negate();
  shadow.position.y += orbit.floor - 0.012;
  return shadow;
}
