// state.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyData, findOpenSession, clockIn, clockOut, addSession,
  editSession, deleteSession, setLunchOverride,
} from './state.js';

const ctx = (id, now) => ({ id, now });

test('emptyData has the expected shape', () => {
  const d = emptyData();
  assert.deepEqual(d.sessions, []);
  assert.deepEqual(d.lunchOverrides, {});
  assert.deepEqual(d.deleted, {});
  assert.equal(d.version, 1);
});

test('clockIn opens a session, clockOut closes it', () => {
  let d = emptyData();
  d = clockIn(d, { date: '2026-06-23', time: '08:00' }, ctx('s1', 't1'));
  const open = findOpenSession(d);
  assert.equal(open.id, 's1');
  assert.equal(open.start, '08:00');
  assert.equal(open.end, null);
  d = clockOut(d, { time: '12:00' }, ctx('ignored', 't2'));
  assert.equal(findOpenSession(d), null);
  assert.equal(d.sessions[0].end, '12:00');
});

test('clockIn throws if already open', () => {
  let d = emptyData();
  d = clockIn(d, { date: '2026-06-23', time: '08:00' }, ctx('s1', 't1'));
  assert.throws(() => clockIn(d, { date: '2026-06-23', time: '09:00' }, ctx('s2', 't2')));
});

test('clockOut throws if nothing open', () => {
  assert.throws(() => clockOut(emptyData(), { time: '12:00' }, ctx('x', 't')));
});

test('clockOut closes a stale session from an earlier day at 23:59', () => {
  let d = clockIn(emptyData(), { date: '2026-08-12', time: '08:45' }, ctx('s1', 't1'));
  d = clockOut(d, { date: '2026-08-13', time: '08:01' }, ctx('x', 't2'));
  assert.equal(d.sessions[0].end, '23:59');
  assert.equal(findOpenSession(d), null);
});

test('clockOut clamps a same-day end to the start instead of inverting', () => {
  let d = clockIn(emptyData(), { date: '2026-08-12', time: '08:45' }, ctx('s1', 't1'));
  d = clockOut(d, { date: '2026-08-12', time: '08:01' }, ctx('x', 't2'));
  assert.equal(d.sessions[0].end, '08:45');
});

test('addSession appends a closed session', () => {
  const d = addSession(emptyData(), { date: '2026-06-23', start: '13:00', end: '16:00' }, ctx('s9', 't9'));
  assert.equal(d.sessions.length, 1);
  assert.equal(d.sessions[0].id, 's9');
  assert.equal(d.sessions[0].end, '16:00');
});

test('editSession patches fields and bumps updatedAt', () => {
  let d = addSession(emptyData(), { date: '2026-06-23', start: '13:00', end: '16:00' }, ctx('s9', 't9'));
  d = editSession(d, 's9', { end: '17:00' }, ctx('x', 't10'));
  assert.equal(d.sessions[0].end, '17:00');
  assert.equal(d.sessions[0].updatedAt, 't10');
});

test('deleteSession removes and tombstones', () => {
  let d = addSession(emptyData(), { date: '2026-06-23', start: '13:00', end: '16:00' }, ctx('s9', 't9'));
  d = deleteSession(d, 's9', ctx('x', 't11'));
  assert.equal(d.sessions.length, 0);
  assert.equal(d.deleted['s9'], 't11');
});

test('setLunchOverride records minutes and updatedAt', () => {
  const d = setLunchOverride(emptyData(), '2026-06-23', 0, ctx('x', 't12'));
  assert.equal(d.lunchOverrides['2026-06-23'].minutes, 0);
  assert.equal(d.lunchOverrides['2026-06-23'].updatedAt, 't12');
});
