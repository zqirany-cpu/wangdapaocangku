import http from 'node:http';
import { Miniflare } from 'miniflare';
import { readFile, readdir } from 'node:fs/promises';
const runtime = new Miniflare({
  modules: true, scriptPath: 'dist/server/index.js', compatibilityDate: '2026-07-30',
  d1Databases: ['DB'], r2Buckets: ['BUCKET'], d1Persist: '.preview/d1', r2Persist: '.preview/r2',
  bindings: { STUDIO_OWNER_EMAIL: 'preview@localhost' }
});
const db = await runtime.getD1Database('DB');
if (await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='profile'").first() === null) {
  for (const file of (await readdir('drizzle')).filter(name => name.endsWith('.sql')).sort()) {
    for (const statement of (await readFile(`drizzle/${file}`, 'utf8')).split('--> statement-breakpoint')) {
      if (statement.trim()) await db.prepare(statement).run();
    }
  }
}
const server = http.createServer(async (req, res) => {
  try {
    const headers = new Headers(req.headers);
    // Local owner simulation; production identity is supplied by Sites.
    headers.set('oai-authenticated-user-email', 'preview@localhost');
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const response = await runtime.dispatchFetch(`http://127.0.0.1:5173${req.url}`, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) { console.error(error); res.writeHead(500).end('Local preview failed'); }
});
server.listen(5173, '127.0.0.1', () => console.log('Local: http://127.0.0.1:5173'));
async function stop() { server.close(); await runtime.dispose(); process.exit(0); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
