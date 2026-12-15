import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';

test('a press released just outside the deck clears its pending drag and preserves a normal click', () => {
  // Execute the real native handlers without a browser or another DOM dependency.
  const source = readFileSync(new URL('../src/components/ReactBitsCardSwap.tsx', import.meta.url), 'utf8');
  const handler = (start: string, end: string) => source.slice(source.indexOf('const ' + start + ' ='), source.indexOf('const ' + end + ' ='));
  const handlers = stripTypeScriptTypes(handler('onDown', 'onUp') + handler('onUp', 'onClick') + handler('onClick', 'onVisibility'));
  let captured = false, clickCount = 0, canAutoplay = true;
  const state = { order: [0, 1], dragged: false, drag: null as null | { active: boolean } };
  const slot = { getAttribute: () => '0', setPointerCapture: () => { captured = true; } };
  const root = { contains: () => true, style: { cursor: '' }, releasePointerCapture: () => { captured = false; } };
  const settingsRef = { current: { draggable: true, onCardClick: () => clickCount++ } };
  const schedule = () => { canAutoplay = state.drag === null; };
  const create = new Function('state', 'settingsRef', 'root', 'deck', 'count', 'schedule', 'goTo', handlers + '\nreturn { onDown, onUp, onClick };');
  const events = create(state, settingsRef, root, [{ phase: 'rest' }], 2, schedule, () => {});
  const press = { pointerId: 1, button: 0, clientX: 1, clientY: 100, target: { closest: () => slot } };
  events.onDown(press);
  assert.equal(canAutoplay, false);
  // Less than five pixels of travel leaves the root before drag activation.
  // Pointer capture is the mechanism that routes this external release back.
  if (captured) events.onUp({ ...press, type: 'pointerup', clientX: -1 });
  assert.equal(state.drag, null);
  assert.equal(canAutoplay, true);
  assert.equal(clickCount, 0);

  captured = false;
  events.onDown(press);
  events.onUp({ ...press, type: 'pointerup' });
  events.onClick({ target: { closest: () => slot } });
  assert.equal(state.drag, null);
  assert.equal(canAutoplay, true);
  assert.equal(clickCount, 1);
});

test('the real pointer and drawing handlers keep hover feedback for single and multi-photo decks without rotating a single photo', () => {
  const source = readFileSync(new URL('../src/components/ReactBitsCardSwap.tsx', import.meta.url), 'utf8');
  const handler = (start: string, end: string) => source.slice(source.indexOf('const ' + start + ' ='), source.indexOf('const ' + end + ' ='));
  const handlers = stripTypeScriptTypes(handler('onMove', 'onLeave') + handler('write', 'writeStage'));
  for (const count of [1, 2, 4, 7]) {
    const state = { drag: null, tx: 0, ty: 0, px: 0, py: 0, hovered: false, overCard: false, spread: .12 };
    let wakes = 0;
    const style: Record<string, string> = {};
    const element = { style, setAttribute: () => {}, removeAttribute: () => {} };
    const card = { el: element, shade: null, phase: 'rest', x: 0, y: 0, z: 0, r: 0, p: 0, pos: 0 };
    const settings = { parallax: .12, bounds: { width: 440, height: 390 }, visible: Math.min(count, 4), skew: 0, draggable: true };
    const create = new Function('state', 'settingsRef', 'root', 'deck', 'reduce', 'count', 'local', 'clamp', 'wake', 'schedule', 'layerOf', handlers + '\nreturn { onMove, write };');
    const events = create(state, { current: settings }, {}, [card], false, count, () => ({ x: 400, y: 300, w: 440, h: 390 }),
      (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)), () => wakes++, () => {}, () => 1);
    events.onMove({ pointerType: 'mouse', target: { closest: () => element } });
    assert.equal(state.hovered, true); assert(wakes > 0); assert(state.tx > 0); assert(state.ty > 0);
    state.px = state.tx; state.py = state.ty;
    events.write(card, settings);
    assert.match(style.transform!, /translate3d\(0.00px, -4.00px/);
    assert.doesNotMatch(style.transform!, /rotateX\(0.000deg\) rotateY\(0.000deg\)/);
    assert.equal(card.pos, 0);
    assert.equal(state.drag, null);
  }
});
