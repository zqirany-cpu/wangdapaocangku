import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import sharp from 'sharp';
import { envelopeAssetSpecs, envelopeRegistration } from '../src/lib/envelope-art-specs.ts';

const assetPath = (file: string) => fileURLToPath(new URL('../public/notice-prototype/' + file + '.svg', import.meta.url));

test('every configured prototype has its exact production canvas and transparency contract', async () => {
  for (const spec of Object.values(envelopeAssetSpecs)) {
    const source = await readFile(assetPath(spec.file));
    const metadata = await sharp(source).metadata();
    assert.equal(metadata.width, spec.width, spec.file + ' width');
    assert.equal(metadata.height, spec.height, spec.file + ' height');
    const stats = await sharp(source).ensureAlpha().stats();
    const alpha = stats.channels[3]!;
    assert.equal(alpha.min, spec.transparent ? 0 : 255, spec.file + ' transparent canvas');
    assert(alpha.max > 0, spec.file + ' must contain visible artwork');
    assert(!/<script|<foreignObject|\son\w+=|javascript:/i.test(source.toString()), spec.file + ' must be passive artwork');
  }
});

test('paper typography safe rectangles never overlap the four decorations or the masthead', () => {
  for (const r of [envelopeRegistration.list, envelopeRegistration.reading]) {
    const safe = r.textSafe;
    const overlaps = (x: number, y: number, width: number, height: number) =>
      x < safe.x + safe.width && x + width > safe.x && y < safe.y + safe.height && y + height > safe.y;
    const near = r.cornerInset, farX = r.width - near - r.cornerSize, farY = r.height - near - r.cornerSize;
    for (const [x, y] of [[near, near], [farX, near], [near, farY], [farX, farY]]) {
      assert.equal(overlaps(x!, y!, r.cornerSize, r.cornerSize), false);
    }
    assert(r.crest.centerY + r.crest.height / 2 < safe.y);
    assert(r.notice.y + r.notice.fontSize * 1.1 < safe.y);
    assert(safe.x > 0 && safe.y > 0 && safe.x + safe.width < r.width && safe.y + safe.height < r.height);
  }
});

test('the generated frame actually leaves the complete HTML reading region transparent', async () => {
  for (const [key, r] of [['listFrame', envelopeRegistration.list], ['readingFrame', envelopeRegistration.reading]] as const) {
    const { data, info } = await sharp(assetPath(envelopeAssetSpecs[key].file)).ensureAlpha().extract({
      left: r.textSafe.x, top: r.textSafe.y, width: r.textSafe.width, height: r.textSafe.height
    }).raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.channels, 4);
    assert(data.every((value, index) => index % 4 !== 3 || value === 0), key + ' cannot paint over live HTML');
  }
});

