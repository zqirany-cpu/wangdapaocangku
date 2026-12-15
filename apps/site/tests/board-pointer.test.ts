import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { defaultBoard, defaultExperience, bringBoardItemToFront, normalizeBoardLayers, canDragBoardItem, boardPlacement, moveBoardItem, resizeBoardItem, rotateBoardItem } from '@folio/shared';

test('only the initiating primary pointer can move, release or cancel a board gesture', () => {
  // Exercise the actual React pointer handlers with measured element stand-ins.
  const source = readFileSync(new URL('../src/components/BoardCanvas.tsx', import.meta.url), 'utf8');
  const handlers = stripTypeScriptTypes(source.slice(source.indexOf('function begin('), source.indexOf('function open(')));
  const note = { id: 'text-one', status: 'published', kind: 'text', text: '便签', signature: '署名', placement: { x: 50, y: 50, width: 200, height: 100, rotation: 0, z: 1 } };
  const gesture = { current: null as Record<string, unknown> | null };
  let positions: Record<string, { x: number }> = {}, dragging: string | undefined, commits = 0;
  const element = { offsetWidth: 200, offsetHeight: 100, closest: () => element, setPointerCapture: () => {}, hasPointerCapture: () => true, releasePointerCapture: () => {} };
  const stage = { current: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 520 }) } };
  const create = new Function('gesture', 'suppressClick', 'editable', 'interactions', 'stage', 'positions', 'notes', 'board', 'onSelect', 'setDraggingId', 'setPositions', 'onChange', 'onCommit', 'canDragBoardItem', 'boardPlacement', 'moveBoardItem', 'resizeBoardItem', 'rotateBoardItem', 'bringBoardItemToFront', 'normalizeBoardLayers', 'Element', handlers + '\nreturn {begin,move,end,cancel};');
  const events = create(gesture, { current: false }, true, defaultExperience.pinboard, stage, positions, [note], defaultBoard, () => {},
    (next: string | undefined) => { dragging = next; }, (change: (previous: typeof positions) => typeof positions) => { positions = change(positions); }, undefined, () => commits++,
    canDragBoardItem, boardPlacement, moveBoardItem, resizeBoardItem, rotateBoardItem, bringBoardItemToFront, normalizeBoardLayers, class TestElement {});
  const pointer = (pointerId: number, isPrimary = true, clientX = 100) => ({ pointerId, isPrimary, button: 0, clientX, clientY: 100, target: null, currentTarget: element, stopPropagation: () => {} });
  events.begin(pointer(2, false), note, 0, 'move');
  assert.equal(gesture.current, null);
  events.begin(pointer(1), note, 0, 'move');
  const first = gesture.current as Record<string, unknown> | null;
  assert.equal(first?.pointerId, 1);
  events.begin(pointer(2, false), { ...note, id: 'text-two' }, 0, 'move');
  events.begin(pointer(3, true), { ...note, id: 'text-three' }, 0, 'move');
  assert.equal(gesture.current, first);
  events.move(pointer(2, false, 160));
  events.end(pointer(2, false));
  events.cancel(pointer(3));
  assert.equal(gesture.current, first); assert.deepEqual(positions, {}); assert.equal(commits, 0);
  events.move(pointer(1, true, 160));
  assert.equal(dragging, note.id); assert.equal(positions[note.id].x, 55);
  events.end(pointer(1));
  assert.equal(gesture.current, null); assert.equal(dragging, undefined); assert.equal(commits, 1);
  events.begin(pointer(4), note, 0, 'move');
  events.cancel(pointer(4));
  assert.equal(gesture.current, null); assert.equal(commits, 1);
});
