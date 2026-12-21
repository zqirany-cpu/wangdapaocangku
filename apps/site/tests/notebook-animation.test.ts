import assert from "node:assert/strict";
import test from "node:test";
import { animationSchedule, residentPages } from "../src/components/field-notebook/animation-schedule.ts";
import { pagePosition, turnProgress } from "../src/components/field-notebook/geometry.ts";

test("animation playback order is independent from layer order and supports shared starts", () => {
  const items = [
    { id: "photo", type: "polaroid", animation: { order: 2, withPrevious: false, delay: .2, duration: .4 } },
    { id: "title", type: "text", animation: { order: 0, withPrevious: false, delay: 0, duration: .4 } },
    { id: "sketch", type: "drawing", animation: { order: 1, withPrevious: true, delay: .1, duration: .2 } },
  ];
  const schedule = animationSchedule(items);
  assert.deepEqual(schedule.map(item => item.element.id), ["title", "sketch", "photo"]);
  for (const [index, expected] of [0, .1, .6].entries()) assert(Math.abs(schedule[index].start - expected) < 1e-10);
  assert.deepEqual(schedule.map(item => item.duration), [.4, .2, .4]);
  assert.deepEqual(items.map(item => item.id), ["photo", "title", "sketch"]);
});

test("sequential content waits for every simultaneous item to finish", () => {
  const schedule = animationSchedule([
    { id: "a", type: "text", animation: { order: 0, withPrevious: false, delay: 0, duration: .4 } },
    { id: "b", type: "image", animation: { order: 1, withPrevious: true, delay: .3, duration: .4 } },
    { id: "c", type: "drawing", animation: { order: 2, withPrevious: false, delay: 0, duration: .2 } },
  ]);
  assert.equal(schedule[2].start, .7);
});

test("only neighboring pages need DOM even for large notebooks", () => {
  assert.deepEqual(residentPages(0, 0), []);
  assert.deepEqual(residentPages(0, 1), [0]);
  for (const pages of [2, 5, 50, 500]) {
    for (let active = 0; active < pages; active++) {
      const resident = residentPages(active, pages);
      assert(resident.length <= 5);
      assert(resident.includes(active));
      assert(resident.every(index => index >= 0 && index < pages));
      if (active > 0) assert(resident.includes(active - 1));
      if (active < pages - 1) assert(resident.includes(active + 1));
    }
  }
  assert.equal(pagePosition(0, 1), 0);
  assert.equal(turnProgress(.8, 1, 0), 0);
});
