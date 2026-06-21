// state.js — pure state transitions over the data document
export function emptyData() {
  return { version: 1, updatedAt: '', sessions: [], lunchOverrides: {}, deleted: {} };
}

export function findOpenSession(data) {
  return data.sessions.find((s) => s.end == null) || null;
}

function touch(data, now) {
  return { ...data, updatedAt: now };
}

export function clockIn(data, { date, time }, ctx) {
  if (findOpenSession(data)) throw new Error('already clocked in');
  const session = { id: ctx.id, date, start: time, end: null, updatedAt: ctx.now };
  return touch({ ...data, sessions: [...data.sessions, session] }, ctx.now);
}

export function clockOut(data, { time }, ctx) {
  const open = findOpenSession(data);
  if (!open) throw new Error('not clocked in');
  const sessions = data.sessions.map((s) =>
    s.id === open.id ? { ...s, end: time, updatedAt: ctx.now } : s);
  return touch({ ...data, sessions }, ctx.now);
}

export function addSession(data, { date, start, end }, ctx) {
  const session = { id: ctx.id, date, start, end, updatedAt: ctx.now };
  return touch({ ...data, sessions: [...data.sessions, session] }, ctx.now);
}

export function editSession(data, id, patch, ctx) {
  const sessions = data.sessions.map((s) =>
    s.id === id ? { ...s, ...patch, updatedAt: ctx.now } : s);
  return touch({ ...data, sessions }, ctx.now);
}

export function deleteSession(data, id, ctx) {
  const sessions = data.sessions.filter((s) => s.id !== id);
  const deleted = { ...data.deleted, [id]: ctx.now };
  return touch({ ...data, sessions, deleted }, ctx.now);
}

export function setLunchOverride(data, date, minutes, ctx) {
  const lunchOverrides = { ...data.lunchOverrides, [date]: { minutes, updatedAt: ctx.now } };
  return touch({ ...data, lunchOverrides }, ctx.now);
}
