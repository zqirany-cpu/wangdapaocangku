import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import sharp from 'sharp'
import { type Board, type Note } from '@folio/shared'
import { collectPublicMedia, contentDirectory, loadContent, loadPublicContent, resolveMediaFile } from '@folio/shared/server'
import { handleEditorRequest, saveUpload } from '../src/editor-api.ts'
import { EditorError, readBoardDraft, saveBoardDraft, saveBoardLayout, saveModule } from '../src/editor-store.ts'

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'folio-editor-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await cp(contentDirectory, directory, { recursive: true, filter: source => !source.split(/[\\/]/).includes('.local') })
  await writeFile(join(directory, 'playlists.json'), '[]\n')
  return directory
}

async function http(t: TestContext, directory: string) {
  const server = createServer((request, response) => handleEditorRequest(request, response, request.url!.split('?')[0]!, directory))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  const address = server.address()
  assert(address && typeof address === 'object')
  const base = 'http://127.0.0.1:' + address.port + '/api/editor/'
  const headers = { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }
  return {
    base,
    put: (path: string, body: unknown) => fetch(base + path, { method: 'PUT', headers, body: JSON.stringify(body) })
  }
}

function code(expected: number) {
  return (error: unknown) => error instanceof EditorError && error.code === expected
}

test('editor persists both schedule halves, rejects stale writes and duplicate identities or months', async t => {
  const directory = await fixture(t)
  const initial = (await loadContent(directory)).schedule
  const next = initial.map((month, index) => index === 0 ? { ...month, firstStatus: 'free' as const, secondStatus: 'busy' as const } : month)
  const saved = await saveModule(directory, 'schedule', next, initial)
  assert.deepEqual(saved, next)
  await assert.rejects(saveModule(directory, 'schedule', initial, initial), code(409))
  await assert.rejects(saveModule(directory, 'schedule', [...next, next[0]!], next), /标识不能重复/)
  await assert.rejects(saveModule(directory, 'schedule', [...next, { ...next[0]!, id: 'another-month' }], next), /月份不能重复/)
  const visible = (await loadPublicContent(directory)).schedule[0]!
  assert.equal(visible.firstStatus, 'free')
  assert.equal(visible.secondStatus, 'busy')
  assert.equal(visible.first, undefined)
  assert.equal(visible.second, undefined)
  assert.deepEqual((await loadContent(directory)).schedule, next)
})

test('editor saves a complete board layout and every object style together without losing coordinates or layers', async t => {
  const directory = await fixture(t)
  const initial = await loadContent(directory)
  const notes: Note[] = [
    { id: 'styled-text', status: 'published', kind: 'text', text: '完整文字\n第二行', signature: '作者',
      placement: { x: 21.5, y: 39, width: 280, height: 230, rotation: -12, z: 8 },
      style: { paperColor: '#aabbcc', inkColor: '#112233', lined: true, shape: 'ticket', fontFamily: 'Georgia', fontSize: 22, fontWeight: 700, lineHeight: 1.8, textAlign: 'center' } },
    { id: 'styled-image', status: 'published', kind: 'image', image: 'forest.jpg', images: ['forest.jpg', 'coast.jpg'], caption: '双图说明', imageRatio: 1.5,
      placement: { x: 55, y: 60, width: 240, height: 170, rotation: 8, z: 2 }, style: { shape: 'rounded', paperColor: '#ddeeff' } },
    { id: 'styled-magnet', status: 'published', kind: 'magnet', label: '松林', motif: 'pine', motion: false,
      placement: { x: 80, y: 30, width: 100, height: 110, rotation: 26, z: 11 }, style: { paperColor: '#aaccbb', inkColor: '#223344' } }
  ]
  const board: Board = { width: 1400, height: 760, background: { type: 'dots', color: '#eef3f8' } }
  const saved = await saveBoardLayout(directory, { notes, board, expectedNotes: initial.notes, expectedComponents: initial.components })
  const normalized = notes.map((note, index) => ({ ...note, placement: { ...note.placement!, z: [1, 0, 2][index] } }))
  assert.deepEqual(saved.notes, normalized)
  assert.deepEqual(saved.components, { ...initial.components, board })
  const reloaded = await loadContent(directory)
  assert.deepEqual(reloaded.notes, normalized)
  assert.deepEqual(reloaded.components.board, board)
  assert.deepEqual(reloaded.profile, initial.profile)
  assert(collectPublicMedia(reloaded).includes('coast.jpg'))
  await assert.rejects(saveBoardLayout(directory, { notes: initial.notes, board, expectedNotes: initial.notes, expectedComponents: initial.components }), code(409))
  assert.deepEqual((await loadContent(directory)).notes, normalized)
})

test('editor board drafts stay local and missing image references cannot partially replace a published layout', async t => {
  const directory = await fixture(t)
  const initial = await loadContent(directory)
  const publicBefore = await loadPublicContent(directory)
  assert.equal(await readBoardDraft(directory), null)
  const draft = { notes: initial.notes.map(note => note.kind === 'text' ? { ...note, text: '未发布的草稿文字' } : note),
    board: { width: 1300, height: 700, background: { type: 'solid' as const, color: '#ddeeff' } } }
  await saveBoardDraft(directory, draft)
  assert.deepEqual(await readBoardDraft(directory), draft)
  assert.deepEqual(await loadPublicContent(directory), publicBefore)
  await assert.rejects(saveBoardLayout(directory, { notes: draft.notes,
    board: { ...draft.board, background: { type: 'image', image: 'missing-board.jpg' } },
    expectedNotes: initial.notes, expectedComponents: initial.components }), /媒体文件不存在/)
  const after = await loadContent(directory)
  assert.deepEqual(after.notes, initial.notes)
  assert.deepEqual(after.components, initial.components)
})

test('editor stores weather coordinates and background effects independently and preserves the pinboard background', async t => {
  const directory = await fixture(t)
  const initial = await loadContent(directory)
  assert(initial.weather)
  const weather = { ...initial.weather, city: '成都', cityEnglish: 'Chengdu', latitude: 30.67, longitude: 104.06 }
  const background = { ...initial.background, effects: { enabled: true, type: 'drift' as const, intensity: 6, speed: 1.5 } }
  await saveModule(directory, 'weather', weather, initial.weather)
  await saveModule(directory, 'background', background, initial.background)
  const after = await loadContent(directory)
  assert.deepEqual(after.weather, weather)
  assert.deepEqual(after.background, background)
  assert.deepEqual(after.components.board, initial.components.board)
  await assert.rejects(async () => saveModule(directory, 'weather', { ...weather, latitude: 100 }, weather))
  assert.deepEqual((await loadContent(directory)).weather, weather)
})

test('editor creates, edits and deletes Markdown while preserving an existing filename unrelated to its record id', async t => {
  const directory = await fixture(t)
  await rename(join(directory, 'articles', 'along-the-shore.md'), join(directory, 'articles', 'author-chosen-name.md'))
  const initial = (await loadContent(directory)).articles
  const existing = initial.find(article => article.id === 'along-the-shore')!
  const added = { ...existing, id: 'new-entry', title: '新增文章', date: '2026-12-02', body: '第一段\n\n**新增内容**' }
  const changed = initial.map(article => article.id === existing.id ? { ...article, title: '修改标题', body: '编辑后的正文' } : article)
  await saveModule(directory, 'articles', [...changed, added], initial)
  assert((await readdir(join(directory, 'articles'))).includes('author-chosen-name.md'))
  assert(!(await readdir(join(directory, 'articles'))).includes('along-the-shore.md'))
  assert.match(await readFile(join(directory, 'articles', 'author-chosen-name.md'), 'utf8'), /修改标题/)
  const after = (await loadContent(directory)).articles
  assert.equal(after.find(article => article.id === 'new-entry')?.body, added.body)
  await saveModule(directory, 'articles', after.filter(article => article.id !== 'new-entry'), after)
  assert(!(await readdir(join(directory, 'articles'))).includes('new-entry.md'))
  assert.equal((await loadContent(directory)).articles.find(article => article.id === existing.id)?.body, '编辑后的正文')
})

test('editor uploads real image bytes, deduplicates audio by bytes and rejects disguised audio', async t => {
  const directory = await fixture(t)
  const image = await sharp({ create: { width: 4, height: 3, channels: 3, background: '#345678' } }).png().toBuffer()
  const uploaded = await saveUpload(directory, { kind: 'image', filename: '../../任意名称.png', base64: image.toString('base64') })
  assert.match(uploaded.filename, /^image-[a-f0-9-]+\.png$/)
  assert.deepEqual(await readFile(join(directory, 'media', 'images', uploaded.filename)), image)
  const current = await loadContent(directory)
  const source = current.music.find(track => track.audio !== undefined)
  assert(source?.audio)
  const audio = await readFile(await resolveMediaFile(source.audio, directory))
  const extension = extname(source.audio)
  const stored = await saveUpload(directory, { kind: 'audio', filename: '合法音频' + extension, base64: audio.toString('base64') })
  assert.deepEqual(await readFile(await resolveMediaFile(stored.filename, directory)), audio)
  const repeated = await saveUpload(directory, { kind: 'audio', filename: '同一音频' + extension, base64: audio.toString('base64') })
  assert.equal(repeated.filename, stored.filename)
  const before = await readdir(join(directory, 'media'))
  await assert.rejects(saveUpload(directory, { kind: 'audio', filename: 'fake.wav', base64: image.toString('base64') }), /音频内容与文件格式不符/)
  await assert.rejects(saveUpload(directory, { kind: 'image', filename: 'file.exe', base64: image.toString('base64') }), /格式或编码不支持/)
  assert.deepEqual(await readdir(join(directory, 'media')), before)
})

test('editor HTTP rejects unmarked or malformed mutations and confines media reads to safe filenames', async t => {
  const directory = await fixture(t)
  const { base, put } = await http(t, directory)
  const initial = await loadContent(directory)
  const body = JSON.stringify({ records: initial.schedule, expected: initial.schedule })
  assert.equal((await fetch(base + 'schedule', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body })).status, 403)
  assert.equal((await fetch(base + 'schedule', { method: 'PUT', headers: { 'X-Folio-Admin': '1' }, body })).status, 415)
  assert.equal((await fetch(base + 'schedule', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }, body: '{broken' })).status, 400)
  assert.equal((await put('schedule', { records: initial.schedule })).status, 400)
  assert.equal((await fetch(base + 'schedule', { method: 'DELETE' })).status, 405)
  assert.equal((await fetch(base + 'media/missing.jpg')).status, 404)
  assert.equal((await fetch(base + 'media/%2e%2e%2fsite.json')).status, 400)
  const media = await fetch(base + 'media/forest.jpg')
  assert.equal(media.status, 200)
  assert.equal(media.headers.get('content-type'), 'image/jpeg')
  assert.equal(media.headers.get('cache-control'), 'no-store')
  assert.equal(media.headers.get('x-content-type-options'), 'nosniff')
  assert.deepEqual(Buffer.from(await media.arrayBuffer()), await readFile(join(directory, 'media', 'forest.jpg')))
  assert.deepEqual((await loadContent(directory)).schedule, initial.schedule)
})

test('editor retires old playlist endpoints while preserving historical bytes and every song', async t => {
  const directory = await fixture(t)
  const { base, put } = await http(t, directory)
  const initial = await loadContent(directory)
  const history = JSON.stringify([{ id: 'old-list', name: '历史列表', trackIds: initial.music.map(track => track.id) }], null, 2) + '\n'
  await writeFile(join(directory, 'playlists.json'), history)
  assert.equal((await fetch(base + 'playlists')).status, 410)
  assert.equal((await put('playlists', { records: [], expected: [] })).status, 410)
  assert.equal(await readFile(join(directory, 'playlists.json'), 'utf8'), history)
  assert.deepEqual((await loadContent(directory)).music, initial.music)
  assert.equal((await loadPublicContent(directory)).playlists, undefined)
})
