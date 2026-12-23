// projects.js — pure logic for project hours and the Xledger week table
import {
  addDays, computeDay, effectiveLunchMinutes, isWeekend, roundHours, MONTHS,
} from './calc.js';

const round2 = (n) => Math.round(n * 100) / 100 + 0; // + 0 turns -0 into 0
const hoursKey = (date, id) => `${date}|${id}`;
const norm = (s) => (s || '').trim().toLowerCase();

// ---- state transitions ----
function putProject(data, id, project, now) {
  return { ...data, updatedAt: now, projects: { ...data.projects, [id]: { ...project, updatedAt: now } } };
}

export function addProject(data, { name, code }, ctx) {
  // Re-adding a removed project brings back the original, so its hours stay on one row.
  const removed = Object.entries(data.projects || {}).find(([, p]) =>
    !p.active && norm(p.name) === norm(name) && norm(p.code) === norm(code));
  if (removed) return putProject(data, removed[0], { ...removed[1], active: true }, ctx.now);
  return putProject(data, ctx.id, {
    name: name.trim(), code: (code || '').trim(), active: true, createdAt: ctx.now,
  }, ctx.now);
}

export function updateProject(data, id, patch, ctx) {
  return putProject(data, id, { ...data.projects[id], ...patch }, ctx.now);
}

export function setProjectHours(data, date, id, hours, ctx) {
  const clamped = round2(Math.min(24, Math.max(0, hours)));
  return {
    ...data,
    updatedAt: ctx.now,
    projectHours: { ...data.projectHours, [hoursKey(date, id)]: { hours: clamped, updatedAt: ctx.now } },
  };
}

// ---- reading ----
export function getHours(data, date, id) {
  return data.projectHours?.[hoursKey(date, id)]?.hours ?? 0;
}

function allProjects(data) {
  return Object.entries(data.projects || {})
    .map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a.id.localeCompare(b.id));
}

// Active projects, plus removed ones that still have hours on this day.
export function projectsForDay(data, date) {
  return allProjects(data).filter((p) => p.active || getHours(data, date, p.id) > 0);
}

export function daySplit(data, date) {
  const { netHours: net, grossMinutes } = computeDay(data, date);
  const assigned = round2(allProjects(data).reduce((sum, p) => sum + getHours(data, date, p.id), 0));
  return {
    net,
    assigned,
    rest: round2(net - assigned),
    pause: roundHours(Math.min(grossMinutes, effectiveLunchMinutes(date, data.lunchOverrides))),
    pending: data.sessions.some((s) => s.date === date && s.end == null),
  };
}

// Mon–Fri, plus Saturday/Sunday when something is logged there.
export function weekDates(data, monday) {
  return [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n)).filter((date) =>
    !isWeekend(date)
    || data.sessions.some((s) => s.date === date)
    || allProjects(data).some((p) => getHours(data, date, p.id) > 0));
}

// Rows in Xledger's order. A null cell means the day is not finished yet.
export function xledgerTable(data, monday) {
  const dates = weekDates(data, monday);
  const splits = dates.map((date) => daySplit(data, date));
  const rows = [
    { kind: 'pause', label: 'PAUSE', cells: splits.map((s) => (s.pending ? null : s.pause)) },
    { kind: 'time', label: 'TIME – Normaltid', cells: splits.map((s) => (s.pending ? null : s.rest)) },
  ];
  for (const p of allProjects(data)) {
    const cells = dates.map((date) => getHours(data, date, p.id));
    if (cells.some((h) => h > 0)) rows.push({ kind: 'project', label: p.name, code: p.code, cells });
  }
  const total = dates.map((_, i) =>
    (splits[i].pending ? null : round2(rows.reduce((sum, r) => sum + r.cells[i], 0))));
  return { dates, rows, total, pending: splits.some((s) => s.pending) };
}

// ---- text ----
export function parseHours(text) {
  const t = text.trim().replace(',', '.');
  if (t === '') return 0;
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
}

export function formatComma(hours) {
  return hours.toFixed(2).replace('.', ',');
}

export function isoWeek(dateStr) {
  // The ISO week belongs to the year of its Thursday.
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
}

export function weekTitle(monday) {
  const [, m1, d1] = monday.split('-').map(Number);
  const [, m2, d2] = addDays(monday, 4).split('-').map(Number);
  const range = m1 === m2 ? `${d1}–${d2} ${MONTHS[m1 - 1]}` : `${d1} ${MONTHS[m1 - 1]} – ${d2} ${MONTHS[m2 - 1]}`;
  return `Week ${isoWeek(monday)} · ${range}`;
}
