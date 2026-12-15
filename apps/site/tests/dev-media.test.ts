import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { dev } from 'astro';
import type { Album } from '@folio/shared';
import { collectPublicMedia, contentDirectory, loadPublicContent, mediaDirectory, readPhotoLibrary, resolveMediaFile } from '@folio/shared/server';

test('serves public media at file URLs in Astro dev on a Pages subpath', async t => {
  const base = '/field-notes';
  const server = await dev({ base, server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' });
  t.after(() => server.stop());
  const origin = 'http://127.0.0.1:' + server.address.port + base;
  const home = await (await fetch(origin + '/')).text();
  assert.match(home, /<div class="profile-copy">[\s\S]*?<div class="profile-planner"/);
  assert.doesNotMatch(home, /planner-title|planner-legend|<section[^>]+aria-label="半年排期"/);
  const segments = [...home.matchAll(/<button[^>]*class="availability"[^>]*data-status="(free|busy|unset)"[^>]*>[\s\S]*?<\/button>/g)];
  assert.equal(segments.length, 12);
  for (const [button, status] of segments) {
    assert.doesNotMatch(button, /\stitle=/);
    if (status === 'unset') assert.doesNotMatch(button, /availability-tip/);
    else assert.match(button, /availability-tip/);
  }
  for (const name of collectPublicMedia(await loadPublicContent())) {
    const response = await fetch(origin + '/media/' + name);
    assert.equal(response.status, 200, name);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(await resolveMediaFile(name)), name);
  }
  const audio = await readFile(join(mediaDirectory, 'ambient.wav'));
  const head = await fetch(origin + '/media/ambient.wav', { method: 'HEAD' });
  assert.equal(head.headers.get('content-length'), String(audio.length));
  assert.equal(head.headers.get('accept-ranges'), 'bytes');
  const part = await fetch(origin + '/media/ambient.wav', { headers: { Range: 'bytes=0-99' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 0-99/${audio.length}`);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), audio.subarray(0, 100));
  const suffix = await fetch(origin + '/media/ambient.wav', { headers: { Range: 'bytes=-10' } });
  assert.equal(suffix.status, 206);
  assert.deepEqual(Buffer.from(await suffix.arrayBuffer()), audio.subarray(-10));
  assert.equal((await fetch(origin + '/media/ambient.wav', { headers: { Range: 'bytes=999999999-' } })).status, 416);
});

test('updates warmed album viewers and media routes immediately after local edits', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'folio-dev-albums-'));
  t.after(() => rm(directory, { recursive: true }));
  await cp(contentDirectory, directory, { recursive: true });
  const library = await readPhotoLibrary(directory);
  const album: Album = { id: 'test-album', name: 'First title', status: 'published', coverPhotoId: null };
  library.albums = [album];
  library.photos = [{
    id: 'first', albumId: album.id, title: 'First photo', alt: 'First', status: 'published', image: 'first.jpg', date: '2026-12-01'
  }];
  const save = () => writeFile(join(directory, 'photos.json'), JSON.stringify(library));
  await save();
  await writeFile(join(directory, 'media', 'first.jpg'), 'first');

  // Redirect only the dev server's data reads to a disposable content copy.
  const source = JSON.stringify(fileURLToPath(import.meta.resolve('@folio/shared/server')).replaceAll('\\', '/'));
  const stub = '\0isolated-album-content';
  const server = await dev({
    server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent', base: '/field-notes',
    vite: { plugins: [{
      name: 'album-test-content', enforce: 'pre',
      resolveId(id) { if (id === '@folio/shared/server') return stub; },
      load(id) {
        if (id === stub) return `export { collectPublicMedia } from ${source};
          import { loadPublicContent as read, resolveMediaFile as resolveFile } from ${source};
          export const loadPublicContent = () => read(${JSON.stringify(directory)});
          export const resolveMediaFile = file => resolveFile(file, ${JSON.stringify(directory)});`;
      }
    }] }
  });
  t.after(() => server.stop());
  const get = (path: string) => fetch('http://127.0.0.1:' + server.address.port + '/field-notes' + path);
  assert.match(await (await get('/photos/view/first/')).text(), /First title/);
  assert.equal(await (await get('/media/first.jpg')).text(), 'first');
  assert.equal((await get('/photos/view/second/')).status, 404);
  assert.equal((await get('/media/second.jpg')).status, 404);

  album.name = 'Renamed album';
  album.coverPhotoId = 'first';
  library.photos.unshift({ ...library.photos[0]!, id: 'second', image: 'second.jpg', title: 'Second photo' });
  await mkdir(join(directory, 'media', 'images'), { recursive: true });
  await writeFile(join(directory, 'media', 'images', 'second.jpg'), 'second');
  await save();
  assert.match(await (await get('/photos/view/second/')).text(), /Second photo/);
  const first = await (await get('/photos/view/first/')).text();
  assert.match(first, /Renamed album/);
  assert.match(first, /href="\/field-notes\/photos\/view\/second\/"/);
  assert.equal(await (await get('/media/second.jpg')).text(), 'second');
  const gallery = await (await get('/photos/')).text();
  assert.match(gallery, /Renamed album/);
  assert.match(gallery, /data-stack-album-id="test-album"/);
  assert.match(gallery, /<div\b(?=[^>]*data-photo-id="first")(?=[^>]*data-front="true")[^>]*>/);
  assert.doesNotMatch(gallery, /<div\b(?=[^>]*data-photo-id="second")(?=[^>]*data-front="true")[^>]*>/);
  assert.doesNotMatch(gallery, /album-switcher|album-choice/);

  library.albums.unshift({ id: 'other-album', name: 'Other album', status: 'published', coverPhotoId: null });
  library.photos.push({ ...library.photos[0]!, id: 'third', albumId: 'other-album', title: 'Third photo', image: 'third.jpg' });
  await writeFile(join(directory, 'media', 'third.jpg'), 'third');
  await save();
  for (const path of ['/', '/photos/']) {
    const html = await (await get(path)).text();
    const decks = [...html.matchAll(/<section class="album-deck"[^>]*data-album-id="([^"]+)"[\s\S]*?<\/section>/g)];
    assert.deepEqual(decks.map(match => match[1]), ['other-album', 'test-album']);
    assert.match(decks[0]![0], /data-photo-id="third"/);
    assert.doesNotMatch(decks[0]![0], /data-photo-id="first"|data-photo-id="second"/);
    assert.match(decks[1]![0], /data-photo-id="first"/);
    assert.doesNotMatch(decks[1]![0], /data-photo-id="third"/);
  }

  album.status = 'hidden';
  await save();
  assert.equal((await get('/photos/view/first/')).status, 404);
  assert.equal((await get('/media/second.jpg')).status, 404);
  assert.doesNotMatch(await (await get('/photos/')).text(), /Renamed album/);
});
