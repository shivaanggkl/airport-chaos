import * as THREE from 'three';
import type { AircraftType } from './aircraft';
import type { OrbitBand } from './aircraft-detail-frame';

// Fill is the fraction of the hangar width reserved for the aircraft's orbit.
const poses = {
  trainer:    { yaw: -2.62, pitch: 0.32, fill: 0.80 },
  fighter:    { yaw: -2.02, pitch: 0.32, fill: 0.86 },
  privateJet: { yaw: -1.89, pitch: 0.26, fill: 0.90 },
  cargo:      { yaw: -1.89, pitch: 0.26, fill: 0.90 },
} satisfies Record<AircraftType, { yaw: number; pitch: number; fill: number }>;

const minimumZoom = 0.90;
const maximumZoom = 3;
// Keep the whole aircraft in view through 108%. Beyond that, allow close-ups
// without changing the opening framing or backing the camera away.
const fullViewZoom = 1.08;
const verticalPadding = 0.03;
const emptyProfile: readonly OrbitBand[] = [];

export class AircraftDetailView {
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private readonly events = new AbortController();
  private readonly pointers = new Map<number, THREE.Vector2>();
  private readonly fill: number;
  private yaw: number;
  private pitch: number;
  private zoom = 1;
  private radius = 0;
  private distance = 0;
  private profile = emptyProfile;
  private frameScale = 1;

  constructor(private readonly host: HTMLElement, readonly type: AircraftType) {
    const pose = poses[type];
    this.yaw = pose.yaw;
    this.pitch = pose.pitch;
    this.fill = pose.fill;
    this.camera.zoom = this.fill;
    const { signal } = this.events;
    host.addEventListener('pointerdown', event => {
      if (event.button !== 0 || this.pointers.size >= 2) return;
      host.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY));
    }, { signal });
    host.addEventListener('pointermove', event => {
      const point = this.pointers.get(event.pointerId);
      if (!point) return;
      if (this.pointers.size === 2) {
        const [a, b] = this.pointers.values();
        const before = a.distanceTo(b);
        point.set(event.clientX, event.clientY);
        const after = a.distanceTo(b);
        if (before > 0 && after > 0) this.zoomBy(after / before);
      } else {
        this.yaw -= (event.clientX - point.x) * Math.PI / Math.max(1, host.clientWidth);
        const pitch = this.pitch + (event.clientY - point.y) * Math.PI / Math.max(1, host.clientHeight);
        const nextPitch = THREE.MathUtils.clamp(pitch, -Math.PI / 2, Math.PI / 2);
        if (nextPitch !== this.pitch) {
          this.pitch = nextPitch;
          this.fitHeight();
        }
        point.set(event.clientX, event.clientY);
        this.positionCamera();
      }
    }, { signal });
    const end = (event: PointerEvent) => this.pointers.delete(event.pointerId);
    host.addEventListener('pointerup', end, { signal });
    host.addEventListener('pointercancel', end, { signal });
    host.addEventListener('lostpointercapture', end, { signal });
    host.addEventListener('wheel', event => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? host.clientHeight : 1;
      this.zoomBy(Math.exp(-event.deltaY * unit * 0.001));
    }, { passive: false, signal });
  }

  frame(radius: number, aspect: number, profile = emptyProfile): void {
    if (radius === this.radius && aspect === this.camera.aspect && profile === this.profile) return;
    this.radius = radius;
    this.profile = profile;
    this.camera.aspect = aspect;
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    this.distance = radius / Math.sin(halfFov);
    this.camera.far = Math.max(200, this.distance + radius * 2);
    this.fitHeight();
    this.positionCamera();
  }

  private fitHeight(): void {
    // Project the near and far edges of each band. Using the full sweep
    // keeps scale fixed across horizontal turns, including at high pitch.
    const sin = Math.sin(this.pitch), cos = Math.cos(this.pitch);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    let extent = this.profile.length ? 0 : tan;
    for (const { bottom, top, radius } of this.profile) {
      for (let side = -1; side <= 1; side += 2) {
        const depth = this.distance - side * radius * cos;
        const rise = side * radius * sin;
        extent = Math.max(extent,
          Math.abs(top * cos - rise) / (depth - top * sin),
          Math.abs(bottom * cos - rise) / (depth - bottom * sin));
      }
    }
    // The sphere caps the band estimate at steep top and underside views.
    const heightLimit = (1 - verticalPadding) * tan / (fullViewZoom * Math.min(tan, extent));
    this.frameScale = Math.min(this.fill * this.camera.aspect, heightLimit);
    this.camera.zoom = this.frameScale * this.zoom;
    this.camera.updateProjectionMatrix();
  }

  private positionCamera(): void {
    // Explicit heading avoids an axis flip at the top and bottom views.
    this.camera.rotation.set(-this.pitch, this.yaw, 0, 'YXZ');
    this.camera.position.set(0, 0, this.distance).applyQuaternion(this.camera.quaternion);
  }

  private zoomBy(factor: number): void {
    this.zoom = THREE.MathUtils.clamp(this.zoom * factor, minimumZoom, maximumZoom);
    this.camera.zoom = this.frameScale * this.zoom;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.events.abort();
    for (const id of this.pointers.keys()) {
      if (this.host.hasPointerCapture(id)) this.host.releasePointerCapture(id);
    }
    this.pointers.clear();
  }
}
