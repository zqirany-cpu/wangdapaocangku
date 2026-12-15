import assert from 'node:assert/strict';
import test from 'node:test';
import { currentMonth, sixMonths } from '../src/lib/planner.ts';

test('rolls the six-month window across Shanghai midnight and fills missing half-months', () => {
  const previous = currentMonth(new Date('2026-12-31T15:59:59.999Z'));
  const next = currentMonth(new Date('2026-12-31T16:00:00.000Z'));
  assert.equal(previous, '2026-12');
  assert.equal(next, '2027-01');
  const months = sixMonths(previous, [{ month: next, firstStatus: 'busy', secondStatus: 'free' }]);
  assert.deepEqual(months.map(item => item.label), ['本月', '1月', '2月', '3月', '4月', '5月']);
  assert.deepEqual(months[0], { month: previous, label: '本月', first: 'unset', second: 'unset' });
  assert.deepEqual(months[1], { month: next, label: '1月', first: 'busy', second: 'free' });
  assert.equal(sixMonths(next, [])[5].month, '2027-06');
});
