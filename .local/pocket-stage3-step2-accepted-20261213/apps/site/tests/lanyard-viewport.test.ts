import assert from 'node:assert/strict';
import test from 'node:test';
// The installed Three.js runtime has no bundled TypeScript declarations.
// @ts-expect-error Runtime projection is deliberately exercised using the installed renderer library.
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { lanyardViewportFrame, type LanyardViewportInput } from '../src/lib/lanyard-projection.ts';

const base: LanyardViewportInput = {
  stageWidth: 330, stageHeight: 410,
  stageRect: { left: 476, top: 92, width: 330, height: 410 },
  viewportWidth: 1440, viewportHeight: 900,
  position: { x: 0, y: 0 }, rotation: 0,
  referenceWidth: 2.25, referenceHeight: 1.6, size: 0.58, fov: 24
};
const near = (actual: number, expected: number) => assert(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function cameras(input: LanyardViewportInput) {
  const frame = lanyardViewportFrame(input);
  const local = new PerspectiveCamera(input.fov, frame.aspect, 0.1, 200);
  local.position.z = frame.cameraDistance;
  local.updateMatrixWorld();
  const full = local.clone();
  full.rotation.z = frame.cameraRoll;
  const v = frame.viewOffset;
  full.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height);
  full.updateProjectionMatrix();
  full.updateMatrixWorld();
  return { local, full };
}

test('full viewport preserves the old stage projection at multiple depths, rotations and window sizes', () => {
  const cases = [base, {
    ...base, rotation: -0.3 * Math.PI / 180,
    stageRect: { left: 475, top: 91, width: 332, height: 412 }
  }, {
    ...base, stageWidth: 280, stageHeight: 410, viewportWidth: 390, viewportHeight: 844,
    rotation: 0.12, position: { x: -24, y: 60 },
    stageRect: { left: 53, top: -106, width: 328, height: 440 }
  }];
  for (const input of cases) {
    const { local, full } = cameras(input);
    for (const [x, y, z] of [[0, 0, 0], [-1.1, 0.8, 0], [0.7, -0.6, 1.2], [-0.2, 1.1, -0.7]]) {
      const old = new Vector3(x, y, z).project(local);
      const dx = old.x * input.stageWidth / 2;
      const dy = -old.y * input.stageHeight / 2;
      const expectedX = input.stageRect.left + input.stageRect.width / 2 + input.position.x
        + dx * Math.cos(input.rotation) - dy * Math.sin(input.rotation);
      const expectedY = input.stageRect.top + input.stageRect.height / 2 + input.position.y
        + dx * Math.sin(input.rotation) + dy * Math.cos(input.rotation);
      const actual = new Vector3(x, y, z).project(full);
      near((actual.x + 1) * input.viewportWidth / 2, expectedX);
      near((1 - actual.y) * input.viewportHeight / 2, expectedY);
    }
  }
});

test('window resizing or page scrolling moves only the intended screen anchor without changing focal length', () => {
  const original = lanyardViewportFrame(base);
  const moved = lanyardViewportFrame({
    ...base, viewportWidth: 1920, viewportHeight: 1080,
    stageRect: { ...base.stageRect, left: base.stageRect.left + 140, top: base.stageRect.top - 80 }
  });
  near(moved.cameraDistance, original.cameraDistance);
  near(moved.viewOffset.offsetX, original.viewOffset.offsetX - 140);
  near(moved.viewOffset.offsetY, original.viewOffset.offsetY + 80);
});

test('dragging to every viewport corner intersects a constant depth plane and projects back to the pointer', () => {
  const { full } = cameras(base);
  const raycaster = new Raycaster();
  const plane = new Plane(new Vector3(0, 0, 1), -0.2);
  for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    raycaster.setFromCamera(new Vector2(x, y), full);
    const point = raycaster.ray.intersectPlane(plane, new Vector3());
    assert(point);
    near(point.z, 0.2);
    const projected = point.clone().project(full);
    near(projected.x, x);
    near(projected.y, y);
  }
});
