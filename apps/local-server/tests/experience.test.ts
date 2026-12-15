import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { experienceSchema, musicAlbumsSchema } from '@folio/shared'
import { collectPublicMedia, contentDirectory, filterPublicContent, loadContent, migrateMusicAlbums } from '@folio/shared/server'
import { saveModule } from '../src/editor-store.ts'
import { saveScheduleWindow } from '../src/schedule-window.ts'

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'folio-v21-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await cp(contentDirectory, directory, { recursive: true, filter: file => !file.split(/[\\/]/).includes('.local') })
  return directory
}

test('calendar date overrides survive combined schedule saves and public filtering', async t => {
  const directory = await fixture(t)
  const before = await loadContent(directory)
  const schedule = structuredClone(before.schedule)
  const row = schedule.find(month => month.month === '2026-12')!
  row.days = [{ date: '2026-12-18', availability: 'queued', tags: ['试妆'], note: '下午确认排单' }]
  const saved = await saveScheduleWindow(directory, { schedule, experience: before.experience, expectedSchedule: before.schedule, expectedExperience: before.experience })
  assert.deepEqual(saved.schedule.find(month => month.month === '2026-12')!.days, row.days)
  const fresh = await loadContent(directory)
  assert.deepEqual(filterPublicContent(fresh).schedule.find(month => month.month === '2026-12')!.days, row.days)
  assert.equal(filterPublicContent(fresh).schedule.find(month => month.month === '2026-12')!.first, undefined)
  await assert.rejects(saveScheduleWindow(directory, { schedule: before.schedule, experience: before.experience, expectedSchedule: before.schedule, expectedExperience: before.experience }), /其他窗口修改|已修改/)
  row.days = []
  const removed = await saveScheduleWindow(directory, { schedule, experience: saved.experience, expectedSchedule: saved.schedule, expectedExperience: saved.experience })
  assert.deepEqual(removed.schedule.find(month => month.month === '2026-12')!.days, [])
  assert.deepEqual(removed.experience, before.experience)
});
test('legacy content receives experience defaults and deterministic music albums without duplicating audio', async t => {
  const directory = await fixture(t)
  await rm(join(directory, 'experience.json'))
  await rm(join(directory, 'music-albums.json'))
  const data = await loadContent(directory)
  assert.equal(data.experience.player.width, 350)
  assert.deepEqual(data.experience.pinboard, { enabled: true, text: true, image: true, magnet: true })
  assert.equal(data.experience.intro.replay, 'session')
  assert.equal(data.musicAlbums[0]?.defaultTrackId, data.music[0]?.id)
  assert.deepEqual(data.musicAlbums, (await loadContent(directory)).musicAlbums)
  assert.equal(collectPublicMedia(data).filter(file => file.endsWith('.wav')).length, 1)
})
test('home order migration runs once and keeps later administrator ordering', async t => {
  const directory = await fixture(t)
  const site = JSON.parse(await readFile(join(directory, 'site.json'), 'utf8'))
  delete site.layout.version
  site.layout.sections = ['profile', 'schedule', 'board', 'articles', 'photos']
  await writeFile(join(directory, 'site.json'), JSON.stringify(site))
  const migrated = (await loadContent(directory)).layout
  assert.deepEqual(migrated.sections, ['profile', 'schedule', 'board', 'photos', 'articles'])
  assert.equal(migrated.version, 22)
  const explicit = { ...migrated, sections: ['profile', 'articles', 'photos', 'board'] }
  await saveModule(directory, 'layout', explicit, migrated)
  assert.deepEqual((await loadContent(directory)).layout.sections, explicit.sections)
})
test('legacy albums choose a public cover and default when an earlier song is hidden', () => {
  const track = { artist: '作者', album: '同一专辑', cover: 'hidden-cover.jpg', lyrics: [], audio: 'audio.wav' }
  const albums = migrateMusicAlbums([{ ...track, id: 'hidden', title: '隐藏歌曲', status: 'hidden' }, { ...track, id: 'public', title: '公开歌曲', status: 'published', cover: 'public-cover.jpg' }])
  assert.equal(albums[0]!.status, 'published')
  assert.equal(albums[0]!.cover, 'public-cover.jpg')
  assert.equal(albums[0]!.defaultTrackId, 'public')
})
test('experience settings persist across fresh reads, reject stale writes and cannot execute code', async t => {
  const directory = await fixture(t)
  const initial = await loadContent(directory)
  const next = structuredClone(initial.experience)
  next.intro.enabled = false
  next.player.width = 372
  next.motion.telegram.enabled = false
  next.pinboard.text = false
  next.schedule.barThickness = 5
  await saveModule(directory, 'experience', next, initial.experience)
  assert.deepEqual((await loadContent(directory)).experience, next)
  await assert.rejects(saveModule(directory, 'experience', initial.experience, initial.experience), /其他窗口修改/)
  const after = await loadContent(directory)
  for (const field of ['profile', 'schedule', 'music', 'notes', 'photos', 'articles'] as const) assert.deepEqual(after[field], initial[field])
  assert.equal(experienceSchema.safeParse({ ...next, javascript: 'alert(1)' }).success, false)
  assert.equal(experienceSchema.safeParse({ ...next, player: { ...next.player, width: 900 } }).success, false)
  assert.equal(experienceSchema.safeParse({ ...next, motion: { ...next.motion, photos: { ...next.motion.photos, speed: 0 } } }).success, false)
})
test('music albums preserve track ordering and default references while protecting song deletion', async t => {
  const directory = await fixture(t)
  const initial = await loadContent(directory)
  const source = initial.musicAlbums[0]!
  const next = [{ ...source, id: 'managed-album', name: '后台新增专辑', spineColor: '#223344', spineText: '唱片侧脊' }]
  await saveModule(directory, 'musicAlbums', next, initial.musicAlbums)
  assert.deepEqual((await loadContent(directory)).musicAlbums, next)
  await assert.rejects(saveModule(directory, 'music', [], initial.music), /音乐专辑/)
  const invalid = [{ ...next[0]!, trackIds: ['missing-track'], defaultTrackId: 'missing-track' }]
  await assert.rejects(saveModule(directory, 'musicAlbums', invalid, next), /歌曲不存在/)
  assert.equal(musicAlbumsSchema.safeParse([{ ...next[0]!, defaultTrackId: 'not-in-album' }]).success, false)
  await saveModule(directory, 'musicAlbums', [], next)
  assert.deepEqual((await loadContent(directory)).musicAlbums, [])
})
test('public albums exclude hidden tracks, repair their public default and do not leak hidden covers', async t => {
  const data = await loadContent(await fixture(t))
  const publicAlbumCount = data.musicAlbums.filter(album => album.status === 'published').length
  const track = data.music[0]!
  data.music.push({ ...track, id: 'private-track', status: 'hidden', cover: 'private.jpg' })
  data.musicAlbums[0] = { ...data.musicAlbums[0]!, trackIds: ['private-track', track.id], defaultTrackId: 'private-track' }
  data.musicAlbums.push({ ...data.musicAlbums[0]!, id: 'private-album', status: 'hidden', cover: 'private-album.jpg' })
  const visible = filterPublicContent(data)
  assert.deepEqual(visible.musicAlbums[0]!.trackIds, [track.id])
  assert.equal(visible.musicAlbums[0]!.defaultTrackId, track.id)
  assert.equal(visible.musicAlbums.length, publicAlbumCount)
  assert(!collectPublicMedia(data).some(file => file.startsWith('private')))
})
