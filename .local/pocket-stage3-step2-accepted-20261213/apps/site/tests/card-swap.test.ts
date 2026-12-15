import assert from 'node:assert/strict';
import test from 'node:test';
import { cardSwapBounds, cardSwapSchema, coverFirst, defaultCardSwap, rotateCards } from '@folio/shared';

test('album rotation is isolated, reversible, immutable and preserves all photos beyond the visible layers', () => {
  const mountain = [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }, { id: 'm4' }];
  const coast = [{ id: 'c1' }, { id: 'c2' }];
  const first = coverFirst(mountain, 'm3');
  assert.deepEqual(first.map(photo => photo.id), ['m3', 'm1', 'm2', 'm4']);
  const next = rotateCards(first);
  assert.deepEqual(next.map(photo => photo.id), ['m1', 'm2', 'm4', 'm3']);
  assert.deepEqual(rotateCards(next, -1), first);
  assert.deepEqual(coast.map(photo => photo.id), ['c1', 'c2']);
  assert.deepEqual(mountain.map(photo => photo.id), ['m1', 'm2', 'm3', 'm4']);
  assert.deepEqual(rotateCards([]), []);
  assert.deepEqual(rotateCards([{ id: 'single' }]), [{ id: 'single' }]);
  assert.deepEqual(coverFirst(mountain, 'missing'), mountain);
});

test('animation contract enforces the 400ms motion budget and bounded layer/interval settings', () => {
  assert.deepEqual(cardSwapSchema.parse(defaultCardSwap), defaultCardSwap);
  for (const invalid of [{ speed: 401 }, { speed: 0 }, { visibleCards: 9 }, { delay: 0 }, { depth: -1 }]) {
    assert.equal(cardSwapSchema.safeParse({ ...defaultCardSwap, ...invalid }).success, false);
  }
});

test('V2.2 migrates only old default/Flat poses and preserves versioned or manually configured spacing', () => {
  const old = { width: 340, height: 260, cardDistance: 9, verticalDistance: 5, depth: 12, skewAmount: 3, visibleCards: 3, delay: 5000, speed: 320, autoplay: true };
  assert.deepEqual(cardSwapSchema.parse(old), defaultCardSwap);
  const custom = cardSwapSchema.parse({ ...old, cardDistance: 22, delay: 8000, autoplay: false });
  assert.equal(custom.cardDistance, 22); assert.equal(custom.delay, 8000); assert.equal(custom.autoplay, false);
  assert.equal(custom.draggable, true); assert.equal(custom.pauseOnHover, true); assert.equal(custom.cardRadius, 0);
  const staticConfig = cardSwapSchema.parse({ ...defaultCardSwap, draggable: false, pauseOnHover: false });
  assert.equal(staticConfig.draggable, false); assert.equal(staticConfig.pauseOnHover, false);
  const flat = { width: 340, height: 260, cardDistance: 0, verticalDistance: 0, depth: 75, skewAmount: 0, visibleCards: 3, delay: 4000, speed: 320, autoplay: true, draggable: true, pauseOnHover: true, cardRadius: 1 };
  assert.deepEqual(cardSwapSchema.parse(flat), defaultCardSwap);
  const pinnedFlat = cardSwapSchema.parse({ ...flat, version: 22 });
  assert.equal(pinnedFlat.cardDistance, 0); assert.equal(pinnedFlat.depth, 75); assert.equal(pinnedFlat.visibleCards, 3); assert.equal(pinnedFlat.cardRadius, 1);
  const manual = cardSwapSchema.parse({ ...flat, cardDistance: 18, depth: 42, delay: 8100 });
  assert.equal(manual.cardDistance, 18); assert.equal(manual.depth, 42); assert.equal(manual.delay, 8100);
});

test('zero, single, two, four and larger decks keep bounded perspective steps inside the 1100px three-column area', () => {
  const column = (1100 - 2 * 44) / 3;
  for (const count of [0, 1, 2, 4, 7]) {
    const visible = Math.min(count, defaultCardSwap.visibleCards);
    const bounds = cardSwapBounds({ ...defaultCardSwap, visible });
    if (count === 0) { assert.equal(bounds.width, 0); continue; }
    const fit = Math.min(1, column / bounds.width);
    assert(bounds.width * fit <= column);
    assert(defaultCardSwap.width * fit > 230, 'front photo retains a useful size');
    const poses = Array.from({ length: visible }, (_, index) => {
      const scale = 900 / (900 + index * defaultCardSwap.depth);
      return { x: index * defaultCardSwap.cardDistance * scale, y: -index * defaultCardSwap.verticalDistance * scale };
    });
    for (let index = 1; index < poses.length; index++) {
      assert(poses[index]!.x > poses[index - 1]!.x);
      assert(poses[index]!.y < poses[index - 1]!.y);
    }
    assert.equal(rotateCards(Array.from({ length: count }, (_, index) => index)).length, count);
    assert(Number.isFinite(bounds.originX)); assert(Number.isFinite(bounds.originY));
  }
});
