import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useUnsavedChanges } from './unsaved-changes'
import './editor-dialog.css'

export interface EditorDialogProps {
  open: boolean; title: string; dirty: boolean; saving: boolean; error?: string
  onSave: () => void | Promise<void>; onClose: () => void; children: ReactNode; large?: boolean
}
export default function EditorDialog({ open, title, dirty, saving, error, onSave, onClose, children, large = false }: EditorDialogProps) {
  const element = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const submitting = useRef(false)
  const [failure, setFailure] = useState('')
  const heading = useId()
  useUnsavedChanges(open && (dirty || saving))
  useEffect(() => {
    const dialog = element.current
    if (!dialog) return
    if (open && !dialog.open) { trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setFailure(''); dialog.showModal() }
    else if (!open && dialog.open) dialog.close()
    return () => { if (dialog.open) dialog.close() }
  }, [open])
  function close() {
    if (saving || submitting.current) return
    if (dirty && !window.confirm('有尚未保存的修改，确定放弃并关闭？')) return
    onClose()
  }
  return <dialog ref={element} className={'editor-dialog' + (large ? ' editor-dialog-large' : '')} aria-labelledby={heading}
    onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}
    onClose={() => trigger.current?.focus({ preventScroll: true })}>
    <form className="editor-dialog-form" onSubmit={event => {
      event.preventDefault()
      if (saving || submitting.current) return
      submitting.current = true; setFailure('')
      Promise.resolve().then(onSave).catch(error => setFailure(error instanceof Error ? error.message : String(error))).finally(() => { submitting.current = false })
    }}>
      <header className="editor-dialog-header"><h2 id={heading}>{title}</h2><button type="button" className="editor-dialog-close" disabled={saving} aria-label="关闭编辑窗口" onClick={close}><X size={19}/></button></header>
      <div className="editor-dialog-content"><fieldset disabled={saving}>{children}</fieldset></div>
      <footer className="editor-dialog-footer">{(error || failure) && <p role="alert">{error || failure}</p>}<div><button type="button" disabled={saving} onClick={close}>取消</button><button type="submit" className="primary" disabled={saving}>{saving ? '保存中…' : '保存'}</button></div></footer>
    </form>
  </dialog>
}
