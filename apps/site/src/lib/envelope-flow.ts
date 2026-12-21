export type EnvelopePhase =
  | 'closed' | 'unsealing' | 'opening' | 'extracting' | 'list'
  | 'to-reading' | 'reading' | 'to-list' | 'returning' | 'closing' | 'resealing';

export type EnvelopeEvent =
  | { type: 'OPEN' | 'ADVANCE' | 'BACK' | 'CLOSE' }
  | { type: 'READ'; noticeId: string };

const nextAnimationPhase: Partial<Record<EnvelopePhase, EnvelopePhase>> = {
  unsealing: 'opening', opening: 'extracting', extracting: 'list',
  'to-reading': 'reading', 'to-list': 'list',
  returning: 'closing', closing: 'resealing', resealing: 'closed'
};

export function isEnvelopeBusy(phase: EnvelopePhase): boolean {
  return phase !== 'closed' && phase !== 'list' && phase !== 'reading';
}

/** Completion events advance one animation only; user input cannot restart an active step. */
export function nextEnvelopePhase(phase: EnvelopePhase, event: EnvelopeEvent): EnvelopePhase {
  if (event.type === 'ADVANCE') return nextAnimationPhase[phase] ?? phase;
  if (isEnvelopeBusy(phase)) return phase;
  if (event.type === 'OPEN' && phase === 'closed') return 'unsealing';
  if (event.type === 'READ' && phase === 'list' && event.noticeId.trim()) return 'to-reading';
  if (event.type === 'BACK' && phase === 'reading') return 'to-list';
  if (event.type === 'CLOSE' && (phase === 'list' || phase === 'reading')) return 'returning';
  return phase;
}

export const envelopeDurations = {
  unsealing: 0.18, opening: 0.32, extracting: 0.36,
  'to-reading': 0.3, 'to-list': 0.28,
  returning: 0.36, closing: 0.32, resealing: 0.18, feedback: 0.14
} as const;

export function envelopeDuration(reducedMotion: boolean, step: keyof typeof envelopeDurations): number {
  return reducedMotion ? 0 : envelopeDurations[step];
}

export interface EnvelopeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The lower leaf folds onto the front. Reserve its perspective expansion at every angle. */
export function envelopeFoldProjection(unfold: number, paperHeight: number) {
  const angle = 180 * (1 - Math.max(0, Math.min(1, unfold)));
  const perspective = Math.max(1200, paperHeight * 2);
  const depth = paperHeight / 2 * Math.sin(angle * Math.PI / 180);
  return { angle, perspective, scale: 1 - depth / perspective };
}

/** A folded sheet must fit inside the pocket before it grows to its reading size. */
export function envelopePocketScale(envelope: EnvelopeRect, paper: EnvelopeRect) {
  const bodyWidth = envelope.width * ENVELOPE_GEOMETRY.body.width / ENVELOPE_GEOMETRY.master.width;
  const bodyHeight = envelope.height * ENVELOPE_GEOMETRY.body.height / ENVELOPE_GEOMETRY.master.height;
  return Math.min(1, bodyWidth * 0.9 / paper.width, bodyHeight * 0.9 / (paper.height / 2));
}

/** Shared artwork coordinates. Home hit bounds use body, not the transparent master canvas. */
export const ENVELOPE_GEOMETRY = {
  master: { width: 1600, height: 1600 },
  body: { x: 100, y: 620, width: 1400, height: 925 },
  flap: { hingeY: 620, tip: { x: 800, y: 1180 }, openedTip: { x: 800, y: 60 } },
  seal: { centerX: 800, centerY: 1140, width: 300, height: 275 },
  paper: { x: 500, y: 640, width: 600, height: 900, extractY: -960 }
} as const;

export interface EnvelopeViewportInput {
  width: number;
  height: number;
  anchorRect?: EnvelopeRect;
}

function centeredRect(width: number, height: number, viewport: EnvelopeViewportInput): EnvelopeRect {
  return { left: (viewport.width - width) / 2, top: (viewport.height - height) / 2, width, height };
}

/** Fits desktop paper formats; narrow screens extend only the repeatable paper and frame edges. */
export function envelopeViewportLayout(input: EnvelopeViewportInput) {
  if (!Number.isFinite(input.width) || !Number.isFinite(input.height) || input.width <= 0 || input.height <= 0) {
    throw new RangeError('信封视口宽高必须为正数。');
  }
  const shortSide = Math.min(input.width, input.height);
  const margin = Math.min(40, Math.max(16, shortSide * 0.025), shortSide / 4);
  const availableWidth = input.width - margin * 2;
  const availableHeight = input.height - margin * 2;
  const geometry = ENVELOPE_GEOMETRY;
  const topExtent = geometry.paper.y + geometry.paper.extractY;
  const bottomExtent = geometry.body.y + geometry.body.height;
  const envelopeVisibleRatio = (bottomExtent - topExtent) / geometry.master.height;
  const envelopeSize = Math.min(560, availableWidth, availableHeight / envelopeVisibleRatio);
  const listWidth = Math.min(460, availableWidth, availableHeight * 2 / 3);
  const flexibleReading = input.width < 700;
  const readingWidth = flexibleReading ? availableWidth : Math.min(1020, availableWidth, availableHeight * 3 / 2);
  const readingHeight = flexibleReading ? Math.min(availableHeight, 760) : readingWidth * 2 / 3;
  const envelopeRect = {
    left: (input.width - envelopeSize) / 2,
    top: (input.height - envelopeSize * envelopeVisibleRatio) / 2 - topExtent / geometry.master.height * envelopeSize,
    width: envelopeSize, height: envelopeSize
  };
  const listRect = centeredRect(listWidth, listWidth * 3 / 2, input);
  const readingRect = centeredRect(readingWidth, readingHeight, input);
  let originEnvelopeRect: EnvelopeRect | undefined;
  if (input.anchorRect) {
    const body = geometry.body;
    const master = geometry.master;
    const scale = input.anchorRect.width / body.width;
    originEnvelopeRect = {
      left: input.anchorRect.left - body.x * scale,
      top: input.anchorRect.top - body.y * scale,
      width: master.width * scale,
      height: master.height * scale
    };
  }
  return { margin, envelopeRect, listRect, readingRect, originEnvelopeRect };
}
