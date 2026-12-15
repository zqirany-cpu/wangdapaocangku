import assert from 'node:assert/strict';
import test from 'node:test';
import { fitLanyardImage, lanyardTextLayout, lanyardTextureSize, wrapLanyardText } from '../src/lib/lanyard-card.ts';
import { createLanyardConfig } from '@folio/shared';

test('avatar cover crops and contain letterboxes centrally without changing source aspect ratio', () => {
  assert.deepEqual(fitLanyardImage(400, 200, 10, 20, 100, 100, 'cover'), { x: -40, y: 20, width: 200, height: 100 });
  assert.deepEqual(fitLanyardImage(400, 200, 10, 20, 100, 100, 'contain'), { x: 10, y: 45, width: 100, height: 50 });
  assert.deepEqual(fitLanyardImage(200, 400, 10, 20, 100, 100, 'cover'), { x: 10, y: -30, width: 100, height: 200 });
  for (const fit of ['cover', 'contain'] as const) {
    const result = fitLanyardImage(641, 1039, 50, 60, 212, 143, fit);
    assert(Math.abs(result.width / result.height - 641 / 1039) < 1e-12);
    assert.equal(result.x + result.width / 2, 156);
    assert.equal(result.y + result.height / 2, 131.5);
  }
});

test('texture follows the model aspect ratio in both orientations with a 4096 pixel long edge', () => {
  assert.deepEqual(lanyardTextureSize(2.25, 1.6), { width: 4096, height: 2913 });
  assert.deepEqual(lanyardTextureSize(1.6, 2.25), { width: 2913, height: 4096 });
  assert.deepEqual(lanyardTextureSize(6, 0.5), { width: 4096, height: 341 });
  assert.deepEqual(lanyardTextureSize(2.25, 1.6, 1024), { width: 1024, height: 728 });
});

test('text wrapping preserves explicit blank lines, unicode and user line limits', () => {
  const measure = (line: string) => Array.from(line).length * 10;
  assert.deepEqual(wrapLanyardText('甲乙丙\n\n丁戊', 20, measure), ['甲乙', '丙', '', '丁戊']);
  assert.deepEqual(wrapLanyardText('ABCD\nEF', 20, measure, 2), ['AB', 'CD']);
  assert.deepEqual(wrapLanyardText('A𠮷B', 10, measure), ['A', '𠮷', 'B']);
});

test('preview selection bounds use the same font, line spacing and letter spacing as the texture', () => {
  const ctx = { font: '', measureText: (line: string) => ({ width: Array.from(line).length * 10 }) } as CanvasRenderingContext2D;
  const text = { ...createLanyardConfig().front.texts[0]!, content: 'ABCD', fontSize: 20, width: 35 / 1024, letterSpacing: 5, lineHeight: 1.5, maxLines: 2 };
  const result = lanyardTextLayout(ctx, text);
  assert.deepEqual(result.lines, ['AB', 'CD']);
  assert.equal(result.measure('AB'), 25);
  assert.equal(result.height, 60);
  assert.equal(ctx.font, `${text.fontWeight} 20px ${text.fontFamily}`);
});
