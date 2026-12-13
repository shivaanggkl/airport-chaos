import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Group, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cloneAircraftWithRig, cloneNeutralAircraft, disposeAircraftRig, prepareAircraftControlMeshes, registerAircraftControlSurfaces, updateAircraftControlSurfaces } from '../../client/src/aircraft-control-surfaces.js';

for (const [file, drawLimit, rudders] of [['trainer', 8, 1], ['cargo', 10, 2], ['private-jet', 11, 1], ['fighter', 14, 1]]) {
  test(`${file} keeps the same draw budget and isolated, rigid control surfaces`, async () => {
    const bytes = readFileSync(new URL(`../../client/public/assets/models/aircraft/${file}.glb`, import.meta.url));
    const { scene } = await new GLTFLoader().register(() => ({ name: 'geometry-test', loadTexture: () => Promise.resolve(null) })).parseAsync(Uint8Array.from(bytes).buffer, '');
    prepareAircraftControlMeshes(scene);
    let draws = 0;
    let rudderCount = 0;
    scene.traverse(node => {
      if (node.isMesh) draws++;
      if (node.isBone && node.name.startsWith('ControlSurface_Rudder')) rudderCount++;
      if (!node.isSkinnedMesh) return;
      const weights = node.geometry.getAttribute('skinWeight');
      for (let i = 0; i < weights.count; i++) {
        assert.equal(weights.getX(i), 1);
        assert.equal(weights.getY(i) + weights.getZ(i) + weights.getW(i), 0);
      }
    });
    assert.equal(draws, drawLimit);
    assert.equal(rudderCount, rudders);

    const flight = new Group();
    const animated = cloneAircraftWithRig(scene);
    const parked = cloneAircraftWithRig(scene);
    const preview = cloneNeutralAircraft(scene);
    preview.traverse(node => assert.ok(!node.isSkinnedMesh && !node.isBone));
    const skins = group => {
      const result = new Set();
      group.traverse(node => { if (node.isSkinnedMesh) result.add(node.skeleton); });
      return result;
    };
    assert.equal(skins(animated).size, 1);
    assert.notEqual([...skins(animated)][0], [...skins(parked)][0]);
    flight.add(animated);
    registerAircraftControlSurfaces(flight, animated);
    const left = animated.getObjectByName('ControlSurface_Aileron_Left');
    const right = animated.getObjectByName('ControlSurface_Aileron_Right');
    const elevator = animated.getObjectByName('ControlSurface_Elevator_Left');
    const flap = animated.getObjectByName('ControlSurface_Flap_Left');
    const neutral = new Quaternion();
    const maneuver = new Vector3(.35, .3, .45).normalize();
    updateAircraftControlSurfaces(flight, 1 / 60, true);
    for (let frame = 1; frame <= 20; frame++) {
      flight.quaternion.setFromAxisAngle(maneuver, frame * .018);
      updateAircraftControlSurfaces(flight, 1 / 60, true, 25);
    }
    assert.ok(left.quaternion.x < 0 && right.quaternion.x > 0);
    assert.ok(elevator.quaternion.x < 0);
    assert.ok(flap.quaternion.x > 0 && flap.quaternion.angleTo(neutral) < 25 * Math.PI / 180);
    assert.ok(parked.getObjectByName(left.name).quaternion.equals(neutral));
    for (let frame = 0; frame < 100; frame++) updateAircraftControlSurfaces(flight, 1 / 60, true);
    assert.ok(left.quaternion.angleTo(neutral) < .001);
    updateAircraftControlSurfaces(flight, 1 / 60, false);
    assert.ok(flap.quaternion.equals(neutral));
    const [skeleton] = skins(animated);
    skeleton.computeBoneTexture();
    disposeAircraftRig(flight);
    assert.equal(skeleton.boneTexture, null);
  });
}
