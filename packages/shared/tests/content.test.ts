import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { backgroundSchema, mediaSchema, photoSchema, socialLinkSchema, trackSchema } from '../src/schema.ts';
import { collectPublicMedia, filterPublicContent, loadContent, loadPublicContent } from '../src/server.ts';

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'folio-fixture-'));
  t.after(() => rm(directory, { recursive: true }));
  await Promise.all([
    mkdir(join(directory, 'articles')), mkdir(join(directory, 'projects')),
    ...['schedule', 'notes', 'photos', 'music'].map(name => writeFile(join(directory, name + '.json'), '[]')),
    writeFile(join(directory, 'site.json'), JSON.stringify({
      profile: null, socials: [], weather: null,
      layout: { id: 'layout', status: 'published', sections: ['articles'] },
      appearance: { id: 'appearance', status: 'published', theme: 'system', siteTitle: '测试' },
      background: { id: 'background', status: 'published', type: 'solid', color: '#F5F6F7' },
      components: { id: 'components', status: 'published', musicPlayer: true, articleLimit: 3, photoLimit: 3 }
    }))
  ]);
  return directory;
}

const articleSource = (id: string, status: string) => [
  '\uFEFF---', 'id: ' + id, 'status: ' + status, 'title: 标题', 'englishTitle: Title',
  'date: 2026-11-12', 'cover: ' + id + '.jpg', 'summary: 摘要', '---', '## 原始正文'
].join('\r\n');

test('loads local Markdown and exports only published records and their files', async t => {
  const directory = await fixture(t);
  await Promise.all(['published', 'draft', 'hidden'].map(status => writeFile(
    join(directory, 'articles', status + '.md'), articleSource(status, status)
  )));
  const local = await loadContent(directory);
  const visible = await loadPublicContent(directory);
  assert.equal(local.articles.length, 3);
  assert.deepEqual(visible.articles.map(entry => entry.id), ['published']);
  assert.equal(visible.articles[0]!.body, '## 原始正文');
  assert.equal(visible.articles[0]!.date, '2026-11-12');
  assert.deepEqual(collectPublicMedia(local), ['published.jpg']);
  assert.deepEqual(collectPublicMedia(visible), ['published.jpg']);
  await writeFile(join(directory, 'articles', 'draft.md'), articleSource('draft', 'published'));
  assert.deepEqual(collectPublicMedia(await loadPublicContent(directory)), ['draft.jpg', 'published.jpg']);
});

test('drops unpublished settings, profile, weather, links, notes, schedule, photos and music', async t => {
  const data = await loadContent(await fixture(t));
  const hidden = { id: 'unlisted', status: 'hidden' } as const;
  data.profile = { ...hidden, name: 'unlisted', englishName: 'unlisted', role: 'unlisted', introduction: 'unlisted',
    avatar: 'unlisted.jpg', avatarShape: 'circle', avatarRadius: 20, heroImage: 'unlisted.jpg', heroTitle: 'unlisted', heroCaption: 'unlisted' };
  data.weather = { ...hidden, city: 'unlisted', cityEnglish: 'unlisted', condition: 'unlisted', temperatureC: 22 };
  data.socials.push({ ...hidden, platform: 'website', url: 'https://example.org/', label: 'unlisted' });
  data.schedule.push({ ...hidden, month: '2026-01', first: 'unlisted', second: 'unlisted' });
  data.notes.push({ ...hidden, kind: 'image', image: 'unlisted.jpg', caption: 'unlisted' });
  data.photos.push({ ...hidden, albumId: 'unlisted', image: 'unlisted.jpg', category: 'unlisted', title: 'unlisted',
    englishTitle: 'unlisted', location: 'unlisted', date: '2026-01-01', alt: 'unlisted' });
  data.music.push({ ...hidden, title: 'unlisted', artist: 'unlisted', cover: 'unlisted.jpg', audio: 'unlisted.wav', lyrics: [] });
  data.layout = { ...hidden, sections: [] };
  data.appearance = { ...hidden, theme: 'dark', siteTitle: 'unlisted', maxWidth: 999, navTitle: 'unlisted' };
  data.background = { ...hidden, status: 'draft', type: 'image', color: '#123456', image: 'unlisted.jpg' };
  data.components = { ...hidden, musicPlayer: true, articleLimit: 99, photoLimit: 99 };
  const visible = filterPublicContent(data);
  assert.doesNotMatch(JSON.stringify(visible), /unlisted|#123456|99/);
  assert.deepEqual(collectPublicMedia(data), []);
  assert.equal(visible.profile, null);
  assert.equal(visible.weather, null);
  assert.equal(visible.appearance.theme, 'system');
});

test('rejects duplicate IDs before generating routes', async t => {
  const directory = await fixture(t);
  await Promise.all(['one', 'two'].map(name =>
    writeFile(join(directory, 'articles', name + '.md'), articleSource('same', 'published'))));
  await assert.rejects(loadContent(directory), /Duplicate articles.id: same/);
});

test('keeps historical tasks local and only exports an active board background', async t => {
  const directory = await fixture(t);
  await writeFile(join(directory, 'schedule.json'), JSON.stringify([{
    id: 'historic', status: 'published', month: '2026-12', first: '旧上半月任务', second: '旧下半月任务', secondStatus: 'free'
  }]));
  const local = await loadContent(directory);
  assert.equal(local.schedule[0]!.first, '旧上半月任务');
  const [month] = filterPublicContent(local).schedule;
  assert.deepEqual(month, { id: 'historic', month: '2026-12', status: 'published', firstStatus: 'unset', secondStatus: 'free' });
  local.components.board = { width: 1100, height: 440, background: { type: 'image', image: 'board-paper.jpg' } };
  assert.deepEqual(collectPublicMedia(local), ['board-paper.jpg']);
  local.components.status = 'hidden';
  assert.deepEqual(collectPublicMedia(local), []);
});

test('requires published albums for public photos and never exposes unavailable cover IDs or media', async t => {
  const directory = await fixture(t);
  const photo = { id: 'one', status: 'published', albumId: 'public', image: 'one.jpg', title: '湖', date: '2026-12-01', alt: '湖' };
  const album = { id: 'public', name: '日常', status: 'published', coverPhotoId: 'hidden-cover' };
  await writeFile(join(directory, 'photos.json'), JSON.stringify({
    albums: [album, { ...album, id: 'private', status: 'draft', coverPhotoId: null }],
    photos: [photo, { ...photo, id: 'hidden-cover', image: 'hidden.jpg', status: 'hidden' },
      { ...photo, id: 'hidden-album-photo', image: 'draft.jpg', albumId: 'private' }]
  }));
  const local = await loadContent(directory);
  const visible = filterPublicContent(local);
  assert.deepEqual(visible.albums, [{ ...album, coverPhotoId: null }]);
  assert.deepEqual(visible.photos, [photo]);
  assert.deepEqual(collectPublicMedia(local), ['one.jpg']);
});

test('rejects non-YAML front matter before passing it to the Markdown parser', async t => {
  const directory = await fixture(t);
  await writeFile(join(directory, 'articles', 'other.md'), '---json\n{}\n---\nbody');
  await assert.rejects(loadContent(directory), /expected a plain YAML front matter delimiter/);
});

test('rejects invalid media names, incomplete records, unordered lyrics and unsafe URL schemes', () => {
  assert.equal(mediaSchema.safeParse('../cover.jpg').success, false);
  assert.equal(photoSchema.safeParse({ id: 'incomplete', status: 'published' }).success, false);
  assert.equal(backgroundSchema.safeParse({ id: 'bg', status: 'published', color: '#223344', type: 'image' }).success, false);
  assert.equal(trackSchema.safeParse({
    id: 'track', status: 'published', title: 'Track', artist: 'Artist', cover: 'a.jpg', audio: 'a.wav',
    lyrics: [{ time: 2, text: '后' }, { time: 1, text: '前' }]
  }).success, false);
  assert.equal(socialLinkSchema.safeParse({
    id: 'site', status: 'published', label: 'Site', platform: 'website', url: 'file:///sample'
  }).success, false);
});
