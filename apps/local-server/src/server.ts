import { createServer, type ServerResponse } from 'node:http'
import { contentDirectory, loadContent } from '@folio/shared/server'
import { handleAlbumRequest } from './album-api.ts'
import { handleHeadingRequest } from './heading-api.ts'
import { handleEditorRequest } from './editor-api.ts'
import { handleNotebookRequest } from './notebook-api.ts'
import { modules, type Summary } from './contracts.ts'
import type { Content } from '@folio/shared'

const host = '127.0.0.1'
const port = 4310
const trustedHosts = new Set([`${host}:${port}`, `localhost:${port}`])
const trustedOrigins = new Set([
  `http://${host}:${port}`, `http://localhost:${port}`,
  `http://${host}:4311`, 'http://localhost:4311',
  `http://${host}:4321`, 'http://localhost:4321',
  `http://${host}:4327`, 'http://localhost:4327'
])

function summarize(data: Content): Summary {
  const counts = Object.fromEntries(modules.map(({ id }) => {
    const value = data[id]
    return [id, Array.isArray(value) ? value.length : Number(value !== null)]
  })) as Summary['counts']
  const publication: Summary['publication'] = { published: 0, draft: 0, hidden: 0 }
  const records = [data.profile, data.weather, ...data.socials, ...data.schedule,
    ...data.notes, ...data.notices, ...data.articles, ...data.projects, ...data.albums, ...data.photos, ...data.music,
    data.layout, data.appearance, data.background, data.components, data.experience, data.lanyard, ...data.musicAlbums]
  for (const record of records) {
    if (record) publication[record.status] += 1
  }
  const recent = (['articles', 'projects', 'photos'] as const)
    .flatMap(module => data[module].map(({ id, title, status, date }) => ({ id, title, status, date, module })))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6)
  return { siteTitle: data.appearance.siteTitle, counts, publication, recent }
}

function json(response: ServerResponse, code: number, value: unknown) {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}

export async function startApi(directory = contentDirectory) {
  const server = createServer(async (request, response) => {
    const { origin, host: requestHost } = request.headers
    if (!requestHost || !trustedHosts.has(requestHost) || (origin && !trustedOrigins.has(origin))) {
      return json(response, 403, { error: '管理 API 仅接受本机来源。' })
    }
    const pathname = request.url?.split('?')[0] ?? '/'
    if (pathname === '/api/notebook' || pathname.startsWith('/api/notebook/')) return handleNotebookRequest(request, response, pathname, directory)
    if (pathname === '/api/albums' || pathname.startsWith('/api/albums/')) return handleAlbumRequest(request, response, pathname, directory)
    if (pathname.startsWith('/api/headings/')) return handleHeadingRequest(request, response, pathname, directory)
    if (pathname.startsWith('/api/editor/')) return handleEditorRequest(request, response, pathname, directory)
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET')
      return json(response, 405, { error: '此接口仅供读取。' })
    }
    if (pathname === '/api/health') return json(response, 200, { ok: true, mode: 'local' })
    const module = modules.find(({ id }) => pathname === `/api/modules/${id}`)
    if (pathname !== '/api/summary' && !module) return json(response, 404, { error: '接口不存在。' })
    try {
      const content = await loadContent(directory)
      json(response, 200, module ? { id: module.id, records: content[module.id] } : summarize(content))
    } catch (error) {
      console.error(error)
      json(response, 500, { error: '内容读取失败，请检查终端中的文件名和校验信息。' })
    }
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      server.off('error', reject)
      resolve()
    })
  })
  return server
}
