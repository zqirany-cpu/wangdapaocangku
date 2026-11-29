import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare } from 'miniflare';
import { readFile, readdir } from 'node:fs/promises';
const runtime = new Miniflare({ modules: true, scriptPath: 'dist/server/index.js', compatibilityDate: '2026-07-30', d1Databases: ['DB'], r2Buckets: ['BUCKET'], bindings: { STUDIO_OWNER_EMAIL: 'owner@example.test' } });
after(() => runtime.dispose());
const db = await runtime.getD1Database('DB');
for (const file of (await readdir('drizzle')).filter(name => name.endsWith('.sql')).sort()) {
  for (const statement of (await readFile(`drizzle/${file}`, 'utf8')).split('--> statement-breakpoint')) if (statement.trim()) await db.prepare(statement).run();
  if (file.startsWith('0000_')) {
    await db.prepare('INSERT INTO notes (id, title, body, tone, created_at) VALUES (?, ?, ?, ?, ?)').bind('legacy-note', '升级前的便签', '保留原来的记录', 'rose', '2026-11-01T00:00:00.000Z').run();
    await db.prepare('INSERT INTO images (id, kind, mime, caption, created_at) VALUES (?, ?, ?, ?, ?)').bind('legacy-photo', 'photo', 'image/jpeg', '升级前的照片', '2026-11-01T00:00:00.000Z').run();
    const bucket = await runtime.getR2Bucket('BUCKET');
    await bucket.put('legacy-photo', await readFile('dist/assets/ocean.jpg'), { httpMetadata: { contentType: 'image/jpeg' } });
  }
  if (file.startsWith('0002_')) await db.prepare('INSERT INTO links (id, name, url, icon, created_at) VALUES (?, ?, ?, ?, ?)').bind('legacy-link', '旧平台', 'https://example.com/old', 'book', '2026-11-01T00:00:00.000Z').run();
}
async function send(path, { method = 'GET', data, body, owner = true, origin = 'https://studio.test' } = {}) {
  const headers = { origin };
  if (owner) headers['oai-authenticated-user-email'] = 'owner@example.test';
  if (data !== undefined) headers['content-type'] = 'application/json';
  const request = new Request(`https://studio.test${path}`, { method, headers, body: data !== undefined ? JSON.stringify(data) : body });
  return runtime.dispatchFetch(request.url, { method, headers: Object.fromEntries(request.headers), body: method === 'GET' ? undefined : Buffer.from(await request.arrayBuffer()) });
}
test('owner identity and forbidden management writes', async () => {
  assert.equal((await (await send('/api/studio', { owner: false })).json()).canEdit, false);
  assert.equal((await (await send('/api/studio')).json()).canEdit, true);
  assert.equal((await send('/api/notes', { method: 'POST', owner: false, data: { title: 'x', body: 'y', tone: 'blue' } })).status, 403);
  assert.equal((await send('/api/notes', { method: 'POST', origin: 'https://other.test', data: {} })).status, 403);
});

test('weather city is owner-managed, persists globally and rejects invalid replacement', async () => {
  assert.equal((await (await send('/api/studio')).json()).weatherCity, null);
  const city = { name: '佛山', latitude: 28.3, longitude: 98.6, admin1: '云南', country: '中国' };
  assert.equal((await send('/api/weather-settings', { method: 'PUT', owner: false, data: city })).status, 403);
  assert.equal((await send('/api/weather-settings', { method: 'PUT', origin: 'https://other.test', data: city })).status, 403);
  assert.equal((await send('/api/weather-settings', { method: 'PUT', data: city })).status, 200);
  assert.deepEqual((await (await send('/api/studio', { owner: false })).json()).weatherCity, city);
  for (const data of [null, { ...city, latitude: null }, { ...city, longitude: 181 }, { ...city, name: '' }]) assert.equal((await send('/api/weather-settings', { method: 'PUT', data })).status, 400);
  assert.deepEqual((await (await send('/api/studio')).json()).weatherCity, city);
});

test('announcements support owner CRUD, public reading and preserve the existing profile', async () => {
  const before = await (await send('/api/studio')).json();
  assert.deepEqual(before.announcements, []);
  const content = { title: '工作室公告', body: '第一段\n第二段 <b>保留原文</b>' };
  assert.equal((await send('/api/announcements', { method: 'POST', owner: false, data: content })).status, 403);
  assert.equal((await send('/api/announcements', { method: 'POST', origin: 'https://other.test', data: content })).status, 403);
  for (const data of [null, { ...content, title: ' ' }, { ...content, title: 'x'.repeat(101) }, { ...content, body: '' }]) assert.equal((await send('/api/announcements', { method: 'POST', data })).status, 400);
  const created = await send('/api/announcements', { method: 'POST', data: content }); assert.equal(created.status, 201);
  const { id } = await created.json();
  let notices = (await (await send('/api/studio', { owner: false })).json()).announcements;
  assert.equal(notices[0].body, content.body);
  const createdAt = notices[0].created_at;
  assert.equal((await send(`/api/announcements/${id}`, { method: 'PUT', owner: false, data: content })).status, 403);
  assert.equal((await send(`/api/announcements/${id}`, { method: 'DELETE', owner: false })).status, 403);
  assert.equal((await send('/api/announcements/missing', { method: 'PUT', data: content })).status, 404);
  assert.equal((await send(`/api/announcements/${id}`, { method: 'PUT', data: { title: '更新后的标题', body: '更新后的正文' } })).status, 200);
  notices = (await (await send('/api/studio')).json()).announcements;
  assert.equal(notices[0].title, '更新后的标题'); assert.equal(notices[0].body, '更新后的正文'); assert.equal(notices[0].created_at, createdAt);
  assert.equal((await send(`/api/announcements/${id}`, { method: 'DELETE' })).status, 200);
  const after = await (await send('/api/studio')).json();
  assert.deepEqual(after.announcements, []); assert.deepEqual(after.profile, before.profile);
});

test('note migration preserves content and adds optional layout with appearance defaults', async () => {
  const studio = await (await send('/api/studio')).json();
  const note = studio.notes.find(item => item.id === 'legacy-note');
  assert.equal(note.title, '升级前的便签'); assert.equal(note.body, '保留原来的记录');
  assert.equal(note.tone, 'rose'); assert.equal(note.x, null); assert.equal(note.y, null);
  assert.equal(note.background, null); assert.equal(note.pattern, 'plain'); assert.equal(note.shape, 'rounded'); assert.equal(note.rotation, 0);
});

test('custom note positions and design persist and older edits preserve them', async () => {
  const data = { title: '位置与外观', body: '记录', tone: 'blue', x: .25, y: .65, background: '#e1f4e8', pattern: 'grid', shape: 'ticket', rotation: -8 };
  const created = await send('/api/notes', { method: 'POST', data }); assert.equal(created.status, 201);
  const { id } = await created.json();
  const moved = await send(`/api/notes/${id}/position`, { method: 'PUT', data: { x: .8, y: .12 } }); assert.equal(moved.status, 200);
  await send(`/api/notes/${id}`, { method: 'PUT', data: { title: '改过标题', body: '记录', tone: 'blue' } });
  const note = (await (await send('/api/studio')).json()).notes.find(item => item.id === id);
  assert.equal(note.x, .8); assert.equal(note.y, .12); assert.equal(note.background, data.background);
  assert.equal(note.pattern, 'grid'); assert.equal(note.shape, 'ticket'); assert.equal(note.rotation, -8);
  assert.equal((await send(`/api/notes/${id}/position`, { method: 'PUT', owner: false, data: { x: 0, y: 0 } })).status, 403);
  for (const x of [-.1, 1.1, '0.5', null]) assert.equal((await send(`/api/notes/${id}/position`, { method: 'PUT', data: { x, y: .5 } })).status, 400);
  assert.equal((await send('/api/notes/does-not-exist/position', { method: 'PUT', data: { x: .1, y: .1 } })).status, 404);
});

test('invalid note decoration is rejected without corrupting saved notes', async () => {
  const base = { title: '校验便签', body: '内容', tone: 'paper' };
  for (const extra of [{ background: 'url(javascript:alert(1))' }, { pattern: 'unknown' }, { shape: 'unknown' }, { rotation: 30 }, { rotation: 1.5 }, { x: .5 }]) {
    assert.equal((await send('/api/notes', { method: 'POST', data: { ...base, ...extra } })).status, 400);
  }
});

test('platform links validate destinations and icons, persist edits and restrict management', async () => {
  const data = { name: '我的平台', url: 'https://example.com/artist', icon: 'book' };
  assert.equal((await send('/api/links', { method: 'POST', owner: false, data })).status, 403);
  for (const url of ['javascript:alert(1)', 'data:text/html,test', 'file:///test', 'not-a-url', 'https://user:secret@example.com']) {
    assert.equal((await send('/api/links', { method: 'POST', data: { ...data, url } })).status, 400);
  }
  assert.equal((await send('/api/links', { method: 'POST', data: { ...data, icon: '<svg>' } })).status, 400);
  const created = await send('/api/links', { method: 'POST', data }); assert.equal(created.status, 201); const { id } = await created.json();
  assert.equal((await send(`/api/links/${id}`, { method: 'PUT', data: { name: '联系我', url: 'mailto:artist@example.com', icon: 'mail' } })).status, 200);
  const saved = (await (await send('/api/studio', { owner: false })).json()).links.find(item => item.id === id);
  assert.equal(saved.url, 'mailto:artist@example.com'); assert.equal(saved.icon, 'mail'); assert.equal(saved.name, '联系我');
  assert.equal((await send(`/api/links/${id}`, { method: 'DELETE', owner: false })).status, 403);
  assert.equal((await send(`/api/links/${id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await (await send('/api/studio')).json()).links.some(item => item.id === id), false);
});
test('uploaded platform icons persist, preserve legacy links and survive name-only edits', async () => {
  const legacy = (await (await send('/api/studio')).json()).links.find(item => item.id === 'legacy-link');
  assert.equal(legacy.name, '旧平台'); assert.equal(legacy.icon, 'book'); assert.equal(legacy.icon_image, null);
  const bytes = await readFile('dist/assets/ocean.jpg');
  const upload = () => { const form = new FormData(); form.set('file', new File([bytes], 'icon.jpg', { type: 'image/jpeg' })); form.set('kind', 'icon'); return form; };
  assert.equal((await send('/api/images', { method: 'POST', owner: false, body: upload() })).status, 403);
  const response = await send('/api/images', { method: 'POST', body: upload() }); assert.equal(response.status, 201);
  const icon = await response.json();
  const data = { name: '我的图标', url: 'https://example.com/studio', icon: 'link', icon_image: icon.id };
  const created = await send('/api/links', { method: 'POST', data }); assert.equal(created.status, 201); const { id } = await created.json();
  assert.equal((await send(`/api/links/${id}`, { method: 'PUT', data: { name: '改名', url: data.url, icon: 'link' } })).status, 200);
  const studio = await (await send('/api/studio', { owner: false })).json();
  assert.equal(studio.links.find(item => item.id === id).icon_image, icon.id);
  assert.equal(studio.photos.some(item => item.id === icon.id), false);
  const media = await send(`/media/${icon.id}`); assert.equal(media.status, 200); assert.equal(media.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await media.arrayBuffer()), bytes);
  await send(`/api/images/${icon.id}`, { method: 'DELETE' });
  assert.equal((await (await send('/api/studio')).json()).links.find(item => item.id === id).icon_image, null);
});

test('platform icon references reject missing images, gallery photos and invalid formats', async () => {
  const data = { name: '图标校验', url: 'https://example.com', icon: 'link' };
  for (const icon_image of ['missing-icon', 'legacy-photo', 123, '<script>']) assert.equal((await send('/api/links', { method: 'POST', data: { ...data, icon_image } })).status, 400);
  const invalid = new FormData(); invalid.set('file', new File(['<svg></svg>'], 'icon.svg', { type: 'image/svg+xml' })); invalid.set('kind', 'icon');
  assert.equal((await send('/api/images', { method: 'POST', body: invalid })).status, 400);
});

test('profile and notes persist in D1, update and deletion work', async () => {
  assert.equal((await send('/api/profile', { method: 'PUT', data: { name: 'Day Miyoshi', bio: '测试个人介绍' } })).status, 200);
  const created = await (await send('/api/notes', { method: 'POST', data: { title: '灵感', body: '新的记录', tone: 'blue' } })).json();
  await send(`/api/notes/${created.id}`, { method: 'PUT', data: { title: '更新', body: '<script>作为文本</script>', tone: 'paper' } });
  const studio = await (await send('/api/studio')).json();
  assert.equal(studio.profile.bio, '测试个人介绍');
  assert.equal(studio.notes.find(note => note.id === created.id).title, '更新');
  await send(`/api/notes/${created.id}`, { method: 'DELETE' });
  assert.equal((await (await send('/api/studio')).json()).notes.some(note => note.id === created.id), false);
});
test('guestbook accepts visitor text, rejects empty fields and forbids visitor delete', async () => {
  assert.equal((await send('/api/messages', { method: 'POST', owner: false, data: { name: ' ', body: 'hello' } })).status, 400);
  const created = await (await send('/api/messages', { method: 'POST', owner: false, data: { name: '访客', body: '<img src=x onerror=alert(1)>' } })).json();
  assert.equal((await (await send('/api/studio')).json()).messages.find(message => message.id === created.id).body, '<img src=x onerror=alert(1)>');
  assert.equal((await send(`/api/messages/${created.id}`, { method: 'DELETE', owner: false })).status, 403);
  assert.equal((await send(`/api/messages/${created.id}`, { method: 'DELETE' })).status, 200);
});
test('photos and avatars persist in R2; invalid active content is refused', async () => {
  const imageBytes = await readFile('dist/assets/ocean.jpg');
  const upload = async kind => {
    const form = new FormData(); form.set('file', new File([imageBytes], 'photo.jpg', { type: 'image/jpeg' })); form.set('kind', kind); form.set('caption', '测试照片');
    const response = await send('/api/images', { method: 'POST', body: form }); assert.equal(response.status, 201); return response.json();
  };
  const photo = await upload('photo'), avatar = await upload('avatar');
  const studio = await (await send('/api/studio')).json();
  assert.equal(studio.profile.avatar, avatar.id); assert.ok(studio.photos.some(item => item.id === photo.id));
  const file = await send(`/media/${photo.id}`); assert.equal(file.headers.get('content-type'), 'image/jpeg'); assert.deepEqual(Buffer.from(await file.arrayBuffer()), imageBytes);
  const invalid = new FormData(); invalid.set('file', new File(['<svg></svg>'], 'fake.jpg', { type: 'image/jpeg' })); invalid.set('kind', 'photo');
  assert.equal((await send('/api/images', { method: 'POST', body: invalid })).status, 400);
  await send(`/api/images/${photo.id}`, { method: 'DELETE' }); assert.equal((await send(`/media/${photo.id}`)).status, 404);
});
test('audio supports range requests for seamless seeking', async () => {
  const response = await runtime.dispatchFetch('https://studio.test/assets/gymnopedie-1.mp3', { headers: { range: 'bytes=100-199' } });
  assert.equal(response.status, 206); assert.equal((await response.arrayBuffer()).byteLength, 100); assert.match(response.headers.get('content-range'), /^bytes 100-199\//);
});
test('album migration preserves existing photos without reassignment', async () => {
  const studio = await (await send('/api/studio')).json();
  const legacy = studio.photos.find(photo => photo.id === 'legacy-photo');
  assert.equal(legacy.caption, '升级前的照片'); assert.equal(legacy.album_id, null);
  assert.equal((await send('/media/legacy-photo')).status, 200);
});
test('separate albums keep their own photos and enforce owner uploads', async () => {
  assert.equal((await send('/api/albums', { method: 'POST', owner: false, data: { name: '访客创建' } })).status, 403);
  assert.equal((await send('/api/albums', { method: 'POST', data: { name: ' ' } })).status, 400);
  const first = await (await send('/api/albums', { method: 'POST', data: { name: '妆面作品' } })).json();
  const second = await (await send('/api/albums', { method: 'POST', data: { name: '日常记录' } })).json();
  const imageBytes = await readFile('dist/assets/ocean.jpg');
  const upload = async (albumId, owner = true) => {
    const form = new FormData(); form.set('file', new File([imageBytes], 'photo.jpg', { type: 'image/jpeg' })); form.set('kind', 'photo'); form.set('album_id', albumId);
    return send('/api/images', { method: 'POST', body: form, owner });
  };
  const a1 = await (await upload(first.id)).json(), a2 = await (await upload(first.id)).json(), b1 = await (await upload(second.id)).json();
  assert.equal((await upload('does-not-exist')).status, 400);
  assert.equal((await upload(first.id, false)).status, 403);
  const studio = await (await send('/api/studio')).json();
  assert.equal(studio.albums.find(album => album.id === first.id).name, '妆面作品');
  assert.equal(studio.albums.find(album => album.id === second.id).name, '日常记录');
  assert.deepEqual(new Set(studio.photos.filter(photo => photo.album_id === first.id).map(photo => photo.id)), new Set([a1.id, a2.id]));
  assert.deepEqual(studio.photos.filter(photo => photo.album_id === second.id).map(photo => photo.id), [b1.id]);
  await send(`/api/images/${a1.id}`, { method: 'DELETE' });
  const updated = await (await send('/api/studio')).json();
  assert.equal(updated.photos.filter(photo => photo.album_id === first.id).length, 1);
  assert.equal(updated.photos.filter(photo => photo.album_id === second.id).length, 1);
});
