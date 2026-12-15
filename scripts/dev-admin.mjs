import { once } from 'node:events'
import { startApi } from '@folio/local-server/api'
import { createAdminUi } from '@folio/admin/dev'

// Running both listeners in this process also releases both ports on Windows exit.
const api = await startApi()
/** @type {Awaited<ReturnType<typeof createAdminUi>> | undefined} */
let ui
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  const closed = once(api, 'close')
  api.close()
  await Promise.all([closed, ui?.close()])
}
try {
  ui = await createAdminUi()
  await ui.listen()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  console.log('Local admin: http://127.0.0.1:4311/')
  console.log('Local API: http://127.0.0.1:4310/api/health')
} catch (error) {
  await stop()
  throw error
}
