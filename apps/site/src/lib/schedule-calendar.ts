import { HolidayUtil, Solar } from 'lunar-typescript';
import type { ScheduleMonth } from '@folio/shared';
export { todayKey } from './planner.ts';

export type CalendarStatus = 'free' | 'busy' | 'queued' | 'unset';
export const calendarStatusText = { free: '可约', busy: '已满', queued: '排单中', unset: '未排' };
const commonEvents = new Set(['世界环境日', '世界地球日', '世界读书日', '植树节', '青年节', '教师节', '中国医师节', '国家公祭日', '国际护士节', '世界艾滋病日', '全国交通安全日', '全国法制宣传日', '世界残疾人日', '西安事变纪念日']);
export function moveMonth(month: string, delta: number) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year!, number! - 1 + delta, 1)).toISOString().slice(0, 7);
}
export function daySchedule(records: ScheduleMonth[], date: string) {
  const record = records.find(row => row.status === 'published' && row.month === date.slice(0, 7));
  const override = record?.days?.find(day => day.date === date);
  const inherited = Number(date.slice(8)) <= 15 ? record?.firstStatus : record?.secondStatus;
  return { status: override?.availability ?? inherited ?? 'unset', tags: override?.tags ?? [], note: override?.note ?? '', explicit: override?.availability !== undefined };
}
export function summarySchedule(records: ScheduleMonth[]) {
  return records.filter(row => row.status === 'published').map(row => {
    const [year, month] = row.month.split('-').map(Number);
    const last = new Date(Date.UTC(year!, month!, 0)).getUTCDate();
    const half = (start: number, end: number): CalendarStatus => {
      const statuses = new Set(Array.from({ length: end - start + 1 }, (_, index) => daySchedule(records, `${row.month}-${String(start + index).padStart(2, '0')}`).status));
      return statuses.size === 1 ? [...statuses][0]! : 'queued';
    };
    return { month: row.month, firstStatus: half(1, 15), secondStatus: half(16, last) };
  });
}
export function calendarMonth(month: string) {
  const [year, number] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year!, number! - 1, 1));
  const last = new Date(Date.UTC(year!, number!, 0)).getUTCDate();
  return { offset: (first.getUTCDay() + 6) % 7, days: Array.from({ length: last }, (_, index) => {
    const day = index + 1;
    const date = `${month}-${String(day).padStart(2, '0')}`;
    const solar = Solar.fromYmd(year!, number!, day), lunar = solar.getLunar();
    const holiday = HolidayUtil.getHoliday(date);
    const festivals = [...new Set([...solar.getFestivals(), ...lunar.getFestivals(), ...solar.getOtherFestivals().filter(name => commonEvents.has(name)), ...(lunar.getJieQi() ? [lunar.getJieQi()] : [])])];
    return { date, day, festivals, lunar: lunar.getDayInChinese(), holiday: holiday ? { name: holiday.getName(), work: holiday.isWork() } : null };
  }) };
}
