// Semantic platform glyphs are from the existing Lucide icon set (ISC license).
import { useId, useRef, useState } from 'react';
import { BookOpen, Camera, Copy, GitFork, Globe2, Link2, Mail, MessageCircle, MessagesSquare, Music2, Radio, ShoppingBag, TvMinimal, X, type LucideIcon } from 'lucide-react';
import type { SocialLink } from '@folio/shared';
import { mediaPath } from '../lib/paths';
import { socialBrandPaths } from '../lib/social-brand-paths';
import '../styles/social-links.css';
const icons: Record<SocialLink['platform'], LucideIcon> = { github: GitFork, mail: Mail, instagram: Camera, website: Globe2, qq: MessageCircle, wechat: MessagesSquare, xiaohongshu: BookOpen, douyin: Music2, xianyu: ShoppingBag, bilibili: TvMinimal, weibo: Radio, custom: Link2 };
export default function SocialLinks({ links, mediaUrl = mediaPath }: { links: SocialLink[]; mediaUrl?: (file: string) => string }) {
  const dialog = useRef<HTMLDialogElement>(null), trigger = useRef<HTMLElement | null>(null);
  const [contact, setContact] = useState<SocialLink>(), [message, setMessage] = useState('');
  const heading = useId();
  function open(link: SocialLink, button: HTMLElement) { trigger.current = button; setContact(link); setMessage(''); dialog.current?.showModal(); }
  async function copy() {
    if (!contact?.handle) return;
    try { await navigator.clipboard.writeText(contact.handle); setMessage('账号已复制'); }
    catch { setMessage('无法自动复制，请选择账号文字手动复制。'); }
  }
  if (!links.length) return null;
  return <><div className="socials" data-profile-detail aria-label="社交链接">{links.map(link => {
    const Icon = icons[link.platform];
    const brand = socialBrandPaths[link.platform];
    const content = link.icon ? <img className="social-icon" src={mediaUrl(link.icon)} alt=""/> : brand ? <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true"><path d={brand} fill="currentColor"/></svg> : <Icon size={15} strokeWidth={1.65}/>;
    return link.qrCode || link.handle ? <button className="social-link" type="button" key={link.id} aria-label={link.label} title={link.label} aria-haspopup="dialog" onClick={event => open(link, event.currentTarget)}>{content}</button>
      : <a className="social-link" href={link.url} key={link.id} aria-label={link.label} title={link.label} target={link.platform === 'mail' ? undefined : '_blank'} rel="noreferrer">{content}</a>;
  })}</div>
    <dialog ref={dialog} className="social-dialog" aria-labelledby={heading} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }} onClose={() => trigger.current?.focus({ preventScroll: true })}>
      <button className="social-close" type="button" aria-label="关闭联系方式" autoFocus onClick={() => dialog.current?.close()}><X size={19}/></button>
      {contact && <><h2 id={heading}>{contact.label}</h2>{contact.qrCode && <img className="social-qr" src={mediaUrl(contact.qrCode)} alt={contact.label + '二维码'}/>}
        {contact.handle && <div className="social-handle"><span>{contact.handle}</span><button type="button" onClick={() => void copy()}><Copy size={15}/>复制账号</button></div>}
        {contact.url && <a className="social-destination" href={contact.url} target={contact.platform === 'mail' ? undefined : '_blank'} rel="noreferrer">打开链接</a>}<p role="status">{message}</p></>}
    </dialog>
  </>;
}
