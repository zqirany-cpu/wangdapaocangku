import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import sharp from 'sharp'
import { readPhotoLibrary } from '@folio/shared/server'
import { albumActionSchema, defaultCardSwap, type PhotoLibrary } from '@folio/shared'
import { handleAlbumRequest } from '../src/album-api.ts'
import { applyAlbumAction } from '../src/album-store.ts'

async function fixture(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'folio-albums-'))
  t.after(() => rm(dir, { recursive: true }))
  await mkdir(join(dir, 'media'))
  await writeFile(join(dir, 'photos.json'), JSON.stringify(['a', 'b'].map((id, index) => ({
    id, title: id, alt: id, status: 'published', image: id + '.jpg', category: '山野', englishTitle: id, location: id,
    date: '2026-12-0' + (index + 1)
  }))))
  return dir
}

test('migrates legacy records on first edit and preserves album identity, cover, order and contents', async t => {
  const dir = await fixture(t)
  const initial = await readPhotoLibrary(dir)
  const [album] = initial.albums
  assert.deepEqual(initial.photos.map(photo => [photo.id, photo.albumId]), [['b', album.id], ['a', album.id]])
  assert.deepEqual(await readPhotoLibrary(dir), initial)
  assert(Array.isArray(JSON.parse(await readFile(join(dir, 'photos.json'), 'utf8'))))
  await Promise.all([
    applyAlbumAction({ action: 'create', name: '海岸', status: 'published' }, dir),
    applyAlbumAction({ action: 'update', albumId: album.id, name: '森林', coverPhotoId: 'a', status: 'hidden' }, dir)
  ])
  const next = await readPhotoLibrary(dir)
  const [, coast] = next.albums
  assert.deepEqual(next.albums[0], { ...album, name: '森林', status: 'hidden', coverPhotoId: 'a' })
  assert.deepEqual(next.photos, initial.photos)
  await assert.rejects(applyAlbumAction({ action: 'delete', albumId: album.id }, dir), /移至其他相册/)
  await assert.rejects(applyAlbumAction({ action: 'update', albumId: coast.id, coverPhotoId: 'a' }, dir), /本相册/)
  await assert.rejects(applyAlbumAction({ action: 'orderPhotos', albumId: album.id, ids: ['b', 'b'] }, dir), /列表/)
  assert.deepEqual(await readPhotoLibrary(dir), next)
  await applyAlbumAction({ action: 'orderAlbums', ids: [coast.id, album.id] }, dir)
  await applyAlbumAction({ action: 'orderPhotos', albumId: album.id, ids: ['a', 'b'] }, dir)
  const ordered = await readPhotoLibrary(dir)
  assert.deepEqual(ordered.albums.map(a => a.id), [coast.id, album.id])
  assert.deepEqual(ordered.photos.map(p => p.id), ['a', 'b'])
  await applyAlbumAction({ action: 'move', photoId: 'a', albumId: coast.id }, dir)
  await applyAlbumAction({ action: 'move', photoId: 'b', albumId: coast.id }, dir)
  assert.equal((await readPhotoLibrary(dir)).albums[1].coverPhotoId, null)
  const final = await applyAlbumAction({ action: 'delete', albumId: album.id }, dir)
  assert.deepEqual(final.albums, [coast])
  assert.deepEqual(final.photos.map(p => [p.id, p.albumId, p.category]), [['a', coast.id, '山野'], ['b', coast.id, '山野']])
})

test('local HTTP API validates image bytes, stores the upload in the chosen album and serves only photo previews', async t => {
  const dir = await fixture(t)
  const server = createServer((req, res) => handleAlbumRequest(req, res, req.url!, dir))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  const address = server.address()
  assert(address && typeof address === 'object')
  const url = 'http://127.0.0.1:' + address.port + '/api/albums'
  const get = async () => (await fetch(url)).json() as Promise<PhotoLibrary>
  const [album] = (await get()).albums
  const headers = { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }
  const image = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#456' } }).jpeg().toBuffer()
  const action = { action: 'upload', albumId: album.id, title: '展厅', alt: '灰蓝色', filename: '图.jpg', base64: image.toString('base64') }
  const post = (data: object) => fetch(url, { method: 'POST', headers, body: JSON.stringify(data) })
  assert.equal((await fetch(url, { method: 'POST', body: '{}' })).status, 403)
  assert.equal((await post({ ...action, filename: '图.png' })).status, 415)
  assert.equal((await post({ ...action, base64: Buffer.from('invalid image').toString('base64') })).status, 415)
  assert.deepEqual(await readdir(join(dir, 'media')), [])
  const response = await post(action)
  assert.equal(response.status, 200)
  const data = await get()
  assert.equal(data.photos.length, 3)
  const photo = data.photos[2]
  assert.equal(photo.albumId, album.id)
  assert.equal(photo.title, '展厅')
  assert.deepEqual(await readFile(join(dir, 'media', 'images', photo.image)), image)
  const preview = await fetch(url + '/media/' + photo.id)
  assert.equal(preview.headers.get('content-type'), 'image/jpeg')
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()), image)
  assert.equal((await fetch(url + '/media/no-such-photo')).status, 404)
})

test('persists independent animation settings and photo metadata; deleting a cover clears only its reference', async t => {
  const dir = await fixture(t)
  const [album] = (await readPhotoLibrary(dir)).albums
  const created = await applyAlbumAction({ action: 'create', name: '日常', status: 'published' }, dir)
  const second = created.albums[1]
  const config = { ...defaultCardSwap, width: 280, delay: 2400, autoplay: false }
  await applyAlbumAction({ action: 'update', albumId: album.id, cardSwap: config, coverPhotoId: 'a' }, dir)
  await applyAlbumAction({ action: 'updatePhoto', photoId: 'a', title: '更新名称', alt: '山间', description: '完整说明\n第二行', status: 'published' }, dir)
  const saved = await readPhotoLibrary(dir)
  assert.deepEqual(saved.albums[0].cardSwap, config)
  assert.equal(saved.albums[1].cardSwap, undefined)
  assert.equal(saved.photos.find(photo => photo.id === 'a')?.description, '完整说明\n第二行')
  const after = await applyAlbumAction({ action: 'deletePhoto', photoId: 'a' }, dir)
  assert.equal(after.albums[0].coverPhotoId, null)
  assert.deepEqual(after.albums[1], second)
  assert.deepEqual(after.photos.map(photo => photo.id), ['b'])
  assert.equal(albumActionSchema.safeParse({ action: 'update', albumId: album.id, cardSwap: { ...config, speed: 401 } }).success, false)
  assert.equal(albumActionSchema.safeParse({ action: 'updatePhoto', photoId: 'b', title: '', alt: '', description: '', date: '', location: '', status: 'published' }).success, true)
  assert.equal(albumActionSchema.safeParse({ action: 'updatePhoto', photoId: 'b', date: '2026-02-30', status: 'published' }).success, false)
})

test('batch upload accepts files alone, associates every photo with the current album and never invents public metadata', async t => {
  const dir = await fixture(t)
  const [album] = (await readPhotoLibrary(dir)).albums
  const image = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#567' } }).png().toBuffer()
  const input = { action: 'uploadMany', albumId: album.id, files: ['one.png', 'two.png'].map(filename => ({ filename, base64: image.toString('base64') })) }
  const action = albumActionSchema.parse(input)
  const data = await applyAlbumAction(action, dir)
  const added = data.photos.slice(2)
  assert.equal(added.length, 2)
  for (const photo of added) {
    assert.equal(photo.albumId, album.id)
    assert.equal(photo.title, '')
    assert.equal(photo.date, '')
    assert.equal(photo.alt, '')
    assert.equal(photo.image.includes('one'), false)
    assert.deepEqual(await readFile(join(dir, 'media', 'images', photo.image)), image)
  }
  assert.deepEqual((await readPhotoLibrary(dir)).photos, data.photos)
  const photo = added[0]
  await applyAlbumAction({ action: 'updatePhoto', photoId: photo.id, title: '山间', description: '说明', date: '2026-12-03', location: '广州', status: 'hidden' }, dir)
  const saved = (await readPhotoLibrary(dir)).photos.find(item => item.id === photo.id)!
  assert.equal(saved.date, '2026-12-03'); assert.equal(saved.location, '广州'); assert.equal(saved.status, 'hidden')
  await applyAlbumAction({ action: 'updatePhoto', photoId: photo.id, status: 'published' }, dir)
  assert.equal((await readPhotoLibrary(dir)).photos.find(item => item.id === photo.id)?.title, '山间')
})

test('invalid later batch image leaves existing records and media untouched, and optional-title HTTP upload is valid', async t => {
  const dir = await fixture(t)
  const initial = await readPhotoLibrary(dir)
  const image = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#345' } }).jpeg().toBuffer()
  const files = [{ filename: 'valid.jpg', base64: image.toString('base64') }, { filename: 'bad.jpg', base64: Buffer.from('not an image').toString('base64') }]
  await assert.rejects(applyAlbumAction(albumActionSchema.parse({ action: 'uploadMany', albumId: initial.albums[0].id, files }), dir), /无法解码/)
  assert.deepEqual(await readPhotoLibrary(dir), initial)
  assert.deepEqual(await readdir(join(dir, 'media')), [])
  const server = createServer((req, res) => handleAlbumRequest(req, res, req.url!, dir))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  const address = server.address(); assert(address && typeof address === 'object')
  const response = await fetch('http://127.0.0.1:' + address.port + '/api/albums', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' },
    body: JSON.stringify({ action: 'upload', albumId: initial.albums[0].id, filename: 'file-name-is-private.jpg', base64: image.toString('base64') }) })
  assert.equal(response.status, 200)
  const photo = (await response.json() as PhotoLibrary).photos.at(-1)!
  assert.equal(photo.title, ''); assert.equal(photo.date, '')
})
