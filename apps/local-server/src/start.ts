import { startApi } from './server.ts'

const api = await startApi()
console.log('Local API listening on http://127.0.0.1:4310')
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => api.close())
}
