import { useRef, useState, type MouseEvent } from "react";
import Markdown from "react-markdown";
import { X } from "lucide-react";
import type { Article, Project } from "@folio/shared";
import { mediaPath } from "../lib/paths";

type Entry = Article | Project;
interface Props { entries: Entry[]; kind: "articles" | "projects" }

export default function Entries({ entries, kind }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [entry, setEntry] = useState<Entry>();
  const open = (event: MouseEvent<HTMLButtonElement>, selected: Entry) => {
    trigger.current = event.currentTarget;
    setEntry(selected);
    dialog.current?.showModal();
  };
  const close = () => {
    const element = dialog.current;
    if (!element?.open || element.classList.contains("closing")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.close();
      return;
    }
    element.classList.add("closing");
    const exit = element.getAnimations().find(animation =>
      animation instanceof CSSAnimation && animation.animationName === "dismiss-dialog");
    if (exit) {
      void exit.finished.then(() => element.close(), () => element.close());
    } else {
      element.close();
    }
  };
  if (!entries.length) return null;

  return <>
    <div className={kind === "articles" ? "article-list" : "project-list"}>
      {entries.map(item => <button type="button" className="entry-card" data-has-image={Boolean(item.cover)} key={item.id} onClick={event => open(event, item)} aria-haspopup="dialog">
        {item.cover && <span className="entry-image"><img src={mediaPath(item.cover)} alt={item.title + " 封面"} loading="lazy"/></span>}
        <span className="entry-info">
          <strong>{item.title}</strong>
          <time className="entry-date" dateTime={item.date}>{item.date}</time>
          {item.summary && <span className="entry-summary">{item.summary}</span>}
        </span>
      </button>)}
    </div>
    <dialog ref={dialog} className="reading-dialog" aria-labelledby="entry-heading"
      onClose={event => {
        event.currentTarget.classList.remove("closing");
        trigger.current?.focus({ preventScroll: true });
      }}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      {entry && <article className="reading-body">
        <button className="icon-button close-dialog" type="button" aria-label="关闭详情" autoFocus onClick={close}><X size={18} strokeWidth={1.5}/></button>
        {entry.cover && <img className="reading-cover" src={mediaPath(entry.cover)} alt={entry.title + " 封面"}/>}
        <div className="reading-content">
          <div className="entry-date">{entry.date}</div>
          <h2 id="entry-heading">{entry.title}</h2>
          {"tags" in entry && entry.tags.length > 0 && <div className="tags">{entry.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
          <div className="prose"><Markdown>{entry.body}</Markdown></div>
        </div>
      </article>}
    </dialog>
  </>;
}
