import assert from "node:assert/strict";
import test from "node:test";
import { bindingPose, fold, helixShift, pagePosition, turnProgress } from "../src/components/field-notebook/geometry.ts";

test("page shortcuts land on a flat spread at all supported page counts", () => {
  for (let pages = 2; pages <= 5; pages++) {
    for (let open = 0; open < pages; open++) {
      const scroll = pagePosition(open, pages);
      assert(scroll >= 0 && scroll <= 1);
      for (let i = 0; i < pages - 1; i++) {
        assert.equal(turnProgress(scroll, pages, i), i < open ? 1 : 0);
      }
    }
  }
});

test("every punched hole remains on its wire while the sheet moves between the two stacks", () => {
  const radius = 15;
  for (const pages of [2, 5, 6, 12, 30]) {
    const step = Math.min(.85, 8 / pages);
    const center = 2 + pages * step / 2;
    for (let index = 0; index < pages; index++) {
      for (let sample = 0; sample <= 100; sample++) {
        const progress = sample / 100;
        const theta = progress * Math.PI;
        const point = bindingPose(progress * 180, progress, index, pages, radius, center, step);
        const expectedOffset = (2 + (pages - index) * step - center) * (1 - progress)
          + (center - 2 - (index + 1) * step) * progress;
        assert(Math.abs(point.y ** 2 + (point.z - center) ** 2 - radius ** 2) < 1e-9,
          "the hole must lie on the circular cross-section of its binding wire");
        assert(Math.abs(-Math.sin(theta) * point.y + Math.cos(theta) * (point.z - center) - expectedOffset) < 1e-9,
          "the same hole must lie on the current sheet plane");
      }
      const lower = bindingPose(0, 0, index, pages, radius, center, step);
      const upper = bindingPose(180, 1, index, pages, radius, center, step);
      assert(Math.abs(lower.z - (2 + (pages - index) * step)) < 1e-9);
      assert(Math.abs(upper.z - (2 + (index + 1) * step)) < 1e-9);
      assert(lower.y > 0 && upper.y < 0);
    }
  }
});

test("wire travel is continuous through both sides and joins the next spiral turn", () => {
  const pitch = 20;
  const frontOffset = 5.6;
  assert.equal(helixShift(0, pitch, frontOffset), 0);
  assert.equal(helixShift(Math.PI, pitch, frontOffset), frontOffset);
  assert.equal(helixShift(2 * Math.PI, pitch, frontOffset), pitch);
  for (const phase of [-2 * Math.PI, 0, Math.PI, 2 * Math.PI, 4 * Math.PI]) {
    const before = helixShift(phase - 1e-7, pitch, frontOffset);
    const after = helixShift(phase + 1e-7, pitch, frontOffset);
    assert(after > before && after - before < 1e-5,
      "holes crossing the helix joins must not jump sideways");
    assert(Math.abs(helixShift(phase + 2 * Math.PI, pitch, frontOffset) - helixShift(phase, pitch, frontOffset) - pitch) < 1e-9);
  }
});

test("at most one leaf turns at a time, including on reverse scroll", () => {
  for (let step = 0; step <= 1000; step++) {
    const progress = Array.from({ length: 4 }, (_, i) => turnProgress(step / 1000, 5, i));
    assert(progress.filter(p => p > 0 && p < 1).length <= 1);
    assert.deepEqual(progress, [...progress].sort((a, b) => b - a));
  }
});

test("binding, bend and shadow follow turn direction without piercing the covers", () => {
  assert.deepEqual(fold(.5, 0, 1, 0).angles, [90, 90, 90]);
  assert.deepEqual(fold(.5, 1, 1, 0).angles, [124, 107, 90]);
  assert.deepEqual(fold(.5, 1, -1, 0).angles, [56, 73, 90]);
  for (const direction of [-1, 1]) {
    for (const bounce of [-10, 0, 10]) {
      for (let i = 0; i <= 100; i++) {
        const { angles, shadow } = fold(i / 100, 2, direction, bounce);
        assert(angles.every(angle => angle >= 0 && angle <= 180));
        assert(shadow >= 0 && shadow <= 1);
      }
    }
  }
});
