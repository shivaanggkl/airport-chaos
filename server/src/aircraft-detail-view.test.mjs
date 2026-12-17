import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { measureDetailOrbit } from '../../client/src/aircraft-detail-frame.js';
import { AircraftDetailView } from '../../client/src/aircraft-detail-view.js';

async function aircraftBounds(file) {
  const bytes = readFileSync(new URL(`../../client/public/assets/models/aircraft/${file}.glb`, import.meta.url));
  const { scene } = await new GLTFLoader().register(() => ({
    name: 'geometry-test', loadTexture: () => Promise.resolve(null),
  })).parseAsync(Uint8Array.from(bytes).buffer, '');
  const orbit = measureDetailOrbit(scene);
  const point = new Vector3();
  const project = camera => {
    camera.updateMatrixWorld();
    const bounds = new Box3();
    scene.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      const positions = mesh.geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).sub(orbit.center);
        bounds.expandByPoint(point.project(camera));
      }
    });
    assert.ok(bounds.min.x > -1 && bounds.max.x < 1 && bounds.min.y > -1 && bounds.max.y < 1,
      `${file} must stay inside the preview`);
    return (bounds.max.x - bounds.min.x) / 2;
  };
  return { orbit, project };
}

test('aircraft keep their full-view framing and support 3x close-ups by wheel and pinch', async () => {
  const host = Object.assign(new EventTarget(), { clientWidth: 600, clientHeight: 400, setPointerCapture() {} });
  const send = (name, data) => host.dispatchEvent(Object.assign(new Event(name), data));
  const wheel = deltaY => send('wheel', { deltaY, deltaMode: 0 });
  const widths = [];
  for (const [type, file] of [['trainer', 'trainer'], ['fighter', 'fighter'], ['privateJet', 'private-jet']]) {
    const { orbit, project } = await aircraftBounds(file);
    const view = new AircraftDetailView(host, type);
    const { camera } = view;
    view.frame(orbit.radius, 1.5, orbit.profile);
    const initial = camera.zoom;
    widths.push(project(camera));
    wheel(10000);
    assert.equal(camera.zoom, initial * 0.9);
    project(camera);
    wheel(-10000);
    assert.equal(camera.zoom, initial * 3);
    send('pointerdown', { button: 0, pointerId: 1, clientX: 0, clientY: 0 });
    send('pointerdown', { button: 0, pointerId: 2, clientX: 300, clientY: 0 });
    const pinch = clientX => send('pointermove', { pointerId: 2, clientX, clientY: 0 });
    pinch(100);
    assert.equal(camera.zoom, initial);
    pinch(400);
    assert.equal(camera.zoom, initial * 3);
    pinch(144);
    assert.ok(Math.abs(camera.zoom - initial * 1.08) < 1e-9);
    send('pointerup', { pointerId: 2 });
    for (const aspect of [1.5, 0.7, 2.4]) {
      view.frame(orbit.radius, aspect, orbit.profile);
      for (const clientY of [0, 400, 300, 0]) {
        send('pointermove', { pointerId: 1, clientX: 0, clientY });
        const scale = camera.zoom;
        for (let clientX = 0; clientX <= 1200; clientX += 150) {
          send('pointermove', { pointerId: 1, clientX, clientY });
          assert.equal(camera.zoom, scale, 'yaw must never change the framing');
          project(camera);
        }
      }
    }
    send('pointerup', { pointerId: 1 });
    const lastZoom = camera.zoom;
    view.dispose();
    wheel(10000);
    assert.equal(camera.zoom, lastZoom, 'closed views stop receiving zoom gestures');
  }
  assert.ok(widths[0] > 0.68 && widths[0] < widths[1] && widths[1] < widths[2] && widths[2] > 0.84, widths.join(', '));
});
