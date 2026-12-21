import { useEffect, useMemo, useRef, useState } from 'react';
import { HolidayUtil } from 'lunar-typescript';
import type { ScheduleMonth } from '@folio/shared';
import { calendarMonth, calendarStatusText, daySchedule, moveMonth, todayKey } from '../lib/schedule-calendar';
import '../styles/schedule-calendar.css';
import ScheduleDoodle from './ScheduleDoodle';

export default function ScheduleCalendar({ open, records, error, onClose }: { open: boolean; records: ScheduleMonth[]; error: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [month, setMonth] = useState(() => todayKey().slice(0, 7));
  const [selected, setSelected] = useState(todayKey);
  const [closing, setClosing] = useState(false);
  const [direction, setDirection] = useState(1);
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
    setDirection(next < month ? -1 : 1);
    setMonth(next); setSelected(next + '-01');
  };
  return <dialog ref={dialog} className={'schedule-calendar' + (closing ? ' closing' : '')} aria-labelledby="schedule-calendar-title"
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}
    onAnimationEnd={event => { if (event.target === event.currentTarget && closing) { dialog.current!.close(); setClosing(false); onClose(); } }}>
    <div className="schedule-calendar-panel">
      <header className="schedule-calendar-header"><h2 id="schedule-calendar-title">档期<ScheduleDoodle /></h2><button className="schedule-calendar-close" type="button" aria-label="关闭档期日历" autoFocus onClick={close}>×</button></header>
      <div className="schedule-calendar-layout"><section className="schedule-calendar-sheet" aria-label="月历">
      <div className="schedule-calendar-month-head"><div className="schedule-calendar-month-label"><time className="schedule-calendar-month-title" dateTime={month}>{month.slice(0, 4)}年{Number(month.slice(5))}月</time><span className="schedule-calendar-stamp" aria-hidden="true">排期</span></div>
      <div className="schedule-calendar-navigation"><div><button type="button" aria-label="上个月" disabled={month === '1901-01'} onClick={() => changeMonth(moveMonth(month, -1))}>上个月</button><button type="button" onClick={() => { const date = todayKey(); setDirection(date.slice(0, 7) < month ? -1 : 1); setToday(date); setMonth(date.slice(0, 7)); setSelected(date); }}>今天</button><button type="button" aria-label="下个月" disabled={month === '2100-12'} onClick={() => changeMonth(moveMonth(month, 1))}>下个月</button></div></div></div>
      <div className="schedule-calendar-legend" aria-label="档期图例"><span data-status="free"><i aria-hidden="true" />空闲</span><span data-status="busy"><i aria-hidden="true" />忙碌</span></div>
      <div className="schedule-calendar-week" aria-hidden="true">{'一二三四五六日'.split('').map(day => <span key={day}>{day}</span>)}</div><div key={month} className="schedule-calendar-grid" data-direction={direction} role="group" aria-label={month + ' 日期'}>
        {Array.from({ length: calendar.offset }, (_, index) => <span key={'empty-' + index} aria-hidden="true"/>)}
        {calendar.days.map(day => {
          const info = daySchedule(records, day.date);
          return <button key={day.date} type="button" className="schedule-calendar-day" data-status={info.status} data-today={day.date === today} aria-pressed={day.date === selected} aria-current={day.date === today ? 'date' : undefined}
            aria-label={[day.date, calendarStatusText[info.status], ...day.festivals, ...info.tags, info.note].filter(Boolean).join('，')}
            title={[calendarStatusText[info.status], ...day.festivals, ...info.tags, info.note].filter(Boolean).join(' · ')} onClick={() => setSelected(day.date)} onMouseEnter={() => setSelected(day.date)} onFocus={() => setSelected(day.date)}>
            <span className="schedule-calendar-number"><span>{day.day}</span>{day.holiday && <small>{day.holiday.work ? '班' : '休'}</small>}</span>
            <span className="schedule-calendar-day-lunar">{day.lunar}</span>
            {day.festivals.length > 0 && <i className="schedule-calendar-event-mark" aria-hidden="true" />}
          </button>;
        })}
      </div></section>
      <aside className="schedule-calendar-detail" aria-live="polite"><div className="schedule-calendar-detail-content">
        <div className="schedule-calendar-detail-heading"><time dateTime={selected}>{Number(selected.slice(5, 7))}月{Number(selected.slice(8))}日</time><strong data-status={detail.status}>{calendarStatusText[detail.status]}</strong></div>
        <p className="schedule-calendar-lunar"><span>星期{'日一二三四五六'[new Date(selected + 'T00:00:00Z').getUTCDay()]}</span>{chosen && <span>农历{chosen.lunar}</span>}</p>
        {chosen && chosen.festivals.length > 0 && <div className="schedule-calendar-detail-festivals">{chosen.festivals.map(festival => <p key={festival}>{festival}</p>)}</div>}
        {chosen?.holiday && <p className="schedule-calendar-holiday">{chosen.holiday.name} · {chosen.holiday.work ? '调休上班' : '放假'}</p>}
        {detail.tags.length > 0 && <ul className="schedule-calendar-tags">{detail.tags.map((tag, index) => <li key={index}>{tag}</li>)}</ul>}{detail.note && <p className="schedule-calendar-note">{detail.note}</p>}
      </div></aside></div>
      {(!hasHolidaySchedule || error) && <footer className="schedule-calendar-footer">{!hasHolidaySchedule && <span>本年度调休数据尚未收录，节日名称照常显示。</span>}{error && <p role="status">{error}</p>}</footer>}
    </div>
  </dialog>;
}
