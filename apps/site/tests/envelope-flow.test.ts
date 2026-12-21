import assert from 'node:assert/strict';
import test from 'node:test';
import {
  envelopeDuration, envelopeDurations, envelopeFoldProjection, envelopePocketScale, ENVELOPE_GEOMETRY, envelopeViewportLayout,
  isEnvelopeBusy, nextEnvelopePhase, type EnvelopePhase, type EnvelopeEvent
} from '../src/lib/envelope-flow.ts';

function advance(phase: EnvelopePhase, count: number): EnvelopePhase {
  for (let step = 0; step < count; step++) phase = nextEnvelopePhase(phase, { type: 'ADVANCE' });
  return phase;
}

const near = (actual: number, expected: number) => assert(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test('opening, reading, returning and resealing follow the physical sequence', () => {
  let phase = nextEnvelopePhase('closed', { type: 'OPEN' });
  assert.equal(phase, 'unsealing');
  phase = nextEnvelopePhase(phase, { type: 'ADVANCE' });
  assert.equal(phase, 'opening');
  phase = nextEnvelopePhase(phase, { type: 'ADVANCE' });
  assert.equal(phase, 'extracting');
  phase = nextEnvelopePhase(phase, { type: 'ADVANCE' });
  assert.equal(phase, 'list');
  phase = nextEnvelopePhase(phase, { type: 'READ', noticeId: 'notice-first' });
  assert.equal(phase, 'to-reading');
  phase = advance(phase, 1);
  assert.equal(phase, 'reading');
  phase = nextEnvelopePhase(phase, { type: 'BACK' });
  assert.equal(phase, 'to-list');
  phase = advance(phase, 1);
  assert.equal(phase, 'list');
  phase = nextEnvelopePhase(phase, { type: 'CLOSE' });
  assert.equal(phase, 'returning');
  phase = advance(phase, 1);
  assert.equal(phase, 'closing');
  phase = advance(phase, 1);
  assert.equal(phase, 'resealing');
  assert.equal(advance(phase, 1), 'closed');
  assert.equal(nextEnvelopePhase('reading', { type: 'CLOSE' }), 'returning');
});

test('busy states ignore repeated input and every stable state rejects invalid actions', () => {
  const busy: EnvelopePhase[] = ['unsealing', 'opening', 'extracting', 'to-reading', 'to-list', 'returning', 'closing', 'resealing'];
  const input: EnvelopeEvent[] = [{ type: 'OPEN' }, { type: 'READ', noticeId: 'notice-other' }, { type: 'BACK' }, { type: 'CLOSE' }];
  for (const phase of busy) {
    assert.equal(isEnvelopeBusy(phase), true);
    for (const event of input) assert.equal(nextEnvelopePhase(phase, event), phase);
  }
  for (const phase of ['closed', 'list', 'reading'] as const) {
    assert.equal(isEnvelopeBusy(phase), false);
    assert.equal(nextEnvelopePhase(phase, { type: 'ADVANCE' }), phase);
  }
  assert.equal(nextEnvelopePhase('list', { type: 'READ', noticeId: '  ' }), 'list');
  assert.equal(nextEnvelopePhase('closed', { type: 'CLOSE' }), 'closed');
  assert.equal(nextEnvelopePhase('closed', { type: 'BACK' }), 'closed');
  assert.equal(nextEnvelopePhase('reading', { type: 'OPEN' }), 'reading');
  assert.equal(nextEnvelopePhase('list', { type: 'OPEN' }), 'list');
});

test('paper layouts fit large, wide, small and zoomed viewports while desktop formats keep their proportions', () => {
  const viewports = [[1920, 1080], [2560, 1440], [1366, 768], [3440, 1440], [390, 844], [900, 600], [683, 384], [320, 480]];
  for (const [width, height] of viewports) {
    const layout = envelopeViewportLayout({ width, height });
    assert(layout.margin >= 16 && layout.margin <= 40);
    for (const rect of [layout.listRect, layout.readingRect]) {
      assert(rect.left >= layout.margin - 1e-8);
      assert(rect.top >= layout.margin - 1e-8);
      assert(rect.left + rect.width <= width - layout.margin + 1e-8);
      assert(rect.top + rect.height <= height - layout.margin + 1e-8);
    }
    near(layout.envelopeRect.width / layout.envelopeRect.height, 1);
    const envelope = layout.envelopeRect;
    const scale = envelope.width / ENVELOPE_GEOMETRY.master.width;
    const drawnPaperTop = envelope.top + (ENVELOPE_GEOMETRY.paper.y + ENVELOPE_GEOMETRY.paper.extractY) * scale;
    const bodyBottom = envelope.top + (ENVELOPE_GEOMETRY.body.y + ENVELOPE_GEOMETRY.body.height) * scale;
    assert(envelope.left >= layout.margin - 1e-8);
    assert(envelope.left + envelope.width <= width - layout.margin + 1e-8);
    assert(drawnPaperTop >= layout.margin - 1e-8);
    assert(bodyBottom <= height - layout.margin + 1e-8);
    near(layout.listRect.width / layout.listRect.height, 2 / 3);
    if (width >= 700) near(layout.readingRect.width / layout.readingRect.height, 3 / 2);
  }
});

test('narrow reading paper fills usable height without shrinking text or decorative assets', () => {
  const full = envelopeViewportLayout({ width: 390, height: 844 });
  near(full.readingRect.width, 358);
  near(full.readingRect.height, 760);
  near(full.readingRect.top, 42);
  const toolbarReserved = envelopeViewportLayout({ width: 390, height: 844 - 104 });
  near(toolbarReserved.readingRect.height, 708);
  near(toolbarReserved.readingRect.top + 52, 68);
  near(toolbarReserved.readingRect.top + 52 + toolbarReserved.readingRect.height, 844 - 68);
  const beforeBreakpoint = envelopeViewportLayout({ width: 699, height: 800 });
  const atBreakpoint = envelopeViewportLayout({ width: 700, height: 800 });
  assert(beforeBreakpoint.readingRect.height > atBreakpoint.readingRect.height);
  near(atBreakpoint.readingRect.width / atBreakpoint.readingRect.height, 3 / 2);
});

test('the opening master maps exactly back to the home body without creating a transparent hit box', () => {
  const anchor = { left: 70, top: 90, width: 280, height: 185 };
  const layout = envelopeViewportLayout({ width: 1366, height: 768, anchorRect: anchor });
  const rect = layout.originEnvelopeRect;
  assert(rect);
  const scale = rect.width / ENVELOPE_GEOMETRY.master.width;
  near(rect.left + ENVELOPE_GEOMETRY.body.x * scale, anchor.left);
  near(rect.top + ENVELOPE_GEOMETRY.body.y * scale, anchor.top);
  near(ENVELOPE_GEOMETRY.body.width * scale, anchor.width);
  near(ENVELOPE_GEOMETRY.body.height * scale, anchor.height);
  near(ENVELOPE_GEOMETRY.flap.hingeY, ENVELOPE_GEOMETRY.body.y);
  assert(ENVELOPE_GEOMETRY.seal.centerX > ENVELOPE_GEOMETRY.body.x);
  assert(ENVELOPE_GEOMETRY.seal.centerX < ENVELOPE_GEOMETRY.body.x + ENVELOPE_GEOMETRY.body.width);
});

test('reduced motion keeps the same sequence with zero movement durations', () => {
  for (const [name, duration] of Object.entries(envelopeDurations)) {
    assert(duration > 0 && duration <= (name === 'feedback' ? 0.2 : 0.4));
    assert.equal(envelopeDuration(false, name as keyof typeof envelopeDurations), duration);
    assert.equal(envelopeDuration(true, name as keyof typeof envelopeDurations), 0);
  }
  assert.equal(advance(nextEnvelopePhase('closed', { type: 'OPEN' }), 3), 'list');
});

test('invalid viewport dimensions are reported instead of producing invisible paper', () => {
  for (const value of [0, -1, Infinity, NaN]) {
    assert.throws(() => envelopeViewportLayout({ width: value, height: 768 }), RangeError);
    assert.throws(() => envelopeViewportLayout({ width: 1366, height: value }), RangeError);
  }
});

test('folded photo paper fits the pocket and its projected edges stay inside the viewport throughout unfolding', () => {
  for (const [width, height] of [[1920, 1080], [1366, 768], [390, 844], [320, 480], [844, 390]]) {
    const layout = envelopeViewportLayout({ width, height });
    const paperHeight = Math.min(900, height - 2 * layout.margin, (width - 2 * layout.margin) / 0.75);
    const paper = { left: (width - paperHeight * 0.75) / 2, top: (height - paperHeight) / 2, width: paperHeight * 0.75, height: paperHeight };
    const pocketScale = envelopePocketScale(layout.envelopeRect, paper);
    const bodyScale = layout.envelopeRect.width / ENVELOPE_GEOMETRY.master.width;
    assert(paper.width * pocketScale < ENVELOPE_GEOMETRY.body.width * bodyScale);
    assert(paper.height / 2 * pocketScale < ENVELOPE_GEOMETRY.body.height * bodyScale);
    near(envelopeFoldProjection(0, paper.height).angle, 180);
    near(envelopeFoldProjection(1, paper.height).angle, 0);
    near(envelopeFoldProjection(1, paper.height).scale, 1);
    for (let step = 0; step <= 180; step++) {
      const fold = envelopeFoldProjection(step / 180, paper.height);
      // Project both the hinge and the free edge, including the earlier pocket-sized stage.
      for (const baseScale of [pocketScale, (pocketScale + 1) / 2, 1]) {
        for (const y of [0, paper.height / 2]) {
          const z = y * Math.sin(fold.angle * Math.PI / 180);
          const projectedHalfWidth = paper.width / 2 * baseScale * fold.scale * fold.perspective / (fold.perspective - z);
          assert(projectedHalfWidth <= paper.width / 2 + 1e-8);
          assert(width / 2 - projectedHalfWidth >= layout.margin - 1e-8);
          assert(width / 2 + projectedHalfWidth <= width - layout.margin + 1e-8);
        }
      }
    }
  }
});
