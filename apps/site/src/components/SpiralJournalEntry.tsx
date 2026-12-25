import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { PencilLine, X } from "lucide-react";
import FieldNotebook from "./field-notebook/FieldNotebook";
import { useNotebookReader } from "./field-notebook/NotebookReader";

import "../styles/spiral-journal-entry.css";

const tapTolerance = 8;
type Phase = "closed" | "opening" | "open" | "closing";

function invert(desk: DOMRect, book: DOMRect) {
  if (!desk.width || !desk.height || !book.width || !book.height ||
      desk.right <= 0 || desk.bottom <= 0 || desk.left >= innerWidth || desk.top >= innerHeight) return null;
  const dx = desk.left + desk.width / 2 - book.left - book.width / 2;
  const dy = desk.top + desk.height / 2 - book.top - book.height / 2;
  return `translate(${dx}px, ${dy}px) scale(${desk.width / book.width})`;
}

interface Props {
  editMode: boolean;
  externalOpenTick?: number;
}

export default function SpiralJournalEntry({ editMode, externalOpenTick = 0 }: Props) {
  const { document: notebook } = useNotebookReader();
  const tap = useRef<{ id: number; x: number; y: number; reader: HTMLElement; top: number } | null>(null);
  const slot = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const book = useRef<HTMLDivElement>(null);
  const first = useRef<DOMRect | null>(null);
  const pendingClose = useRef(false);
  const lastTick = useRef(0);
  const [phase, setPhase] = useState<Phase>("closed");
  const modal = phase !== "closed";
  const moving = phase === "opening" || phase === "closing";

  function open() {
    if (editMode || modal || !book.current) return;
    first.current = book.current.getBoundingClientRect();
    pendingClose.current = false;
    setPhase("opening");
  }

  function close() {
    if (phase === "opening") pendingClose.current = true;
    if (phase === "open") setPhase("closing");
  }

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
    if (lastTick.current === externalOpenTick) return;
    lastTick.current = externalOpenTick;
    if (externalOpenTick > 0) open();
  }, [externalOpenTick, editMode, phase]);

  useLayoutEffect(() => {
    if (!modal) return;
    const panel = dialog.current!;
    const previous = document.activeElement;
    const root = document.documentElement;
    const { overflow, scrollbarGutter } = root.style;
    const x = window.scrollX, y = window.scrollY;
    if (innerWidth > root.clientWidth) root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
    panel.showModal();
    return () => {
      panel.close();
      root.style.overflow = overflow;
      root.style.scrollbarGutter = scrollbarGutter;
      const entry = panel.querySelector<HTMLElement>(".field-notebook[tabindex]") ?? slot.current;
      const target = entry?.isConnected && !entry.closest("[inert]") ? entry : previous;
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
      window.scrollTo({ left: x, top: y, behavior: "instant" });
    };
  }, [modal]);

  useLayoutEffect(() => {
    if (phase === "open") {
      const panel = dialog.current!;
      panel.querySelector<HTMLElement>(".field-notebook[tabindex], .sje-close")?.focus({ preventScroll: true });
      return;
    }
    if (phase !== "opening" && phase !== "closing") return;
    const opening = phase === "opening";
    const node = book.current!;
    // Keep the original scroll container and all live sheets in the top layer.
    const desk = opening ? first.current : slot.current?.getBoundingClientRect();
    const transform = desk && invert(desk, node.getBoundingClientRect());
    const fade = !transform || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = fade ? 130 : opening ? 560 : 480;
    const frames = fade ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform }, { transform: "none" }];
    const animation = node.animate(opening ? frames : frames.reverse(), {
      duration, fill: "both",
      easing: opening ? "cubic-bezier(.22,1,.36,1)" : "cubic-bezier(.4,0,.2,1)"
    });
    let done = false;
    function finish() {
      if (done) return;
      done = true;
      setPhase(opening ? (pendingClose.current ? "closing" : "open") : "closed");
    }
    const timer = window.setTimeout(finish, duration + 160);
    animation.onfinish = animation.oncancel = finish;
    return () => {
      done = true;
      clearTimeout(timer);
      animation.cancel();
    };
  }, [phase]);

  return (
    <>
      <div className="sje-spread" ref={slot} inert={editMode}
        tabIndex={notebook?.pages === 0 && !modal ? 0 : undefined}
        onKeyDown={event => {
          if (!modal && event.key === "Enter") {
            event.preventDefault();
            open();
          }
        }}
      >
        <dialog
          className="sje-overlay"
          ref={dialog}
          data-phase={phase}
          role={modal ? "dialog" : "group"}
          aria-modal={modal || undefined}
          aria-label="日记本"
          onCancel={event => { event.preventDefault(); close(); }}
          onClick={event => {
            if (modal && event.target === event.currentTarget) close();
          }}
        >
          <div
            className="sje-book"
            ref={book}
            inert={moving}
            onPointerDown={event => {
              const reader = event.currentTarget.querySelector<HTMLElement>(".field-notebook");
              tap.current = !modal && !editMode && event.isPrimary && event.button === 0 && reader
                ? { id: event.pointerId, x: event.clientX, y: event.clientY, reader, top: reader.scrollTop }
                : null;
            }}
            onPointerMove={checkTap}
            onPointerUp={checkTap}
            onPointerCancel={() => { tap.current = null; }}
            onPointerLeave={event => { if (event.buttons) tap.current = null; }}
            onWheel={() => { tap.current = null; }}
            onClick={event => {
              if (!editMode && (tap.current || event.detail === 0)) open();
              tap.current = null;
            }}
          >
            <FieldNotebook settings={notebook ?? undefined} />
          </div>
          {modal && (
            <div className="sje-actions" inert={moving}>
              {import.meta.env.DEV && (
                <a className="sje-edit-link" href="/previews/spiral-notebook/" aria-label="编辑日记">
                  <PencilLine size={18} strokeWidth={1.7} aria-hidden="true" />
                </a>
              )}
              <button type="button" className="sje-close" onClick={close} aria-label="合上日记本，回到首页">
                <X size={20} strokeWidth={1.7} aria-hidden="true" />
              </button>
            </div>
          )}
        </dialog>
      </div>
      {import.meta.env.DEV && !editMode && !modal && (
        <a className="sje-pencil" href="/previews/spiral-notebook/" aria-label="编辑日记">
          <PencilLine size={15} strokeWidth={1.7} aria-hidden="true" />
        </a>
      )}
    </>
  );
}
