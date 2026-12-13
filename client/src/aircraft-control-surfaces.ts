import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { Bone, MathUtils, Mesh, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3, type Intersection, type Raycaster } from 'three';

type Surface = { bone: Bone; axis: Vector3; angle: number; channel: number; gain: number };
type Rig = { surfaces: Surface[]; orientation: Quaternion; position: Vector3; tracking: boolean };
const rigs = new WeakMap<Object3D, Rig>();
const rotation = new Quaternion();
const radians = MathUtils.degToRad;
const neutralRayMesh = new Mesh();

function raycastNeutralSurface(this: SkinnedMesh, raycaster: Raycaster, hits: Intersection[]): void {
  neutralRayMesh.geometry = this.geometry;
  neutralRayMesh.material = this.material;
  neutralRayMesh.matrixWorld.copy(this.matrixWorld);
  const start = hits.length;
  neutralRayMesh.raycast(raycaster, hits);
  for (let index = start; index < hits.length; index++) hits[index].object = this;
}

export function cloneAircraftWithRig<T extends Object3D>(source: T): T {
  const clone = cloneSkeleton(source) as T;
  const sourceSkins: Skeleton[] = [];
  source.traverse(node => {
    if (node instanceof SkinnedMesh) sourceSkins.push(node.skeleton);
  });
  const shared = new Map<Skeleton, Skeleton>();
  let index = 0;
  clone.traverse(node => {
    if (!(node instanceof SkinnedMesh)) return;
    node.raycast = raycastNeutralSurface;
    const original = sourceSkins[index++];
    const existing = shared.get(original);
    if (existing) node.skeleton = existing;
    else shared.set(original, node.skeleton);
  });
  return clone;
}

export function cloneNeutralAircraft<T extends Object3D>(source: T): T {
  const clone = source.clone() as T;
  const patches: SkinnedMesh[] = [];
  clone.traverse(node => {
    if (node instanceof SkinnedMesh) patches.push(node);
  });
  for (const patch of patches) {
    if (!patch.parent) continue;
    // Static previews reuse the exact neutral geometry and material batches.
    const staticMesh = new Mesh().copy(patch, false);
    for (const child of [...patch.children]) staticMesh.add(child);
    patch.parent.add(staticMesh);
    patch.removeFromParent();
  }
  clone.getObjectByName('ControlSurface_Root')?.removeFromParent();
  return clone;
}

export function disposeAircraftRig(owner: Object3D): void {
  rigs.delete(owner);
  const disposed = new Set<Skeleton>();
  owner.traverse(node => {
    if (!(node instanceof SkinnedMesh) || disposed.has(node.skeleton)) return;
    node.skeleton.dispose();
    disposed.add(node.skeleton);
  });
}

export function prepareAircraftControlMeshes(model: Object3D): void {
  model.traverse(node => {
    if (!(node instanceof SkinnedMesh)) return;
    node.geometry.computeBoundingBox();
    node.geometry.computeBoundingSphere();
    node.boundingBox = node.geometry.boundingBox!.clone();
    node.boundingSphere = node.geometry.boundingSphere!.clone();
    // Control surfaces sweep only a fraction of their chord beyond neutral bounds.
    node.boundingSphere.radius *= 1.25;
  });
}

export function registerAircraftControlSurfaces(owner: Object3D, model: Object3D): void {
  const surfaces: Surface[] = [];
  model.traverse(node => {
    if (!(node instanceof Bone) || !Array.isArray(node.userData.hingeAxis) || !node.name.startsWith('ControlSurface_')) return;
    const [, kind, side] = node.name.split('_');
    const axis = new Vector3().fromArray(node.userData.hingeAxis).normalize();
    const channel = ['Aileron', 'Elevator', 'Rudder', 'Flap'].indexOf(kind);
    if (channel < 0) return;
    const gain = kind === 'Aileron' ? (side === 'Left' ? -1 : 1) : kind === 'Elevator' ? -1 : 1;
    surfaces.push({ bone: node, axis, channel, gain, angle: 0 });
  });
  if (surfaces.length) rigs.set(owner, { surfaces, orientation: new Quaternion(), position: new Vector3(), tracking: false });
}

export function updateAircraftControlSurfaces(
  owner: Object3D, delta: number, visible: boolean, flapDegrees = 0,
  orientation = owner.quaternion, position = owner.position, steering = 0,
): void {
  const rig = rigs.get(owner);
  if (!rig) return;
  if (!visible || delta <= 0 || delta > 0.2 ||
      (rig.tracking && rig.position.distanceToSquared(position) > (160 + 6500 * delta) ** 2)) {
    if (rig.tracking) {
      for (const surface of rig.surfaces) {
        surface.bone.quaternion.identity();
        surface.angle = 0;
      }
      rig.tracking = false;
    }
    return;
  }
  rotation.copy(rig.orientation).invert().multiply(orientation);
  const sign = rotation.w < 0 ? -1 : 1;
  const factor = rig.tracking ? sign * 2 / delta : 0;
  const roll = MathUtils.clamp(rotation.z * factor / 1.25, -1, 1) * 18;
  const pitch = MathUtils.clamp(rotation.x * factor / 0.62, -1, 1) * 18;
  const yaw = MathUtils.clamp(rotation.y * factor / 0.75 + steering * .25, -1, 1) * 15;
  rig.orientation.copy(orientation);
  rig.position.copy(position);
  rig.tracking = true;
  const smoothing = -Math.expm1(-delta * 9);
  for (const surface of rig.surfaces) {
    const command = surface.channel === 0 ? roll : surface.channel === 1 ? pitch : surface.channel === 2 ? yaw : flapDegrees;
    const target = radians(command * surface.gain);
    const angle = MathUtils.lerp(surface.angle, target, smoothing);
    if (Math.abs(angle - surface.angle) < 0.00001 && (target !== 0 || angle === 0)) continue;
    surface.angle = Math.abs(angle) < 0.00001 ? 0 : angle;
    surface.bone.quaternion.setFromAxisAngle(surface.axis, surface.angle);
  }
}
