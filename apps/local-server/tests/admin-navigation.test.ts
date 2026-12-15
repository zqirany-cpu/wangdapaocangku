import assert from 'node:assert/strict'
import test from 'node:test'
import { adminRoute, modules, navigationModules } from '../src/contracts.ts'

test('merged admin navigation keeps legacy read modules while redirecting their UI entries', () => {
  const aliases = { photos: 'albums', musicAlbums: 'music', headings: 'layout', components: 'appearance' }
  for (const [old, current] of Object.entries(aliases)) {
    assert.equal(adminRoute(old), current)
    assert(modules.some(module => module.id === old))
    assert(!navigationModules.some(module => module.id === old))
  }
  assert.equal(adminRoute('profile'), 'profile')
  assert.equal(adminRoute('unknown'), 'dashboard')
  assert.equal(new Set(navigationModules.map(module => module.id)).size, navigationModules.length)
  assert.deepEqual([...new Set(navigationModules.map(module => module.group))].sort(), ['个人信息', '内容管理', '网站设置'].sort())
})
