import type { Board, Note } from './schema.ts';
import type { GuestInteraction } from './experience.ts';

export const boardItemScale = .75;
export type Placement = NonNullable<Note['placement']>;
const defaults = { text: { width: 212, height: 150, rotation: -4 }, image: { width: 174, height: 132, rotation: 5 }, magnet: { width: 94, height: 87, rotation: -9 } };
export function canDragBoardItem(kind: Note['kind'], interactions: GuestInteraction, editable = false): boolean {
  return editable || interactions.enabled && interactions[kind];
}

export function boardPlacement(note: Note, index: number, count: number): Placement {
  if (note.placement) return note.placement;
  return { ...defaults[note.kind], x: 12 + 76 * (index + .5) / Math.max(1, count), y: [40, 58, 34][index % 3], z: index };
}

export function moveBoardItem(placement: Placement, dx: number, dy: number, board: Board, measured?: { width: number; height: number }): Placement {
  const width = measured ? measured.width : placement.width;
  const height = measured ? measured.height : placement.height === undefined ? placement.width : placement.height;
  const angle = placement.rotation * Math.PI / 180;
  const cosine = Math.abs(Math.cos(angle)), sine = Math.abs(Math.sin(angle));
  const halfWidth = Math.min(50, (width * cosine + height * sine) * boardItemScale / board.width * 50);
  const halfHeight = Math.min(50, (width * sine + height * cosine) * boardItemScale / board.height * 50);
  return {
    ...placement,
    x: Math.max(halfWidth, Math.min(100 - halfWidth, placement.x + dx / board.width * 100)),
    y: Math.max(halfHeight, Math.min(100 - halfHeight, placement.y + dy / board.height * 100))
  };
}

export function normalizeBoardLayers(notes: Note[]): Note[] {
  const layers = notes.map((note, index) => ({ id: note.id, z: boardPlacement(note, index, notes.length).z, index }))
    .sort((a, b) => a.z - b.z || a.index - b.index);
  const ranks = new Map(layers.map((item, index) => [item.id, index]));
  return notes.map((note, index) => ({ ...note, placement: { ...boardPlacement(note, index, notes.length), z: ranks.get(note.id)! } }));
}

export function bringBoardItemToFront(notes: Note[], id: string): Note[] {
  if (!notes.some(note => note.id === id)) throw new Error('The board object does not exist.');
  const ordered = normalizeBoardLayers(notes);
  const top = ordered.length - 1;
  const previous = ordered.find(note => note.id === id)!.placement!.z;
  return ordered.map(note => ({ ...note, placement: { ...note.placement!, z: note.id === id ? top : note.placement!.z > previous ? note.placement!.z - 1 : note.placement!.z } }));
}

export function resizeBoardItem(placement: Placement, dx: number, dy: number): Placement {
  if (placement.height === undefined) throw new Error('Resize requires the measured object height.');
  const angle = placement.rotation * Math.PI / 180;
  const localX = dx * Math.cos(angle) + dy * Math.sin(angle);
  const localY = -dx * Math.sin(angle) + dy * Math.cos(angle);
  return { ...placement, width: Math.max(40, Math.min(1500, placement.width + 2 * localX / boardItemScale)), height: Math.max(40, Math.min(1500, placement.height + 2 * localY / boardItemScale)) };
}

export function rotateBoardItem(placement: Placement, radians: number): Placement {
  return { ...placement, rotation: Math.max(-360, Math.min(360, Math.round(placement.rotation + radians * 180 / Math.PI))) };
}

export function noteImages(note: Extract<Note, { kind: 'image' }>): string[] {
  return [...new Set([note.image, ...note.images ?? []])];
}

export type BoardSnapshot = { notes: Note[]; board: Board };
export type BoardHistory = { past: BoardSnapshot[]; present: BoardSnapshot; future: BoardSnapshot[] };
export function commitBoard(history: BoardHistory, next: BoardSnapshot): BoardHistory {
  if (JSON.stringify(next) === JSON.stringify(history.present)) return history;
  return { past: [...history.past.slice(-49), history.present], present: next, future: [] };
}
export function undoBoard(history: BoardHistory): BoardHistory {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}
export function redoBoard(history: BoardHistory): BoardHistory {
  const next = history.future[0];
  if (!next) return history;
  return { past: [...history.past, history.present], present: next, future: history.future.slice(1) };
}
