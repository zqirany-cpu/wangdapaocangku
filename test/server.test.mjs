import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare } from 'miniflare';
import { readFile, readdir } from 'node:fs/promises';
const runtime = new Miniflare({ modules: true, scriptPath: 'dist/server/index.js', compatibilityDate: '2026-07-30', d1Databases: ['DB'], r2Buckets: ['BUCKET'], bindings: { STUDIO_OWNER_EMAIL: 'owner@example.test' } });
after(() => runtime.dispose());
const db = await runtime.getD1Database('DB');
for (const file of (await readdir('drizzle')).filter(name => name.endsWith('.sql')).sort()) {
  for (const statement of (await readFile(`drizzle/${file}`, 'utf8')).split('--> statement-breakpoint')) if (statement.trim()) await db.prepare(statement).run();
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
