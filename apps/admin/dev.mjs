import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

export async function createAdminUi() {
  return createServer({ root: fileURLToPath(new URL('.', import.meta.url)) })
}
