import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { createLanyardConfig, lanyardSchema } from '@folio/shared'
import { collectPublicMedia, filterPublicContent, loadContent } from '@folio/shared/server'
import { handleEditorRequest } from '../src/editor-api.ts'
import { EditorError, saveModule } from '../src/editor-store.ts'

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'folio-lanyard-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await Promise.all(['articles', 'projects', 'media'].map(name => mkdir(join(directory, name))))
  await Promise.all(['schedule', 'notes', 'photos', 'music'].map(name => writeFile(join(directory, name + '.json'), '[]')))
  await writeFile(join(directory, 'media', 'avatar.png'), 'image bytes')
  await writeFile(join(directory, 'site.json'), JSON.stringify({
    profile: { id: 'owner', status: 'published', name: '当前名字', englishName: 'Current Owner', role: '画师', introduction: '当前简介', avatar: 'avatar.png' },
    socials: [{ id: 'mail', status: 'published', platform: 'mail', label: 'Email', url: 'mailto:owner@example.org' }], weather: null,
    layout: { id: 'layout', status: 'published', sections: ['profile'] },
    appearance: { id: 'appearance', status: 'published', theme: 'system', siteTitle: '测试' },
    background: { id: 'background', status: 'published', type: 'solid', color: '#F5F6F7' },
    components: { id: 'components', status: 'published', musicPlayer: false, articleLimit: 3, photoLimit: 4 }
  }))
  return directory
}

test('missing lanyard derives current editable profile, socials and desk override without writing content', async t => {
  const directory = await fixture(t)
  const initial = await loadContent(directory)
  assert.equal(initial.lanyard.front.texts.find(text => text.id === 'name')!.content, '当前名字')
  assert.equal(initial.lanyard.front.texts.find(text => text.id === 'email')!.content, 'owner@example.org')
  assert.equal(initial.lanyard.front.avatar.image, 'avatar.png')
  assert.equal(initial.lanyard.width, 2.25)
  assert.equal(initial.lanyard.height, 1.6)
  assert.deepEqual(initial.lanyard, JSON.parse(JSON.stringify(initial.lanyard)))
  await assert.rejects(readFile(join(directory, 'lanyard.json')), { code: 'ENOENT' })
  await writeFile(join(directory, 'desk.json'), JSON.stringify({ ...initial.desk, bioOverride: '桌面专用简介' }))
  assert.equal((await loadContent(directory)).lanyard.front.texts.find(text => text.id === 'bio')!.content, '桌面专用简介')
})

test('lanyard saves independently, persists front/back layout and rejects stale writes and missing media', async t => {
  const directory = await fixture(t)
  const initial = await loadContent(directory)
  const next = structuredClone(initial.lanyard)
  next.width = 3
  next.height = 2
  next.scale = 1.2
  next.finish = 'glossy'
  next.metalColor = '#c49b58'
  next.anchor = 'right'
  next.strap.solid = true
  next.physics = { gravity: 1.4, damping: 0.7, elasticity: 0.3, breeze: 0.1, interactive: false }
  next.position = { x: -120, y: 44 }
  next.front.texts[1]!.content = '修改后的名字'
  next.front.avatar.fit = 'contain'
  next.front.avatar.x = 0.4
  next.back.texts[0]!.content = '独立背面'
  const saved = await saveModule(directory, 'lanyard', next, JSON.parse(JSON.stringify(initial.lanyard)))
  assert.deepEqual(saved, next)
  assert.deepEqual((await loadContent(directory)).lanyard, next)
  assert.deepEqual(JSON.parse(await readFile(join(directory, 'lanyard.json'), 'utf8')), next)
  await assert.rejects(saveModule(directory, 'lanyard', initial.lanyard, initial.lanyard), error => error instanceof EditorError && error.code === 409)
  await assert.rejects(saveModule(directory, 'lanyard', { ...next, front: { ...next.front, backgroundImage: 'missing.png' } }, next), /媒体文件不存在/)
  const after = await loadContent(directory)
  for (const key of ['profile', 'desk', 'photos', 'music', 'schedule', 'socials'] as const) assert.deepEqual(after[key], initial[key])
})

test('lanyard public media includes visible faces and strap and removes unpublished configuration', async t => {
  const data = await loadContent(await fixture(t))
  data.lanyard.front.backgroundImage = 'front.png'
  data.lanyard.back.backgroundImage = 'back.png'
  data.lanyard.strap.image = 'strap.png'
  data.lanyard.back.avatar = { ...data.lanyard.front.avatar, image: 'hidden-avatar.png', visible: false }
  const files = collectPublicMedia(data)
  for (const filename of ['avatar.png', 'front.png', 'back.png', 'strap.png']) assert(files.includes(filename))
  assert(!files.includes('hidden-avatar.png'))
  data.lanyard.status = 'draft'
  assert(!collectPublicMedia(data).includes('front.png'))
  assert(!collectPublicMedia(data).includes('back.png'))
  assert(!collectPublicMedia(data).includes('strap.png'))
  data.lanyard.status = 'published'
  data.profile!.status = 'hidden'
  const publicData = filterPublicContent(data)
  assert.equal(publicData.profile, null)
  assert(!JSON.stringify(publicData.lanyard).includes('当前名字'))
  assert(!JSON.stringify(publicData.lanyard).includes('avatar.png'))
  assert(!collectPublicMedia(data).includes('front.png'))
})

test('lanyard schema rejects invalid dimensions, unsafe media, duplicate text and non-finite position', async t => {
  const config = (await loadContent(await fixture(t))).lanyard
  for (const invalid of [{ ...config, width: 0 }, { ...config, scale: 10 }, { ...config, position: { x: Infinity, y: 0 } },
    { ...config, physics: { ...config.physics, gravity: 4 } }, { ...config, finish: 'unknown' }, { ...config, metalColor: 'red' },
    { ...config, front: { ...config.front, backgroundImage: '../secret.png' } },
    { ...config, front: { ...config.front, texts: [config.front.texts[0], config.front.texts[0]] } },
    { ...config, front: { ...config.front, avatar: { ...config.front.avatar, radius: 1 } } }]) {
    assert.equal(lanyardSchema.safeParse(invalid).success, false)
  }
})

test('lanyard HTTP save uses existing local admin boundary and accepts serialized initial defaults', async t => {
  const directory = await fixture(t)
  const server = createServer((request, response) => handleEditorRequest(request, response, request.url!, directory))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  const address = server.address()
  assert(address && typeof address === 'object')
  const url = 'http://127.0.0.1:' + address.port + '/api/editor/lanyard'
  const before = (await loadContent(directory)).lanyard
  const next = { ...before, scale: 1.3, finish: 'glossy', metalColor: '#c49b58', physics: { ...before.physics, interactive: false }, strap: { ...before.strap, solid: true } }
  const body = JSON.stringify({ records: next, expected: before })
  const denied = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body })
  assert.equal(denied.status, 403)
  const response = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }, body })
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).records, next)
  assert.equal((await loadContent(directory)).lanyard.scale, 1.3)
})


test('legacy card never derives unpublished contact details for the public homepage', async t => {
  const directory = await fixture(t)
  const site = JSON.parse(await readFile(join(directory, 'site.json'), 'utf8'))
  site.socials.unshift({ id: 'hidden-mail', status: 'hidden', platform: 'mail', label: 'private-contact', url: 'mailto:private@example.org' })
  await writeFile(join(directory, 'site.json'), JSON.stringify(site))
  const data = await loadContent(directory)
  const restored = createLanyardConfig(data.profile, site.socials)
  assert.equal(restored.front.texts.find(text => text.id === 'email')!.content, 'owner@example.org')
  assert(!JSON.stringify(restored).includes('private@example.org'))
  assert.equal(data.lanyard.front.texts.find(text => text.id === 'email')!.content, 'owner@example.org')
  assert(!JSON.stringify(filterPublicContent(data)).includes('private@example.org'))
})
