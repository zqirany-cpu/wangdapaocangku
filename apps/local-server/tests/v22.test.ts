import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { contentDirectory, loadContent, collectPublicMedia, filterPublicContent, resolveMediaFile } from '@folio/shared/server'
import { saveModule } from '../src/editor-store.ts'
import { saveScheduleWindow } from '../src/schedule-window.ts'
import { sixMonths } from '../../site/src/lib/planner.ts'

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'folio-v22-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await cp(contentDirectory, directory, { recursive: true, filter: file => !file.split(/[\\/]/).includes('.local') })
  return directory
}

test('V2.2 reads legacy introduction and motion without mutating source files or identity', async t => {
  const directory = await fixture(t)
  const sitePath = join(directory, 'site.json')
  const site = JSON.parse(await readFile(sitePath, 'utf8'))
  site.profile.signature = '原第一段。'; site.profile.bio = '原第二段。\n保留换行。'; delete site.profile.introduction
  delete site.profile.avatarShape; delete site.profile.avatarRadius; delete site.appearance.maxWidth
  site.layout.version = 21; site.components.photoLimit = 3
  await writeFile(sitePath, JSON.stringify(site))
  const source = await readFile(sitePath, 'utf8')
  const experiencePath = join(directory, 'experience.json')
  const experience = JSON.parse(await readFile(experiencePath, 'utf8'))
  experience.motion.collaborators = { enabled: false, speed: .5, intensity: 1, delay: .2, repeat: false }; delete experience.motion.telegram
  await writeFile(experiencePath, JSON.stringify(experience))
  const content = await loadContent(directory)
  assert.equal(content.profile?.introduction, '原第一段。\n\n原第二段。\n保留换行。')
  assert.equal(content.profile?.avatar, site.profile.avatar)
  assert.equal(content.profile?.avatarShape, 'circle')
  assert.equal(content.appearance.maxWidth, 1100)
  assert.equal(content.layout.version, 22)
  assert.equal(content.components.photoLimit, 4)
  assert.deepEqual(content.experience.motion.telegram, experience.motion.collaborators)
  assert.equal(Object.hasOwn(content.experience.motion, 'collaborators'), false)
  assert.equal(await readFile(sitePath, 'utf8'), source)
})

test('visual schedule saves a continuous cross-year window and statuses together while preserving history', async t => {
  const directory = await fixture(t)
  const before = await loadContent(directory)
  const experience = structuredClone(before.experience)
  experience.schedule.startMonth = '2027-12'
  const schedule = [...before.schedule, { id: 'schedule-2027-12', status: 'published' as const, month: '2027-12', firstStatus: 'busy' as const, secondStatus: 'free' as const }]
  const input = { schedule, experience, expectedSchedule: before.schedule, expectedExperience: before.experience }
  await saveScheduleWindow(directory, input)
  const after = await loadContent(directory)
  assert.deepEqual(after.schedule.filter(row => before.schedule.some(old => old.id === row.id)), before.schedule)
  assert.equal(after.experience.schedule.startMonth, '2027-12')
  const months = sixMonths(after.experience.schedule.startMonth!, after.schedule.map(row => ({ month: row.month, firstStatus: row.firstStatus === undefined ? 'unset' : row.firstStatus, secondStatus: row.secondStatus === undefined ? 'unset' : row.secondStatus })))
  assert.deepEqual(months.map(row => row.month), ['2027-12', '2028-01', '2028-02', '2028-03', '2028-04', '2028-05'])
  assert.equal(months[0]!.first, 'busy'); assert.equal(months[0]!.second, 'free')
  await assert.rejects(saveScheduleWindow(directory, input), /已修改/)
  const duplicate = [...after.schedule, { ...after.schedule[0]!, id: 'duplicate-month' }]
  await assert.rejects(async () => saveScheduleWindow(directory, { ...input, schedule: duplicate, expectedSchedule: after.schedule, expectedExperience: after.experience }), /不能重复/)
  assert.deepEqual((await loadContent(directory)).schedule, after.schedule)
})

test('social QR and icon media obey publication and reject missing upload references', async t => {
  const directory = await fixture(t)
  const before = await loadContent(directory)
  const source = await resolveMediaFile(before.photos[0]!.image, directory)
  await cp(source, join(directory, 'media', 'public-qr.jpg'))
  await cp(source, join(directory, 'media', 'private-qr.jpg'))
  const socials = [
    { id: 'wechat-public', status: 'published' as const, platform: 'wechat' as const, label: '微信', handle: 'sample-contact', qrCode: 'public-qr.jpg' },
    { id: 'wechat-private', status: 'hidden' as const, platform: 'wechat' as const, label: '私密', handle: 'never-public-contact', qrCode: 'private-qr.jpg' }
  ]
  await saveModule(directory, 'socials', socials, before.socials)
  const after = await loadContent(directory)
  const publicContent = filterPublicContent(after)
  assert.doesNotMatch(JSON.stringify(publicContent), /never-public-contact|private-qr/)
  const media = collectPublicMedia(after)
  assert.ok(media.includes('public-qr.jpg')); assert.ok(!media.includes('private-qr.jpg'))
  await assert.rejects(saveModule(directory, 'socials', [{ ...socials[0], icon: 'missing-icon.jpg' }], after.socials), /媒体文件不存在/)
  assert.deepEqual((await loadContent(directory)).socials, after.socials)
})
