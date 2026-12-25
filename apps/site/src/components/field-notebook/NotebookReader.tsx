import { useEffect, useState } from "react";
import FieldNotebook from "./FieldNotebook";
import type { NotebookDocument } from "./model";
import { loadNotebook } from "./storage";

export function useNotebookReader() {
  const [document, setDocument] = useState<NotebookDocument | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const fonts = Promise.allSettled([
      window.document.fonts.load('520 23px "Caveat Variable"'),
      window.document.fonts.load('500 14px "Mona Sans Variable"'),
    ]);
    void Promise.all([loadNotebook(), fonts]).then(
      ([value]) => { if (alive) setDocument(value); },
      reason => { if (alive) setError(reason instanceof Error ? reason.message : String(reason)); }
    );
    return () => { alive = false; };
  }, []);
  return { document, error };
}

export default function NotebookReader() {
  const { document, error } = useNotebookReader();
  if (error) return <p role="alert">无法读取日记 · {error}</p>;
  if (!document) return <p role="status">正在读取日记…</p>;
  return <FieldNotebook settings={document}/>;
}
