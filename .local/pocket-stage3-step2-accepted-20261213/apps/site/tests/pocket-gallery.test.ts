import assert from 'node:assert/strict';
import test from 'node:test';
import { containGalleryRect, galleryMatrix, mixGalleryQuad, rectGalleryQuad, type GalleryQuad } from '../src/components/pocket-camera/PocketGalleryGeometry.ts';
import { PocketPlayback } from '../src/components/pocket-camera/PocketPlayback.ts';

test('perspective matrix maps every image corner exactly to the real screen quadrilateral', () => {
  const quad: GalleryQuad = [{ x: 120, y: 180 }, { x: 350, y: 152 }, { x: 365, y: 310 }, { x: 110, y: 340 }];
  const m = galleryMatrix(quad);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], index) => {
    const denominator = m[3] * u + m[7] * v + m[15];
    assert(Math.abs((m[0] * u + m[4] * v + m[12]) / denominator - quad[index].x) < 1e-8);
    assert(Math.abs((m[1] * u + m[5] * v + m[13]) / denominator - quad[index].y) < 1e-8);
  });
  assert.throws(() => galleryMatrix(Array(4).fill({ x: 1, y: 1 }) as GalleryQuad));
});

test('both animation endpoints and contain fitting work at all requested resolutions and ratios', () => {
  for (const [width, height] of [[1366,768],[1920,1080],[2560,1440],[3840,2160],[683,768],[390,844]]) {
    const box = { x: 50, y: 70, width: width - 100, height: height - 200 };
    for (const [w, h] of [[1600,900],[900,1600],[1200,1200]]) {
      const result = containGalleryRect(box, w, h);
      assert(result.x >= box.x - 1e-8 && result.y >= box.y - 1e-8);
      assert(result.x + result.width <= box.x + box.width + 1e-8);
      assert(result.y + result.height <= box.y + box.height + 1e-8);
      assert(Math.abs(result.width / result.height - w / h) < 1e-8);
      const target = rectGalleryQuad(result), source = rectGalleryQuad({ x: 100, y: 200, width: 80, height: 120 });
      assert.deepEqual(mixGalleryQuad(source, target, 0), source);
      mixGalleryQuad(source, target, 1).forEach((p, i) => { assert(Math.abs(p.x - target[i].x) < 1e-8); assert(Math.abs(p.y - target[i].y) < 1e-8); });
    }
  }
});

test('album expansion preserves the drawn screen state until the transition takes over', () => {
  const playback = new PocketPlayback({ albums: [{ id: 'a', name: '相册', status: 'published', coverPhotoId: 'p' }], photos: [{ id: 'p', albumId: 'a', status: 'published', image: 'p.jpg', title: '', alt: '', date: '' }] });
  playback.enter(); const before = playback.snapshot(); let request: any;
  playback.onExpand = value => { request = value; };
  playback.requestExpand(); assert.equal(request.photoId, 'p'); assert.deepEqual(playback.snapshot(), before);
  playback.expandAlbum('a'); assert.equal(request.albumId, 'a');
  playback.expandDirectory(); assert.equal(request.kind, 'directory');
  let revisions = 0; const unsubscribe = playback.subscribe(() => revisions++);
  playback.updateLibrary({ albums: [], photos: [] }); assert.equal(playback.current, null); assert.equal(revisions, 1);
  unsubscribe(); playback.changed(); assert.equal(revisions, 1);
});
