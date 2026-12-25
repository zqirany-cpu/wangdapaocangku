import { lazy, Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PencilLine, X } from "lucide-react";
import FieldNotebook from "./field-notebook/FieldNotebook";
import "../styles/spiral-journal-entry.css";

// 原版螺旋笔记本阅读器按需加载，不进首页首屏包。
const NotebookReader = lazy(() => import("./field-notebook/NotebookReader"));

interface Props {
  editMode: boolean;
  externalOpenTick?: number;
}

export default function SpiralJournalEntry({ editMode, externalOpenTick = 0 }: Props) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (externalOpenTick > 0) setIsOpen(true);
  }, [externalOpenTick]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  return (
    <>
      <div className="sje-spread" inert={editMode}>
        <FieldNotebook />
      </div>
      {isOpen &&
        createPortal(
          <div className="sje-overlay" role="dialog" aria-modal="true" aria-label="日记本">
            <Suspense fallback={<p className="sje-loading" role="status">正在读取日记…</p>}>
              <NotebookReader />
            </Suspense>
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
