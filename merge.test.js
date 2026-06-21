// merge.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeData } from './merge.js';

const base = () => ({ version: 1, updatedAt: '2026-06-01T00:00:00.000Z', sessions: [], lunchOverrides: {}, deleted: {} });

test('union of sessions by id', () => {
  const a = { ...base(), sessions: [{ id: '1', date: '2026-06-23', start: '08:00', end: '12:00', updatedAt: 't1' }] };
  const b = { ...base(), sessions: [{ id: '2', date: '2026-06-23', start: '13:00', end: '16:00', updatedAt: 't1' }] };
  const m = mergeData(a, b);
  assert.equal(m.sessions.length, 2);
});

test('latest updatedAt wins on same id', () => {
  const a = { ...base(), sessions: [{ id: '1', date: '2026-06-23', start: '08:00', end: '12:00', updatedAt: '2026-06-23T10:00:00.000Z' }] };
  const b = { ...base(), sessions: [{ id: '1', date: '2026-06-23', start: '08:00', end: '13:00', updatedAt: '2026-06-23T11:00:00.000Z' }] };
  const m = mergeData(a, b);
  assert.equal(m.sessions.length, 1);
  assert.equal(m.sessions[0].end, '13:00');
});

test('tombstone deletes a session', () => {
  const a = { ...base(), sessions: [{ id: '1', date: '2026-06-23', start: '08:00', end: '12:00', updatedAt: '2026-06-23T10:00:00.000Z' }] };
  const b = { ...base(), deleted: { '1': '2026-06-23T11:00:00.000Z' } };
  const m = mergeData(a, b);
  assert.equal(m.sessions.length, 0);
  assert.ok(m.deleted['1']);
});

test('a newer edit resurrects over an older tombstone', () => {
  const a = { ...base(), sessions: [{ id: '1', date: '2026-06-23', start: '08:00', end: '12:00', updatedAt: '2026-06-23T12:00:00.000Z' }] };
  const b = { ...base(), deleted: { '1': '2026-06-23T11:00:00.000Z' } };
  const m = mergeData(a, b);
  assert.equal(m.sessions.length, 1);
});

test('lunch overrides merge by latest updatedAt', () => {
  const a = { ...base(), lunchOverrides: { '2026-06-23': { minutes: 0, updatedAt: '2026-06-23T10:00:00.000Z' } } };
  const b = { ...base(), lunchOverrides: { '2026-06-23': { minutes: 20, updatedAt: '2026-06-23T11:00:00.000Z' } } };
  const m = mergeData(a, b);
  assert.equal(m.lunchOverrides['2026-06-23'].minutes, 20);
});

test('result updatedAt is the max of inputs', () => {
  const a = { ...base(), updatedAt: '2026-06-23T10:00:00.000Z' };
  const b = { ...base(), updatedAt: '2026-06-23T11:00:00.000Z' };
  assert.equal(mergeData(a, b).updatedAt, '2026-06-23T11:00:00.000Z');
});
