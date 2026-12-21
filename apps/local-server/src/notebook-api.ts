import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import sharp from 'sharp'
import { readBody } from './editor-api.ts'
import { atomicJson, EditorError, serialize } from './editor-store.ts'

const assetRoute = '/api/notebook/assets/'
const assetName = /^[a-f0-9]{64}\.(png|webp|jpg|gif|svg)$/
const mime: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml' }
const elementSchema = z.looseObject({
  id: z.string().min(1), type: z.enum(['text', 'image', 'polaroid', 'drawing']),
  x: z.number(), y: z.number(), width: z.number().positive(), height: z.number().positive(), rotation: z.number()
})
const notebookSchema = z.looseObject({
  version: z.union([z.literal(2), z.literal(3)]), pages: z.number().int().nonnegative(),
  pageData: z.array(z.looseObject({ id: z.string().min(1), title: z.string(), elements: z.array(elementSchema) })),
  colors: z.record(z.string(), z.string()), text: z.record(z.string(), z.string()),
  paper: z.string(), curl: z.number(), speed: z.number().positive(), tilt: z.number()
})

export async function readNotebook(directory: string): Promise<unknown | null> {
  try { return JSON.parse((await readFile(join(directory, 'field-notebook.json'), 'utf8')).replace(/^\uFEFF/, '')) }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error }
}

function decodeImage(source: string) {
  const match = /^data:(image\/(?:png|webp|jpeg|gif|svg\+xml))(;base64)?,([\s\S]+)$/.exec(source)
  if (!match) throw new EditorError(400, '日记图片格式不支持。')
  let data: Buffer
  if (match[2]) {
    if (!/^[A-Za-z0-9+/\s]+={0,2}$/.test(match[3]!)) throw new EditorError(400, '日记图片编码无效。')
    data = Buffer.from(match[3]!, 'base64')
  } else {
    if (match[1] !== 'image/svg+xml') throw new EditorError(400, '位图需要使用 base64 编码。')
    try { data = Buffer.from(decodeURIComponent(match[3]!), 'utf8') }
    catch { throw new EditorError(400, 'SVG 编码无效。') }
  }
  if (!data.length || data.length > 24 * 1024 * 1024) throw new EditorError(413, '单张日记素材最多 24 MiB。')
  const extension = match[1] === 'image/svg+xml' ? '.svg' : match[1] === 'image/jpeg' ? '.jpg' : '.' + match[1]!.slice(6)
  if (extension === '.svg') {
    const svg = data.toString('utf8')
    if (!/<svg[\s>]/i.test(svg) || /<!DOCTYPE|<!ENTITY|<\s*(?:script|foreignObject|iframe|object|embed)\b|\bon[a-z]+\s*=|javascript\s*:/i.test(svg)) throw new EditorError(400, 'SVG 含有不支持的活动内容。')
  }
  return { data, extension }
}

async function persistAsset(directory: string, source: string) {
  const { data, extension } = decodeImage(source)
  if (extension !== '.svg') {
    const metadata = await sharp(data, { limitInputPixels: 64_000_000 }).metadata().catch(() => { throw new EditorError(400, '日记图片无法解码。') })
    if (!['png', 'webp', 'jpeg', 'gif'].includes(String(metadata.format))) throw new EditorError(400, '日记图片无法解码。')
  }
  const name = createHash('sha256').update(data).digest('hex') + extension
  const folder = join(directory, 'media', 'notebook')
  await mkdir(folder, { recursive: true })
  try { await writeFile(join(folder, name), data, { flag: 'wx' }) }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
  return assetRoute + name
}

async function externalize(directory: string, value: unknown, key = ''): Promise<unknown> {
  if (key === 'src' && typeof value === 'string') {
    if (value.startsWith('data:')) return persistAsset(directory, value)
    if (value.startsWith(assetRoute)) {
      const name = value.slice(assetRoute.length)
      if (!assetName.test(name)) throw new EditorError(400, '日记素材地址无效。')
      try { await readFile(join(directory, 'media', 'notebook', name)) }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new EditorError(400, '日记素材文件不存在。'); throw error }
    }
    return value
  }
  if (Array.isArray(value)) return Promise.all(value.map(item => externalize(directory, item)))
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([field, item]) => [field, await externalize(directory, item, field)])))
  }
  return value
}

export function saveNotebook(directory: string, input: unknown) {
  const parsed = notebookSchema.parse(input)
  if (parsed.pages > parsed.pageData.length) throw new EditorError(400, '日记页数与页面数据不一致。')
  if (new Set(parsed.pageData.map(page => page.id)).size !== parsed.pageData.length) throw new EditorError(400, '日记页面标识不能重复。')
  for (const page of parsed.pageData) {
    if (new Set(page.elements.map(element => element.id)).size !== page.elements.length) throw new EditorError(400, '页面元素标识不能重复。')
    for (const element of page.elements) {
      if (element.type === 'text' && typeof element.content !== 'string') throw new EditorError(400, '文字元素缺少内容。')
      if (element.type !== 'text' && typeof element.src !== 'string') throw new EditorError(400, '图片或手绘元素缺少素材地址。')
    }
  }
  return serialize(async () => {
    const result = await externalize(directory, parsed)
    const previous = await readNotebook(directory)
    await mkdir(directory, { recursive: true })
    if (previous !== null) {
      const folder = join(directory, '.backups')
      await mkdir(folder, { recursive: true })
      await atomicJson(join(folder, 'field-notebook.previous.json'), previous)
    }
    await atomicJson(join(directory, 'field-notebook.json'), result)
    return result
  })
}

export async function handleNotebookRequest(request: IncomingMessage, response: ServerResponse, path: string, directory: string) {
  const reply = (code: number, value: unknown) => {
    response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    response.end(JSON.stringify(value))
  }
  try {
    if (path.startsWith(assetRoute) && request.method === 'GET') {
      const name = path.slice(assetRoute.length)
      if (!assetName.test(name)) throw new EditorError(400, '日记素材地址无效。')
      const data = await readFile(join(directory, 'media', 'notebook', name))
      response.writeHead(200, {
        'Content-Type': mime[extname(name)]!, 'Content-Length': data.length,
        'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox"
      })
      return response.end(data)
    }
    if (path !== '/api/notebook') return reply(404, { error: '日记接口不存在。' })
    if (request.method === 'GET') return reply(200, { document: await readNotebook(directory) })
    if (request.method !== 'PUT') { response.setHeader('Allow', 'GET, PUT'); return reply(405, { error: '请使用 PUT 保存日记。' }) }
    if (request.headers['x-folio-admin'] !== '1') return reply(403, { error: '缺少本地管理标识。' })
    const body = z.strictObject({ document: z.unknown() }).parse(await readBody(request, 85 * 1024 * 1024))
    return reply(200, { document: await saveNotebook(directory, body.document) })
  } catch (error) {
    if (error instanceof z.ZodError) return reply(400, { error: z.prettifyError(error) })
    if (error instanceof EditorError) return reply(error.code, { error: error.message })
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return reply(404, { error: '日记素材文件不存在。' })
    console.error(error)
    return reply(500, { error: '日记保存或读取失败，请检查本地服务日志。' })
  }
}
