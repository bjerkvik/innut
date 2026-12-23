// projects.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData } from './state.js';
import { mergeData } from './merge.js';
import {
  addProject, updateProject, setProjectHours, getHours, parseHours,
  formatComma, projectsForDay, weekDates, daySplit, xledgerTable, isoWeek, weekTitle,
} from './projects.js';

const ctx = (id, now) => ({ id, now });
const session = (id, date, start, end) => ({ id, date, start, end, updatedAt: 't0' });

// Mon 2026-03-02 .. Fri 2026-03-06, invented projects
function sample() {
  let d = {
    ...emptyData(),
    sessions: [
      session('a', '2026-03-02', '08:00', '16:26'), // gross 8.43, net 8.10
      session('b', '2026-03-03', '08:00', '15:10'), // gross 7.17, net 6.83
    ],
  };
  d = addProject(d, { name: 'Alpha', code: '100-1' }, ctx('p1', 't1'));
  d = addProject(d, { name: 'Beta', code: '' }, ctx('p2', 't2'));
  d = setProjectHours(d, '2026-03-02', 'p1', 3, ctx('', 't3'));
  d = setProjectHours(d, '2026-03-02', 'p2', 2, ctx('', 't3'));
  d = setProjectHours(d, '2026-03-03', 'p1', 1, ctx('', 't3'));
  return d;
}

test('documents without project fields still work', () => {
  const old = { version: 1, updatedAt: '', sessions: [session('a', '2026-03-02', '08:00', '16:00')], lunchOverrides: {}, deleted: {} };
  assert.deepEqual(projectsForDay(old, '2026-03-02'), []);
  assert.equal(daySplit(old, '2026-03-02').rest, 7.67);
  assert.equal(xledgerTable(old, '2026-03-02').rows.length, 2);
});

test('the rest of the day goes to TIME', () => {
  const d = sample();
  assert.deepEqual(daySplit(d, '2026-03-02'), { net: 8.1, assigned: 5, rest: 3.1, pause: 0.33, pending: false });
  assert.equal(daySplit(d, '2026-03-03').rest, 5.83);
});

test('too many project hours gives a negative rest', () => {
  const d = setProjectHours(sample(), '2026-03-02', 'p1', 9, ctx('', 't4'));
  assert.equal(daySplit(d, '2026-03-02').rest, -2.9);
});

test('a day with an open session is pending', () => {
  let d = sample();
  d = { ...d, sessions: [...d.sessions, session('c', '2026-03-04', '08:00', null)] };
  assert.equal(daySplit(d, '2026-03-04').pending, true);
  const t = xledgerTable(d, '2026-03-02');
  assert.equal(t.rows.find((r) => r.kind === 'time').cells[2], null);
  assert.equal(t.total[2], null);
  assert.equal(t.pending, true);
});

test('xledgerTable lists PAUSE, TIME, then projects, and totals the rows', () => {
  const t = xledgerTable(sample(), '2026-03-02');
  assert.deepEqual(t.dates.length, 5);
  assert.deepEqual(t.rows.map((r) => r.kind), ['pause', 'time', 'project', 'project']);
  assert.deepEqual(t.rows[0].cells, [0.33, 0.33, 0, 0, 0]);
  assert.deepEqual(t.rows[1].cells, [3.1, 5.83, 0, 0, 0]);
  assert.deepEqual(t.rows[2].cells, [3, 1, 0, 0, 0]);
  assert.deepEqual(t.total, [8.43, 7.16, 0, 0, 0]);
});

test('projects without hours that week are left out of the table', () => {
  const d = addProject(sample(), { name: 'Gamma', code: '' }, ctx('p3', 't6'));
  assert.ok(!xledgerTable(d, '2026-03-02').rows.some((r) => r.label === 'Gamma'));
});

test('a removed project keeps its old hours but leaves other days', () => {
  const d = updateProject(sample(), 'p2', { active: false }, ctx('', 't7'));
  assert.deepEqual(projectsForDay(d, '2026-03-02').map((p) => p.id), ['p1', 'p2']);
  assert.deepEqual(projectsForDay(d, '2026-03-04').map((p) => p.id), ['p1']);
  assert.ok(xledgerTable(d, '2026-03-02').rows.some((r) => r.label === 'Beta'));
});

test('adding a removed project again brings the same one back', () => {
  let d = updateProject(sample(), 'p1', { active: false }, ctx('', 't7'));
  d = addProject(d, { name: ' alpha ', code: '100-1' }, ctx('new', 't8'));
  assert.equal(Object.keys(d.projects).length, 2);
  assert.equal(d.projects.p1.active, true);
});

test('hours are kept between 0 and 24 and rounded', () => {
  let d = setProjectHours(sample(), '2026-03-02', 'p1', -1, ctx('', 't9'));
  assert.equal(getHours(d, '2026-03-02', 'p1'), 0);
  d = setProjectHours(d, '2026-03-02', 'p1', 99, ctx('', 't9'));
  assert.equal(getHours(d, '2026-03-02', 'p1'), 24);
});

test('parseHours accepts comma and dot and rejects nonsense', () => {
  assert.equal(parseHours('1,5'), 1.5);
  assert.equal(parseHours(' 1.25 '), 1.25);
  assert.equal(parseHours(''), 0);
  assert.equal(parseHours('abc'), null);
  assert.equal(parseHours('1,5,2'), null);
  assert.equal(parseHours('-1'), null);
});

test('formatComma', () => {
  assert.equal(formatComma(3.1), '3,10');
  assert.equal(formatComma(-2.9), '-2,90');
});

test('weekDates shows weekend days only when used', () => {
  assert.equal(weekDates(sample(), '2026-03-02').length, 5);
  let d = sample();
  d = { ...d, sessions: [...d.sessions, session('w', '2026-03-07', '10:00', '12:00')] };
  assert.deepEqual(weekDates(d, '2026-03-02').slice(5), ['2026-03-07']);
  const e = setProjectHours(sample(), '2026-03-08', 'p1', 1, ctx('', 't'));
  assert.deepEqual(weekDates(e, '2026-03-02').slice(5), ['2026-03-08']);
});

test('week numbers and titles across New Year', () => {
  assert.equal(isoWeek('2026-12-14'), 51);
  assert.equal(isoWeek('2026-12-28'), 53);
  assert.equal(isoWeek('2027-01-04'), 1);
  assert.equal(weekTitle('2026-12-14'), 'Week 51 · 14–18 Dec');
  assert.equal(weekTitle('2026-12-28'), 'Week 53 · 28 Dec – 1 Jan');
});

test('merge keeps the newest project and hours from either side', () => {
  const a = sample();
  let b = updateProject(a, 'p1', { name: 'Alpha 2' }, ctx('', 't8'));
  b = setProjectHours(b, '2026-03-02', 'p2', 4, ctx('', 't8'));
  const a2 = setProjectHours(a, '2026-03-03', 'p2', 1, ctx('', 't9'));
  for (const m of [mergeData(a2, b), mergeData(b, a2)]) {
    assert.equal(m.projects.p1.name, 'Alpha 2');
    assert.equal(getHours(m, '2026-03-02', 'p2'), 4);
    assert.equal(getHours(m, '2026-03-03', 'p2'), 1);
  }
});

test('merging with an old document or backup keeps projects', () => {
  const old = { version: 1, updatedAt: '', sessions: [], lunchOverrides: {}, deleted: {} };
  assert.equal(getHours(mergeData(old, sample()), '2026-03-02', 'p1'), 3);
  assert.equal(getHours(mergeData(sample(), old), '2026-03-02', 'p1'), 3);
});
