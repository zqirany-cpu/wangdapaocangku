import { useMemo, useState } from 'react';
import type { NoticeItem } from '@folio/shared';
import NoticeEnvelope from './NoticeEnvelope';
import { sitePath } from '../lib/paths';
import '../styles/notice-envelope-preview.css';

const scenarios = [
  ['current', '当前公告'], ['empty', '空列表'], ['many', '多公告'], ['long', '长文单段']
] as const;
type Scenario = (typeof scenarios)[number][0];
const longBody = '这是一段用于检查公告阅读区域的连续长文。纸面装饰应当保持比例，文字使用正常阅读字号，内容应在信纸内部连续滚动。请确认标题、日期、图片和功能按钮不会遮挡正文，也不会把整张信纸向下撑出屏幕。'.repeat(100);

function previewNotice(index: number): NoticeItem {
  return {
    id: `preview-notice-${index + 1}`, status: 'published',
    title: index === 0 ? '置顶公告：阅读与返回流程' : `公告 ${String(index + 1).padStart(2, '0')} · 信纸列表滚动验收`,
    date: '2026-12-10',
    body: `这是一条临时验收公告，用于检查第 ${index + 1} 条公告的打开、返回与前后切换。\n\n这些测试内容仅存在于当前预览，不会保存至网站公告。`,
    pinned: index === 0, order: index, images: []
  };
}

export default function NoticeEnvelopePreview({ notices }: { notices: NoticeItem[] }) {
  const [scenario, setScenario] = useState<Scenario>('current');
  const shownNotices = useMemo(() => {
    if (scenario === 'current') return notices;
    if (scenario === 'empty') return [];
    if (scenario === 'many') return Array.from({ length: 24 }, (_, index) => previewNotice(index));
    return [{ ...previewNotice(0), id: 'preview-long-notice', title: '长文单段阅读验收', body: longBody }];
  }, [notices, scenario]);

  return <main className="notice-prototype" data-prototype-scenario={scenario}>
    <a className="notice-prototype-home" href={sitePath('/')}>回首页</a>
    <header className="notice-prototype-intro">
      <p>公告信封 · 独立验收</p>
      <h1>打开一封公告</h1>
      <p>结构原型：占位美术，验证遮挡、比例与状态，不是最终视觉。</p>
    </header>
    <section className="notice-prototype-controls" aria-label="验收场景">
      {scenarios.map(([id, label]) => <button type="button" key={id} aria-pressed={scenario === id} onClick={() => setScenario(id)}>{label}</button>)}
    </section>
    <p className="notice-prototype-description" role="status">
      {scenario === 'current' ? `当前已发布公告 ${notices.length} 条，保存后台内容后刷新此页即可重读。` :
        scenario === 'empty' ? '空公告状态：检查开信、空列表提示与收回。' :
        scenario === 'many' ? '24 条临时公告：检查列表内部滚动、置顶、序号和前后切换。' :
        `一段 ${longBody.length} 字连续长文：检查正文内部滚动与返回，不按字数切断正文。`}
    </p>
    <div className="notice-prototype-stage">
      <div className="notice-prototype-envelope">
        <NoticeEnvelope key={scenario} notices={shownNotices} editMode={false} slotRotate={0}/>
      </div>
    </div>
    <p className="notice-prototype-note">点击信封，依次检查解封、抽纸、公告列表、正文阅读与收回。临时验收内容不会写入后台。</p>
  </main>;
}
