import assert from 'node:assert/strict';
import test from 'node:test';
import { boardPlacement, boardSchema, bringBoardItemToFront, normalizeBoardLayers, canDragBoardItem, commitBoard, defaultBoard, defaultExperience, moveBoardItem, noteImages, noteSchema, redoBoard, resizeBoardItem, rotateBoardItem, undoBoard, type BoardHistory, type Note } from '@folio/shared';

const magnet: Note = { id: 'magnet-one', status: 'published', kind: 'magnet', label: '山野', motif: 'mountain', motion: true, placement: { x: 50, y: 50, width: 100, height: 80, rotation: -5, z: 3 } };

test('visitor movement returns a temporary placement without mutating the saved layout and clamps at the canvas', () => {
  const initial = structuredClone(magnet);
  const position = { ...boardPlacement(magnet, 0, 1), rotation: 0 };
  const moved = moveBoardItem(position, 120, -52, defaultBoard);
  assert.equal(moved.x, 60);
  assert.equal(moved.y, 40);
  assert.deepEqual(magnet, initial);
  assert.notEqual(moved, position);
  const beyond = moveBoardItem(position, 100000, -100000, defaultBoard);
  assert.equal(beyond.x, 100 - 100 * .75 / 1200 * 50);
  assert.equal(beyond.y, 80 * .75 / 520 * 50);
  assert.deepEqual(boardPlacement(magnet, 0, 1), magnet.placement);
});

test('guest interaction switches apply to every item type independently and never disable administrator editing', () => {
  for (const kind of ['text', 'image', 'magnet'] as const) {
    assert.equal(canDragBoardItem(kind, defaultExperience.pinboard), true);
    assert.equal(canDragBoardItem(kind, { ...defaultExperience.pinboard, enabled: false }), false);
    assert.equal(canDragBoardItem(kind, { ...defaultExperience.pinboard, [kind]: false }), false);
    assert.equal(canDragBoardItem(kind, { ...defaultExperience.pinboard, enabled: false }, true), true);
  }
});

test('movement bounds use the full rotated measured rectangle while preserving the original size and layer', () => {
  const position = { x: 50, y: 50, width: 200, rotation: 90, z: 7 };
  const next = moveBoardItem(position, 9999, -9999, defaultBoard, { width: 200, height: 80 });
  assert.ok(Math.abs(next.x - (100 - 80 * .75 / 1200 * 50)) < .00001);
  assert.ok(Math.abs(next.y - 200 * .75 / 520 * 50) < .00001);
  assert.equal(next.height, undefined); assert.equal(next.rotation, 90); assert.equal(next.z, 7);
  assert.equal(position.x, 50);
});

test('resize and rotation retain center and layer, account for the 0.75 display scale, and bound dimensions', () => {
  const position = { ...boardPlacement(magnet, 0, 1), rotation: 0 };
  const resized = resizeBoardItem(position, 75, 30);
  assert.deepEqual(resized, { ...position, width: 300, height: 160 });
  assert.deepEqual(resizeBoardItem(position, -10000, 10000), { ...position, width: 40, height: 1500 });
  assert.equal(rotateBoardItem(position, Math.PI / 2).rotation, 90);
  const rotated = resizeBoardItem({ ...position, rotation: 90 }, -30, 75);
  assert.ok(Math.abs(rotated.width - 300) < .00001);
  assert.ok(Math.abs(rotated.height! - 160) < .00001);
  assert.equal(rotateBoardItem(position, -Math.PI * 4).rotation, -360);
  assert.throws(() => resizeBoardItem({ ...position, height: undefined }, 10, 10), /measured object height/);
});

test('draft serialization preserves every text style, dimensions, rotation and layer and validates invalid styles', () => {
  const note = noteSchema.parse({ id: 'text-one', status: 'published', kind: 'text', text: '第一行\n第二行', signature: '署名', placement: { x: 23.4, y: 64.2, width: 232, height: 143, rotation: 24, z: 9 }, style: { paperColor: '#abcdef', inkColor: '#123456', lined: false, shape: 'ticket', fontFamily: 'KaiTi, serif', fontSize: 22, fontWeight: 700, lineHeight: 1.8, textAlign: 'right' } });
  const draft = { notes: [note], board: { ...defaultBoard, height: 900 } };
  const source = JSON.parse(JSON.stringify(draft));
  assert.deepEqual(noteSchema.parse(source.notes[0]), note);
  assert.deepEqual(boardSchema.parse(source.board), draft.board);
  assert.equal(noteSchema.safeParse({ ...note, style: { fontSize: -10 } }).success, false);
  assert.equal(noteSchema.safeParse({ ...note, placement: { ...note.placement, x: 101 } }).success, false);
});

test('undo and redo restore full snapshots, creating another edit invalidates redo, and saved snapshots are not mutated', () => {
  const initial: BoardHistory = { past: [], present: { notes: [magnet], board: defaultBoard }, future: [] };
  const changed = { notes: [{ ...magnet, placement: moveBoardItem(boardPlacement(magnet, 0, 1), 120, 52, defaultBoard) }], board: { ...defaultBoard, height: 800 } };
  const committed = commitBoard(initial, changed);
  assert.deepEqual(undoBoard(committed).present, initial.present);
  assert.deepEqual(redoBoard(undoBoard(committed)).present, changed);
  assert.deepEqual(commitBoard(undoBoard(committed), { ...initial.present, notes: [] }).future, []);
  assert.equal(initial.present.notes[0].placement?.x, 50);
  assert.equal(commitBoard(initial, structuredClone(initial.present)), initial);
});

test('image sets preserve cover first and deduplicate without changing stored data', () => {
  const note = noteSchema.parse({ id: 'image-one', status: 'published', kind: 'image', image: 'cover.jpg', images: ['detail.jpg', 'cover.jpg', 'second.png'], caption: '多图便签', imageRatio: 1 });
  assert.equal(note.kind, 'image');
  if (note.kind !== 'image') throw new Error('Expected an image note');
  assert.deepEqual(noteImages(note), ['cover.jpg', 'detail.jpg', 'second.png']);
  assert.deepEqual(note.images, ['detail.jpg', 'cover.jpg', 'second.png']);
});

test('automatic layers lift the last dragged object, preserve other relative order and never grow indefinitely', () => {
  const notes: Note[] = [0, 50, 50, 99999].map((z, index) => ({ ...magnet, id: 'item-' + index, placement: { ...magnet.placement!, z } }));
  const original = structuredClone(notes);
  const normalized = normalizeBoardLayers(notes);
  assert.deepEqual(normalized.map(note => note.placement!.z), [0, 1, 2, 3]);
  const lifted = bringBoardItemToFront(notes, 'item-1');
  assert.deepEqual(lifted.map(note => note.placement!.z), [0, 3, 1, 2]);
  let repeated = lifted;
  for (let index = 0; index < 100; index++) repeated = bringBoardItemToFront(repeated, 'item-' + index % 4);
  assert.deepEqual(repeated.map(note => note.placement!.z).sort(), [0, 1, 2, 3]);
  assert.deepEqual(notes, original);
  assert.throws(() => bringBoardItemToFront(notes, 'missing'), /does not exist/);
});
