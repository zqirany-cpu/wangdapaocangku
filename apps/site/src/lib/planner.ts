import type { Availability } from '@folio/shared';

export type MonthAvailability = { month: string; firstStatus: Availability | 'queued'; secondStatus: Availability | 'queued' };
const shanghai = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit" });

export function todayKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)!.value).join('-');
}

export function currentMonth(now = new Date()) {
  const parts = shanghai.formatToParts(now);
  return parts.find(part => part.type === "year")!.value + "-" + parts.find(part => part.type === "month")!.value;
}

export function sixMonths(start: string, records: MonthAvailability[]) {
  const [year, month] = start.split("-").map(Number);
  const byMonth = new Map(records.map(record => [record.month, record]));
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 + index, 1));
    const key = date.toISOString().slice(0, 7);
    const record = byMonth.get(key);
    return {
      month: key, label: index === 0 ? "本月" : (date.getUTCMonth() + 1) + "月",
      first: record?.firstStatus ?? "unset", second: record?.secondStatus ?? "unset"
    };
  });
}
