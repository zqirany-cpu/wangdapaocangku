import assert from 'node:assert/strict';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { dev } from 'astro';
import { defaultCardSwap } from '@folio/shared';
import { contentDirectory } from '@folio/shared/server';

test('Astro renders empty/single/multiple untitled albums without demo assets, title placeholders or corner magnifier controls', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'folio-optional-photos-'));
  t.after(() => rm(directory, { recursive: true }));
  await cp(contentDirectory, directory, { recursive: true });
  const source = JSON.stringify(fileURLToPath(import.meta.resolve('@folio/shared/server')).replaceAll('\\', '/'));
  const stub = '\0optional-photo-content';
  const server = await dev({ root: fileURLToPath(new URL('../', import.meta.url)), server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent', vite: { plugins: [{
    name: 'optional-photo-content', enforce: 'pre', resolveId(id) { if (id === '@folio/shared/server') return stub; },
    load(id) { if (id === stub) return `export { collectPublicMedia, resolveMediaFile } from ${source}; import { loadPublicContent as read } from ${source}; export const loadPublicContent = () => read(${JSON.stringify(directory)}); export const mediaDirectory = ${JSON.stringify(join(directory, 'media'))};`; }
  }] } });
  t.after(() => server.stop());
  const origin = 'http://127.0.0.1:' + server.address.port;
  for (const count of [0, 1, 2, 4, 7]) {
    await writeFile(join(directory, 'photos.json'), JSON.stringify({ albums: [{ id: 'test-album', name: '测试相册', status: 'published', coverPhotoId: null, cardSwap: defaultCardSwap }],
      photos: Array.from({ length: count }, (_, index) => ({ id: 'untitled-' + index, albumId: 'test-album', status: 'published', image: 'ridge.jpg' })) }));
    const response = await fetch(origin + '/photos/'); assert.equal(response.status, 200);
    const html = await response.text();
    assert.doesNotMatch(html, /lucide-maximize-2|未命名照片/);
    if (count === 0) { assert.match(html, /暂无展示照片/); assert.doesNotMatch(html, /data-photo-id=/); continue; }
    assert.equal([...html.matchAll(/data-photo-id="untitled-\d+"/g)].length, count);
    assert.equal([...html.matchAll(/class="stack-caption"><\/div>/g)].length, count);
    for (const button of html.matchAll(/<button[^>]*class="swap-image"[^>]*>[\s\S]*?<\/button>/g)) assert.doesNotMatch(button[0], /<svg/);
    const viewer = await fetch(origin + '/photos/view/untitled-0/'); assert.equal(viewer.status, 200);
    assert.doesNotMatch(await viewer.text(), /<h1>|未命名照片|<p>\s*<\/p>/);
  }
});
