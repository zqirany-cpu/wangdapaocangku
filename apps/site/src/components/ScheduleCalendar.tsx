import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { HolidayUtil } from 'lunar-typescript';
import type { ScheduleMonth } from '@folio/shared';
import { calendarMonth, calendarStatusText, daySchedule, moveMonth, todayKey } from '../lib/schedule-calendar';
import '../styles/schedule-calendar.css';

export default function ScheduleCalendar({ open, records, error, onClose }: { open: boolean; records: ScheduleMonth[]; error: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [month, setMonth] = useState(() => todayKey().slice(0, 7));
  const [selected, setSelected] = useState(todayKey);
  const [closing, setClosing] = useState(false);
  const [today, setToday] = useState(todayKey);
  const calendar = useMemo(() => calendarMonth(month), [month]);
  const chosen = calendar.days.find(day => day.date === selected)!;
  const detail = daySchedule(records, selected);
  const hasHolidaySchedule = HolidayUtil.getHolidays(Number(month.slice(0, 4))).length > 0;
  useEffect(() => {
    const node = dialog.current!;
    if (open && !node.open) { setClosing(false); setToday(todayKey()); node.showModal(); }
    if (!open && node.open) node.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setToday(todayKey()), 60000);
    return () => clearInterval(timer);
  }, [open]);
  const close = () => {
    if (closing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { dialog.current!.close(); onClose(); }
    else setClosing(true);
  };
  const changeMonth = (next: string) => {
    if (next < '1901-01' || next > '2100-12') return;
    setMonth(next); setSelected(next + '-01');
  };
  return <dialog ref={dialog} className={'schedule-calendar' + (closing ? ' closing' : '')} aria-labelledby="schedule-calendar-title"
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}
    onAnimationEnd={event => { if (event.target === event.currentTarget && closing) { dialog.current!.close(); setClosing(false); onClose(); } }}>
    <div className="schedule-calendar-panel">
      <header className="schedule-calendar-header"><div><span>AVAILABILITY</span><h2 id="schedule-calendar-title">档期日历</h2></div><button type="button" aria-label="关闭档期日历" autoFocus onClick={close}><X size={20}/></button></header>
      <div className="schedule-calendar-navigation"><button type="button" aria-label="上个月" disabled={month === '1901-01'} onClick={() => changeMonth(moveMonth(month, -1))}><ChevronLeft size={18}/></button><label>月份<input aria-label="日历月份" type="month" min="1901-01" max="2100-12" value={month} onInput={event => { if (event.currentTarget.validity.valid && event.currentTarget.value) changeMonth(event.currentTarget.value); }} onChange={event => { if (event.target.validity.valid && event.target.value) changeMonth(event.target.value); }}/></label><button type="button" aria-label="下个月" disabled={month === '2100-12'} onClick={() => changeMonth(moveMonth(month, 1))}><ChevronRight size={18}/></button><button type="button" onClick={() => { const date = todayKey(); setToday(date); setMonth(date.slice(0, 7)); setSelected(date); }}>今天</button></div>
      <div className="schedule-calendar-layout"><div><div className="schedule-calendar-week" aria-hidden="true">{'一二三四五六日'.split('').map(day => <span key={day}>{day}</span>)}</div><div className="schedule-calendar-grid" role="group" aria-label={month + ' 日期'}>
        {Array.from({ length: calendar.offset }, (_, index) => <span key={'empty-' + index} aria-hidden="true"/>)}
        {calendar.days.map(day => {
          const info = daySchedule(records, day.date), marked = info.tags.length > 0 || !!info.note;
          return <button key={day.date} type="button" className="schedule-calendar-day" data-status={info.status} data-today={day.date === today} aria-pressed={day.date === selected} aria-current={day.date === today ? 'date' : undefined}
            aria-label={[day.date, calendarStatusText[info.status], ...day.festivals, ...info.tags, info.note].filter(Boolean).join('，')}
            title={[...day.festivals, ...info.tags, info.note].filter(Boolean).join(' · ')} onClick={() => setSelected(day.date)} onMouseEnter={() => setSelected(day.date)} onFocus={() => setSelected(day.date)}>
            <span className="schedule-calendar-number">{day.day}{day.holiday && <small>{day.holiday.work ? '班' : '休'}</small>}</span>
            <span className="schedule-calendar-festival">{day.festivals[0] || day.lunar}</span><span className="schedule-calendar-status">{calendarStatusText[info.status]}{marked && <i aria-label="有标记或备注"/>}</span>
          </button>;
        })}
      </div></div><aside className="schedule-calendar-detail" aria-live="polite"><time dateTime={selected}>{selected}</time><strong data-status={detail.status}>{calendarStatusText[detail.status]}</strong><p className="schedule-calendar-source">{detail.explicit ? '当日独立排期' : '继承当月' + (Number(selected.slice(8)) <= 15 ? '上半月' : '下半月') + '排期'}</p>
        {chosen && chosen.festivals.length > 0 && <p>{chosen.festivals.join(' · ')}</p>}{chosen?.holiday && <p>{chosen.holiday.name} · {chosen.holiday.work ? '调休上班' : '放假'}</p>}
        {detail.tags.length > 0 && <ul className="schedule-calendar-tags">{detail.tags.map((tag, index) => <li key={index}>{tag}</li>)}</ul>}<p className="schedule-calendar-note">{detail.note || '当日暂无额外备注。'}</p>
      </aside></div>
      <footer className="schedule-calendar-footer"><span>日期排期优先于半月排期 · 日期圆点表示标签或备注</span>{!hasHolidaySchedule && <span>本年度调休数据尚未收录，节日名称照常显示。</span>}{error && <p role="status">{error}</p>}</footer>
    </div>
  </dialog>;
}
