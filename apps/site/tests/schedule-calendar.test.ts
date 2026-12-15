import assert from 'node:assert/strict';
import test from 'node:test';
import { scheduleMonthSchema } from '@folio/shared';
import { calendarMonth, daySchedule, moveMonth, summarySchedule, todayKey } from '../src/lib/schedule-calendar.ts';

test('daily overrides inherit, mix into the half-month summary and disappear cleanly', () => {
  const record = scheduleMonthSchema.parse({ id: 'december', month: '2026-12', status: 'published', firstStatus: 'busy', secondStatus: 'free', days: [{ date: '2026-12-18', availability: 'queued', tags: ['加急'], note: '确认需求后排单' }, { date: '2026-12-19', tags: ['休息'], note: '仅备注，不覆盖状态' }] });
  assert.equal(daySchedule([record], '2026-12-15').status, 'busy');
  assert.equal(daySchedule([record], '2026-12-16').status, 'free');
  assert.equal(daySchedule([record], '2026-12-18').status, 'queued');
  assert.equal(daySchedule([record], '2026-12-19').explicit, false);
  assert.deepEqual(summarySchedule([record]), [{ month: '2026-12', firstStatus: 'busy', secondStatus: 'queued' }]);
  record.days = [];
  assert.equal(summarySchedule([record])[0]!.secondStatus, 'free');
  assert.equal(daySchedule([{ ...record, status: 'hidden' }], '2026-12-16').status, 'unset');
});

test('date schema rejects impossible, duplicate and cross-month entries', () => {
  const month = { id: 'month', month: '2026-02', status: 'published' };
  for (const days of [[{ date: '2026-02-29', tags: [], note: '' }], [{ date: '2026-03-01', tags: [], note: '' }], Array(2).fill({ date: '2026-02-17', tags: [], note: '' })]) assert.equal(scheduleMonthSchema.safeParse({ ...month, days }).success, false);
});

test('calendar handles leap days, year rollover, Shanghai today and lunar festivals', () => {
  assert.equal(calendarMonth('2028-02').days.length, 29);
  assert.equal(calendarMonth('2026-02').days.length, 28);
  assert.equal(moveMonth('2026-12', 1), '2027-01');
  assert.equal(todayKey(new Date('2026-12-11T17:00:00Z')), '2026-12-12');
  assert(calendarMonth('2026-02').days.find(day => day.date === '2026-02-17')!.festivals.includes('春节'));
  assert(calendarMonth('2026-06').days.find(day => day.date === '2026-06-19')!.festivals.includes('端午节'));
  assert(calendarMonth('2026-10').days[0]!.festivals.includes('国庆节'));
  assert.equal(calendarMonth('2027-02').days.find(day => day.date === '2027-02-06')!.holiday!.work, false);
});
