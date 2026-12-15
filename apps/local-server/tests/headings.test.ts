import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { defaultHeadings, headingSchema, type SectionHeading } from '@folio/shared'
import { readHeadingOverrides } from '@folio/shared/server'
import { saveHeading } from '../src/heading-api.ts'

test('keeps independent module settings, detects stale edits and resets to design defaults', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'folio-heading-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  assert.deepEqual(await readHeadingOverrides(directory), {})
  const edited: SectionHeading = { primary: { text: '档期', visible: true, font: 'Georgia', size: 28,
    color: '#235678', darkColor: '#c0d7ef' }, secondary: { text: 'Bookings', visible: false }, align: 'center' }
  const [first, second] = await Promise.all([
    saveHeading(directory, 'schedule', defaultHeadings.schedule, edited),
    saveHeading(directory, 'photos', defaultHeadings.photos, edited)
  ])
  assert(first && second)
  assert.equal(await saveHeading(directory, 'schedule', defaultHeadings.schedule, null), false)
  assert.deepEqual((await readHeadingOverrides(directory)).schedule, edited)
  assert.equal(await saveHeading(directory, 'schedule', edited, null), true)
  assert.deepEqual(JSON.parse(await readFile(join(directory, 'headings.json'), 'utf8')), { photos: edited })
  assert.equal(headingSchema.safeParse({ ...edited, align: 'sideways' }).success, false)
})

