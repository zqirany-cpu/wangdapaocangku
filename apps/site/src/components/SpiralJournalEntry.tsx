import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { PencilLine, X } from "lucide-react";
import FieldNotebook from "./field-notebook/FieldNotebook";
import { useNotebookReader } from "./field-notebook/NotebookReader";

import "../styles/spiral-journal-entry.css";

const tapTolerance = 8;

interface Props {
  editMode: boolean;
  externalOpenTick?: number;
}

export default function SpiralJournalEntry({ editMode, externalOpenTick = 0 }: Props) {
  const { document: notebook } = useNotebookReader();
  const tap = useRef<{ id: number; x: number; y: number; reader: HTMLElement; top: number } | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  function checkTap(event: PointerEvent<HTMLDivElement>) {
    const start = tap.current;
    if (!start) return;
    if (event.pointerId !== start.id ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > tapTolerance ||
        Math.abs(start.reader.scrollTop - start.top) > tapTolerance) {
      tap.current = null;
    }
  }

  useEffect(() => {
    if (externalOpenTick > 0) setIsOpen(true);
  }, [externalOpenTick]);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement;
    document.querySelector<HTMLElement>(".sje-overlay .field-notebook[tabindex], .sje-close")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [isOpen]);

  return (
    <>
      <div
        className="sje-spread"
        inert={editMode}
        tabIndex={notebook?.pages === 0 ? 0 : undefined}
        onPointerDown={event => {
          const reader = event.currentTarget.querySelector<HTMLElement>(".field-notebook");
          tap.current = !editMode && event.isPrimary && event.button === 0 && reader
            ? { id: event.pointerId, x: event.clientX, y: event.clientY, reader, top: reader.scrollTop }
            : null;
        }}
        onPointerMove={checkTap}
        onPointerUp={checkTap}
        onPointerCancel={() => { tap.current = null; }}
        onPointerLeave={event => { if (event.buttons) tap.current = null; }}
        onWheel={() => { tap.current = null; }}
        onClick={event => {
          if (!editMode && (tap.current || event.detail === 0)) setIsOpen(true);
          tap.current = null;
        }}
        onKeyDown={event => {
          if (!editMode && event.key === "Enter") {
            event.preventDefault();
            setIsOpen(true);
          }
        }}
      >
        <FieldNotebook settings={notebook ?? undefined} />
      </div>
      {import.meta.env.DEV && !editMode && (
        <a className="sje-pencil" href="/previews/spiral-notebook/" aria-label="编辑日记">
          <PencilLine size={15} strokeWidth={1.7} aria-hidden="true" />
        </a>
      )}
      {isOpen &&
        createPortal(
          <div className="sje-overlay" role="dialog" aria-modal="true" aria-label="日记本">
            <FieldNotebook settings={notebook ?? undefined} />
            {import.meta.env.DEV && (
              <a className="sje-edit-link" href="/previews/spiral-notebook/">
                <PencilLine size={14} strokeWidth={1.7} aria-hidden="true" />
                <span>编辑日记</span>
              </a>
            )}
            <button
              type="button"
              className="sje-close"
              onClick={() => setIsOpen(false)}
              aria-label="合上日记本，回到首页"
              title="合上"
            >
              <X size={18} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>,
          document.body
        )}
    </>
  );
}
