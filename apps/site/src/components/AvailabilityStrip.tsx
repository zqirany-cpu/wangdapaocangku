import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { defaultExperience, type ScheduleStyle, type Availability } from "@folio/shared";
import { currentMonth, sixMonths, type MonthAvailability } from "../lib/planner";
import "../styles/planner.css";

const statusText = { free: "空闲", busy: "忙碌", unset: "未设置", queued: "排单中" };

type Editing = { onStartChange: (month: string | undefined) => void; onStatusChange: (month: string, half: 'first' | 'second', status: Availability) => void };
export default function AvailabilityStrip({ initialMonth, records, styleConfig = defaultExperience.schedule, editing }: { initialMonth: string; records: MonthAvailability[]; styleConfig?: ScheduleStyle; editing?: Editing }) {
  const [start, setStart] = useState(styleConfig.startMonth === undefined ? initialMonth : styleConfig.startMonth);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    let timer: number;
    const sync = () => {
      clearTimeout(timer);
      setStart(styleConfig.startMonth === undefined ? currentMonth() : styleConfig.startMonth);
      const day = 86400000;
      timer = window.setTimeout(sync, day - (Date.now() + 8 * 3600000) % day);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", sync); };
  }, [styleConfig.startMonth]);
  return <div className="planner-window" style={{ '--planner-month-bg': styleConfig.monthBackground, '--planner-gap': styleConfig.gap + 'px', '--planner-bar-thickness': styleConfig.barThickness + 'px' } as CSSProperties}><ol className="planner-table">
    {sixMonths(start, records).map((month, index) => <li className="planner-month" key={month.month} data-month={month.month}>
      {editing && index === 0 ? <label className="planner-start"><span>{styleConfig.startMonth === undefined ? month.label : month.month}</span><input aria-label="排期起始月份" type="month" value={start} onChange={event => { if (event.target.value) editing.onStartChange(event.target.value); }}/></label> : <time dateTime={month.month}>{index === 0 && styleConfig.startMonth !== undefined ? month.month : month.label}</time>}
      <div className="planner-bar">{([month.first, month.second] as const).map((status, half) => {
        const key = month.month + "-" + half;
        return <button key={half} type="button" className="availability" data-status={status}
          aria-label={month.month + (half ? " 下半月 " : " 上半月 ") + statusText[status]}
          data-selected={status !== "unset" && selected === key}
          onClick={() => { if (editing) editing.onStatusChange(month.month, half === 0 ? 'first' : 'second', status === 'busy' ? 'free' : status === 'free' ? 'unset' : 'busy'); else setSelected(status === "unset" || selected === key ? null : key); }}
          onBlur={() => setSelected(null)} onKeyDown={event => { if (event.key === "Escape") { setSelected(null); event.currentTarget.blur(); } }}>
          {status !== "unset" && <span className="availability-tip" aria-hidden="true">{statusText[status]}</span>}
        </button>;
      })}</div>
    </li>)}
  </ol></div>;
}
