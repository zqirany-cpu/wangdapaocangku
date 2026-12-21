import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { handleNotebookRequest, readNotebook } from '../src/notebook-api.ts'

async function fixture(t: test.TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'folio-notebook-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const server = createServer((request, response) => handleNotebookRequest(request, response, request.url!.split('?')[0]!, directory))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  const address = server.address()
  assert(address && typeof address === 'object')
  const origin = 'http://127.0.0.1:' + address.port
  const put = (document: unknown, headers = { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }) =>
    fetch(origin + '/api/notebook', { method: 'PUT', headers, body: JSON.stringify({ document }) })
  return { directory, origin, put }
}
function document() {
  return {
    version: 3, pages: 1, paper: 'lines', curl: 1, speed: 1, tilt: 30,
    colors: { carta: '#fff6e8' }, text: { studio: 'Test' }, sketches: [], assets: [],
    pageData: [{ id: 'diary-one', title: 'Journal', date: '2026-12-20', createdAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z', templateIndex: null,
      elements: [{ id: 'text-one', type: 'text', content: 'Saved diary', x: .2, y: .3, width: .4, height: .1, rotation: 12,
        fontFamily: 'Georgia', fontSize: 24, fontWeight: 500, color: '#22305c', align: 'left', animation: { order: 0, duration: 1, delay: .2, simultaneous: false } }] }]
  }
}

test('notebook saves on disk, separate readers receive the same data and the previous document is retained', async t => {
  const { directory, origin, put } = await fixture(t)
  assert.deepEqual(await (await fetch(origin + '/api/notebook')).json(), { document: null })
  const first = document()
  const response = await put(first)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { document: first })
  const secondClient = await fetch(origin + '/api/notebook', { headers: { 'Cache-Control': 'no-cache' } })
  assert.deepEqual(await secondClient.json(), { document: first })
  first.pageData[0]!.elements[0]!.content = 'Updated after opening again'
  assert.equal((await put(first)).status, 200)
  assert.deepEqual(await readNotebook(directory), first)
  const backup = JSON.parse(await readFile(join(directory, '.backups', 'field-notebook.previous.json'), 'utf8'))
  assert.equal(backup.pageData[0].elements[0].content, 'Saved diary')
  assert.equal((await readdir(directory)).some(name => name.endsWith('.tmp')), false)
})

test('notebook stores transparent photos and SVG once, serves them unchanged and persists their URLs', async t => {
  const { directory, origin, put } = await fixture(t)
  const png = await sharp({ create: { width: 2, height: 2, channels: 4, background: { r: 120, g: 30, b: 60, alpha: .25 } } }).png().toBuffer()
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M1 2L18 16" fill="none" stroke="#123"/></svg>'
  const input = document() as any
  const geometry = { x: .4, y: .5, width: .3, height: .2, rotation: -7, aspectRatio: 1 }
  input.assets = [{ id: 'library', name: 'Ink', src: 'data:image/svg+xml,' + encodeURIComponent(svg) }]
  input.pageData[0].elements.push({ ...geometry, id: 'photo', type: 'polaroid', caption: 'A quiet morning', src: 'data:image/png;base64,' + png.toString('base64'), animation: { order: 2, duration: .4, delay: .1, simultaneous: true } })
  input.pageData[0].elements.push({ ...geometry, id: 'drawing', type: 'drawing', src: input.assets[0].src, svg, color: '#22305c' })
  const response = await put(input)
  assert.equal(response.status, 200)
  const saved = (await response.json()).document
  assert.match(saved.pageData[0].elements[1].src, /^\/api\/notebook\/assets\/[a-f0-9]{64}\.png$/)
  assert.equal(saved.assets[0].src, saved.pageData[0].elements[2].src)
  assert.equal((await readdir(join(directory, 'media', 'notebook'))).length, 2)
  const imageResponse = await fetch(origin + saved.pageData[0].elements[1].src)
  assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()), png)
  const svgResponse = await fetch(origin + saved.assets[0].src)
  assert.equal(await svgResponse.text(), svg)
  assert(svgResponse.headers.get('Content-Security-Policy')!.includes('sandbox'))
  assert.equal((await put(saved)).status, 200)
  assert.deepEqual((await (await fetch(origin + '/api/notebook')).json()).document, saved)
})

test('malformed edits and missing management headers cannot replace a valid saved notebook', async t => {
  const { directory, origin, put } = await fixture(t)
  const input = document()
  assert.equal((await put(input)).status, 200)
  const malformed = structuredClone(input)
  malformed.pages = 3
  assert.equal((await put(malformed)).status, 400)
  const duplicate = structuredClone(input)
  duplicate.pageData.push(duplicate.pageData[0]!)
  assert.equal((await put(duplicate)).status, 400)
  assert.equal((await put(input, { 'Content-Type': 'application/json', 'X-Folio-Admin': '' })).status, 403)
  const invalid = await fetch(origin + '/api/notebook', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }, body: '{bad' })
  assert.equal(invalid.status, 400)
  assert.deepEqual(await readNotebook(directory), input)
  const unsafe = structuredClone(input) as any
  unsafe.pageData[0].elements.push({ id: 'unsafe', type: 'drawing', x: 0, y: 0, width: .2, height: .2, rotation: 0,
    src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') })
  assert.equal((await put(unsafe)).status, 400)
  assert.deepEqual(await readNotebook(directory), input)
  assert.equal((await fetch(origin + '/api/notebook/assets/not-a-file.svg')).status, 400)
})
