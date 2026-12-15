import { randomUUID } from 'node:crypto'
import { mkdir, open, rename, rm, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import sharp from 'sharp'
import { photoLibrarySchema, type AlbumAction, type PhotoLibrary } from '@folio/shared'
import { contentDirectory, readPhotoLibrary } from '@folio/shared/server'

export class AlbumRequestError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function find<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find(entry => entry.id === id)
  if (!item) throw new AlbumRequestError(404, '相册或照片不存在，请刷新。')
  return item
}

function reorder<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const byId = new Map(items.map(item => [item.id, item]))
  if (ids.length !== items.length || new Set(ids).size !== items.length || ids.some(id => !byId.has(id))) {
    throw new AlbumRequestError(409, '列表已经发生变化，请刷新后重新排序。')
  }
  return ids.map(id => byId.get(id)!)
}

export const maxImageBytes = 12 * 1024 * 1024
export const maxBatchImageBytes = 60 * 1024 * 1024
async function uploadedImage(action: { filename: string; base64: string }) {
  if (action.base64.length > Math.ceil(maxImageBytes / 3) * 4)
    throw new AlbumRequestError(413, '照片大小上限为 12 MiB。')
  const bytes = Buffer.from(action.base64, 'base64')
  if (bytes.toString('base64') !== action.base64)
    throw new AlbumRequestError(400, '照片编码无效。')
  const ext = extname(action.filename).toLowerCase()
  const expected = ({ '.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png', '.webp': 'webp' } as Record<string, string>)[ext]
  if (!expected) throw new AlbumRequestError(415, '请选择 JPEG、PNG 或 WebP 照片。')
  try {
    const image = sharp(bytes, { limitInputPixels: 80_000_000, failOn: 'warning' })
    if ((await image.metadata()).format !== expected) throw new Error('format')
    await image.stats()
  } catch {
    throw new AlbumRequestError(415, '无法解码照片，或文件内容和扩展名不一致。')
  }
  return { bytes, ext: expected === 'jpeg' ? '.jpg' : ext }
}

async function apply(action: AlbumAction, directory: string): Promise<PhotoLibrary> {
  const library = await readPhotoLibrary(directory)
  const { albums, photos } = library
  const uploads: { path: string; bytes: Buffer }[] = []
  switch (action.action) {
    case 'create':
      albums.push({ id: randomUUID(), name: action.name, status: action.status, coverPhotoId: null, ...(action.cardSwap ? { cardSwap: action.cardSwap } : {}) })
      break
    case 'update': {
      const album = find(albums, action.albumId)
      if (action.name !== undefined) album.name = action.name
      if (action.status !== undefined) album.status = action.status
      if (action.cardSwap !== undefined) album.cardSwap = action.cardSwap
      if (action.coverPhotoId !== undefined) {
        if (action.coverPhotoId !== null && find(photos, action.coverPhotoId).albumId !== album.id)
          throw new AlbumRequestError(400, '请选择本相册中的照片作为封面。')
        album.coverPhotoId = action.coverPhotoId
      }
      break
    }
    case 'updatePhoto': {
      const photo = find(photos, action.photoId)
      photo.status = action.status
      for (const key of ['title', 'alt', 'description', 'date', 'location'] as const) if (action[key] !== undefined) photo[key] = action[key]
      break
    }
    case 'deletePhoto': {
      const photo = find(photos, action.photoId)
      const album = find(albums, photo.albumId)
      if (album.coverPhotoId === photo.id) album.coverPhotoId = null
      library.photos = photos.filter(item => item.id !== photo.id)
      break
    }
    case 'delete': {
      const album = find(albums, action.albumId)
      if (photos.some(photo => photo.albumId === album.id))
        throw new AlbumRequestError(409, '请先将相册内的照片移至其他相册，再删除空相册。')
      library.albums = albums.filter(item => item.id !== album.id)
      break
    }
    case 'orderAlbums':
      library.albums = reorder(albums, action.ids)
      break
    case 'orderPhotos': {
      find(albums, action.albumId)
      const ordered = reorder(photos.filter(photo => photo.albumId === action.albumId), action.ids)
      library.photos = [...photos.filter(photo => photo.albumId !== action.albumId), ...ordered]
      break
    }
    case 'move': {
      const target = find(albums, action.albumId)
      const photo = find(photos, action.photoId)
      if (photo.albumId === target.id) return library
      const previous = find(albums, photo.albumId)
      if (previous.coverPhotoId === photo.id) previous.coverPhotoId = null
      library.photos = [...photos.filter(item => item.id !== photo.id), { ...photo, albumId: target.id }]
      break
    }
    case 'upload':
    case 'uploadMany': {
      const album = find(albums, action.albumId)
      const files = action.action === 'upload' ? [action] : action.files
      let total = 0
      for (const item of files) {
        const { bytes, ext } = await uploadedImage(item)
        total += bytes.length
        if (total > maxBatchImageBytes) throw new AlbumRequestError(413, '批量照片总大小上限为 60 MiB。')
        const id = randomUUID(), image = id + ext
        uploads.push({ path: join(directory, 'media', 'images', image), bytes })
        photos.push({ id, albumId: album.id, status: 'published', title: item.title, alt: item.alt, image, date: item.date,
          ...(item.location !== undefined ? { location: item.location } : {}),
          ...(action.action === 'upload' && action.englishTitle !== undefined ? { englishTitle: action.englishTitle } : {}),
          ...(item.description !== undefined ? { description: item.description } : {}) })
      }
      break
    }
  }
  const next = photoLibrarySchema.parse(library)
  const file = join(directory, 'photos.json')
  const temporary = file + '.' + randomUUID() + '.tmp'
  const uploaded: string[] = []
  try {
    await writeFile(temporary, JSON.stringify(next, null, 2) + '\n', { flag: 'wx' })
    if (uploads.length) {
      await mkdir(join(directory, 'media', 'images'), { recursive: true })
      for (const upload of uploads) {
        const file = await open(upload.path, 'wx')
        uploaded.push(upload.path)
        try { await file.writeFile(upload.bytes) }
        finally { await file.close() }
      }
    }
    await rename(temporary, file)
  } catch (error) {
    await Promise.all(uploaded.map(path => rm(path, { force: true })))
    throw error
  } finally {
    await rm(temporary, { force: true })
  }
  return next
}

// The local server owns the writer. Read the latest snapshot inside the queue.
let pending: Promise<void> = Promise.resolve()
export function applyAlbumAction(action: AlbumAction, directory: string = contentDirectory) {
  const result = pending.then(() => apply(action, directory))
  pending = result.then(() => {}, () => {})
  return result
}
