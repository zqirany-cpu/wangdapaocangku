import { useEffect, useState } from "react";
import FieldNotebook from "./FieldNotebook";
import type { NotebookDocument } from "./model";
import { loadNotebook } from "./storage";

export default function NotebookReader() {
  const [document, setDocument] = useState<NotebookDocument | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void Promise.all([loadNotebook(), window.document.fonts.load('520 23px "Caveat Variable"'), window.document.fonts.load('500 14px "Mona Sans Variable"')])
      .then(([value]) => { if (alive) setDocument(value); }, reason => {
      if (alive) setError(reason instanceof Error ? reason.message : String(reason));
    });
    return () => { alive = false; };
  }, []);
  if (error) return <p role="alert">无法读取日记 · {error}</p>;
  if (!document) return <p role="status">正在读取日记…</p>;
  return <FieldNotebook settings={document}/>;
}
