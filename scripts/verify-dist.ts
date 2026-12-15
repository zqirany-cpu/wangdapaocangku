import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectPublicMedia, loadPublicContent } from '@folio/shared/server';
import { envelopeAssetSpecs } from '../apps/site/src/lib/envelope-art-specs.ts';

const dist = fileURLToPath(new URL('../apps/site/dist/', import.meta.url));
const content = await loadPublicContent();
const base = (process.env.BASE_PATH ?? '').replace(/\/$/, '');
const origin = new URL(process.env.SITE_URL || 'http://localhost').origin;
const files = new Set((await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => relative(dist, join(entry.parentPath, entry.name)).split(sep).join('/')));

const pages = ['index.html', 'projects/index.html', 'articles/index.html', 'photos/index.html', 'components/index.html', 'previews/notice-envelope/index.html',
  ...content.photos.map(photo => 'photos/view/' + photo.id + '/index.html')];
const media = collectPublicMedia(content).map(name => 'media/' + name);
const artwork = [
  ...Object.values(envelopeAssetSpecs).map(spec => 'notice-prototype/' + spec.file + '.svg'),
  ...Object.values(envelopeAssetSpecs).map(spec => 'notice-art/' + spec.file + '.png').filter(path => files.has(path))
];
const allowed = new Set([...pages, ...media, ...artwork, 'favicon.svg']);
for (const path of allowed) assert(files.has(path), 'Missing public output: ' + path);
for (const path of files) {
  assert(allowed.has(path) || (path.startsWith('_astro/') && !path.endsWith('.map')), 'Unexpected public output: ' + path);
}

for (const path of pages) {
  const html = await readFile(join(dist, path), 'utf8');
  const pageUrl = new URL(base + '/' + path, origin);
  // Check generated HTML attributes, including Astro island hydration modules.
  for (const match of html.matchAll(/\s(?:href|src|component-url|renderer-url)="([^"]+)"/g)) {
    const url = new URL(match[1], pageUrl);
    if (url.origin !== origin) continue;
    assert(url.pathname.startsWith(base + '/'), 'Link outside the Pages base: ' + url.pathname);
    const local = decodeURIComponent(url.pathname.slice(base.length + 1));
    const target = url.pathname.endsWith('/') ? local + 'index.html' : local;
    assert(files.has(target), path + ' references missing file: ' + target);
  }
}
console.log(`Verified ${pages.length} HTML pages, ${media.length} published media files, ${artwork.length} envelope assets and all local HTML asset links.`);
