import { useLayoutEffect, useRef } from 'react'

const dirtyEditors = new Set<symbol>()
export function setUnsavedChanges(editor: symbol, dirty: boolean) {
  if (dirty) dirtyEditors.add(editor)
  else dirtyEditors.delete(editor)
}
export function hasUnsavedChanges() { return dirtyEditors.size > 0 }
export function confirmDiscardChanges() {
  return !hasUnsavedChanges() || window.confirm('有尚未保存的修改，确定放弃并离开？')
}
export function useUnsavedChanges(dirty: boolean) {
  const editor = useRef(Symbol('editor'))
  useLayoutEffect(() => {
    setUnsavedChanges(editor.current, dirty)
    return () => setUnsavedChanges(editor.current, false)
  }, [dirty])
}
