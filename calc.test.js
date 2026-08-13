// calc.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseHM, minutesBetween, dayGrossMinutes, isWeekend, defaultLunchMinutes,
  effectiveLunchMinutes, dayNetMinutes, roundHours, dayNorm, dailyFlex,
  formatHours, computeDay, weekStartKey, weekLabel, groupWeeks,
} from './calc.js';

test('parseHM converts HH:MM to minutes', () => {
  assert.equal(parseHM('00:00'), 0);
  assert.equal(parseHM('07:40'), 460);
  assert.equal(parseHM('15:30'), 930);
});

test('minutesBetween computes positive durations and rejects negatives', () => {
  assert.equal(minutesBetween('07:40', '12:00'), 260);
  assert.equal(minutesBetween('12:30', '15:30'), 180);
  assert.throws(() => minutesBetween('15:30', '07:40'));
});

test('dayGrossMinutes sums only closed sessions', () => {
  const sessions = [
    { id: 'a', date: '2026-06-23', start: '07:40', end: '12:00' },
    { id: 'b', date: '2026-06-23', start: '12:30', end: '15:30' },
    { id: 'c', date: '2026-06-23', start: '20:00', end: null },
  ];
  assert.equal(dayGrossMinutes(sessions), 440);
});

test('dayGrossMinutes counts an inverted session as zero instead of throwing', () => {
  const sessions = [
    { id: 'a', date: '2026-08-12', start: '08:45', end: '08:01' }, // corrupt: closed next morning
    { id: 'b', date: '2026-08-12', start: '12:30', end: '15:30' },
  ];
  assert.equal(dayGrossMinutes(sessions), 180);
});

test('isWeekend detects Sat/Sun', () => {
  assert.equal(isWeekend('2026-06-23'), false); // Tuesday
  assert.equal(isWeekend('2026-06-20'), true);  // Saturday
  assert.equal(isWeekend('2026-06-21'), true);  // Sunday
});

test('defaultLunchMinutes is 20 on weekdays, 0 on weekends', () => {
  assert.equal(defaultLunchMinutes('2026-06-23'), 20);
  assert.equal(defaultLunchMinutes('2026-06-20'), 0);
});

test('effectiveLunchMinutes honours per-day override', () => {
  const overrides = { '2026-06-23': { minutes: 0, updatedAt: 'x' } };
  assert.equal(effectiveLunchMinutes('2026-06-23', overrides), 0);
  assert.equal(effectiveLunchMinutes('2026-06-24', overrides), 20);
});

test('dayNetMinutes clamps at zero', () => {
  assert.equal(dayNetMinutes(440, 20), 420);
  assert.equal(dayNetMinutes(10, 20), 0);
});

test('roundHours gives 2-decimal half-up hours', () => {
  assert.equal(roundHours(420), 7.0);
  assert.equal(roundHours(460), 7.67);
  assert.equal(roundHours(450), 7.5);
});

test('dayNorm is 7.5 weekday, 0 weekend', () => {
  assert.equal(dayNorm('2026-06-23'), 7.5);
  assert.equal(dayNorm('2026-06-20'), 0);
});

test('dailyFlex subtracts the norm', () => {
  assert.equal(dailyFlex(7.0, '2026-06-23'), -0.5);
  assert.equal(dailyFlex(3.0, '2026-06-20'), 3.0);
});

test('formatHours always shows 2 decimals', () => {
  assert.equal(formatHours(7), '7.00');
  assert.equal(formatHours(7.666), '7.67');
});

test('weekStartKey returns the Monday of the week (Mon–Sun)', () => {
  assert.equal(weekStartKey('2026-06-22'), '2026-06-22'); // Monday → itself
  assert.equal(weekStartKey('2026-06-23'), '2026-06-22'); // Tuesday
  assert.equal(weekStartKey('2026-06-27'), '2026-06-22'); // Saturday
  assert.equal(weekStartKey('2026-06-21'), '2026-06-15'); // Sunday → previous Monday
  assert.equal(weekStartKey('2026-07-01'), '2026-06-29'); // crosses month back to June
});

test('weekLabel names the current and prior weeks, ranges the rest', () => {
  const today = '2026-06-27'; // current week starts Mon 2026-06-22
  assert.equal(weekLabel('2026-06-22', today), 'This week');
  assert.equal(weekLabel('2026-06-15', today), 'Last week');
  assert.equal(weekLabel('2026-06-08', today), 'Jun 8 – 14');
});

test('weekLabel handles cross-month spans and past years', () => {
  assert.equal(weekLabel('2026-06-29', '2026-07-15'), 'Jun 29 – Jul 5');
  assert.equal(weekLabel('2025-06-09', '2026-06-27'), 'Jun 9 – 15, 2025');
});

test('groupWeeks buckets days into Mon–Sun weeks, newest first, summing totals', () => {
  const data = {
    sessions: [
      { id: 'a', date: '2026-06-23', start: '07:40', end: '12:00' }, // Tue net 7.0  flex -0.5
      { id: 'b', date: '2026-06-23', start: '12:30', end: '15:30' },
      { id: 'c', date: '2026-06-24', start: '09:00', end: '17:00' }, // Wed net 7.67 flex 0.17
      { id: 'd', date: '2026-06-15', start: '08:00', end: '16:00' }, // prev Mon net 7.67 flex 0.17
    ],
    lunchOverrides: {},
  };
  const weeks = groupWeeks(data);
  assert.equal(weeks.length, 2);

  assert.equal(weeks[0].mondayKey, '2026-06-22'); // newest week first
  assert.equal(weeks[0].net, 14.67);              // 7.0 + 7.67
  assert.equal(weeks[0].flex, -0.33);             // -0.5 + 0.17
  assert.deepEqual(weeks[0].days.map((d) => d.date), ['2026-06-24', '2026-06-23']); // newest day first

  assert.equal(weeks[1].mondayKey, '2026-06-15');
  assert.equal(weeks[1].net, 7.67);
  assert.equal(weeks[1].flex, 0.17);
});

test('computeDay aggregates a full weekday', () => {
  const data = {
    sessions: [
      { id: 'a', date: '2026-06-23', start: '07:40', end: '12:00' },
      { id: 'b', date: '2026-06-23', start: '12:30', end: '15:30' },
    ],
    lunchOverrides: {},
  };
  const d = computeDay(data, '2026-06-23');
  assert.equal(d.grossMinutes, 440);
  assert.equal(d.lunchMinutes, 20);
  assert.equal(d.netMinutes, 420);
  assert.equal(d.netHours, 7.0);
  assert.equal(d.norm, 7.5);
  assert.equal(d.flex, -0.5);
});
