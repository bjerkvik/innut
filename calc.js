// calc.js — pure calculation functions (browser + Node)
export function parseHM(hm) {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
}

export function minutesBetween(start, end) {
  const diff = parseHM(end) - parseHM(start);
  if (diff < 0) throw new Error(`end ${end} is before start ${start}`);
  return diff;
}

export function dayGrossMinutes(sessions) {
  // Stored data may hold an inverted session (end < start, e.g. synced from an
  // older app version); count it as zero rather than letting a throw take down
  // rendering and sync. minutesBetween stays strict for form validation.
  return sessions
    .filter((s) => s.end != null)
    .reduce((sum, s) => sum + Math.max(0, parseHM(s.end) - parseHM(s.start)), 0);
}

export function isWeekend(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay(); // 0 Sun .. 6 Sat
  return day === 0 || day === 6;
}

export function defaultLunchMinutes(dateStr) {
  return isWeekend(dateStr) ? 0 : 20;
}

export function effectiveLunchMinutes(dateStr, lunchOverrides = {}) {
  const o = lunchOverrides[dateStr];
  return o ? o.minutes : defaultLunchMinutes(dateStr);
}

export function dayNetMinutes(grossMinutes, lunchMinutes) {
  return Math.max(0, grossMinutes - lunchMinutes);
}

export function roundHours(minutes) {
  return Math.round((minutes / 60) * 100) / 100;
}

export function dayNorm(dateStr) {
  return isWeekend(dateStr) ? 0 : 7.5;
}

export function dailyFlex(netHours, dateStr) {
  return Math.round((netHours - dayNorm(dateStr)) * 100) / 100;
}

export function formatHours(h) {
  return h.toFixed(2);
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toKey(dt) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

// Shift a YYYY-MM-DD key by whole calendar days. Uses setDate() on local date
// components — NOT epoch-ms arithmetic — so it never crosses a DST boundary and
// lands on the wrong calendar day (e.g. 23:00 the previous Sunday).
export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + n);
  return toKey(dt);
}

// Monday (YYYY-MM-DD) of the Mon–Sun week containing dateStr, in local time.
export function weekStartKey(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const offset = (dt.getDay() + 6) % 7; // days since Monday (Mon=0 … Sun=6)
  return addDays(dateStr, -offset);
}

// Human label for a week given its Monday key and today's date.
export function weekLabel(mondayKey, todayStr) {
  const currentMonday = weekStartKey(todayStr);
  if (mondayKey === currentMonday) return 'This week';
  if (mondayKey === addDays(currentMonday, -7)) return 'Last week';

  const sundayKey = addDays(mondayKey, 6);
  const [my, mm, md] = mondayKey.split('-').map(Number);
  const [sy, sm, sd] = sundayKey.split('-').map(Number);
  const start = `${MONTHS[mm - 1]} ${md}`;
  const end = mm === sm ? `${sd}` : `${MONTHS[sm - 1]} ${sd}`;
  const curYear = Number(todayStr.slice(0, 4));
  const suffix = my === curYear && sy === curYear ? '' : `, ${sy}`;
  return `${start} – ${end}${suffix}`;
}

// Group all session days into Mon–Sun weeks, newest week first, each week
// carrying its summed net/flex and its days (computeDay objects) newest first.
export function groupWeeks(data) {
  const byWeek = new Map();
  for (const date of new Set(data.sessions.map((s) => s.date))) {
    const key = weekStartKey(date);
    if (!byWeek.has(key)) byWeek.set(key, []);
    byWeek.get(key).push(date);
  }
  const weeks = [];
  for (const [mondayKey, dates] of byWeek) {
    const days = dates.sort().reverse().map((date) => computeDay(data, date));
    // Sum the per-day displayed values so the week header always equals the
    // sum of its visible day rows (no raw-minute rounding drift).
    const net = Math.round(days.reduce((s, d) => s + d.netHours, 0) * 100) / 100;
    const flex = Math.round(days.reduce((s, d) => s + d.flex, 0) * 100) / 100;
    weeks.push({ mondayKey, net, flex, days });
  }
  return weeks.sort((a, b) => b.mondayKey.localeCompare(a.mondayKey));
}

export function computeDay(data, dateStr) {
  const daySessions = data.sessions.filter((s) => s.date === dateStr);
  const grossMinutes = dayGrossMinutes(daySessions);
  const lunchMinutes = effectiveLunchMinutes(dateStr, data.lunchOverrides);
  const netMinutes = dayNetMinutes(grossMinutes, lunchMinutes);
  const netHours = roundHours(netMinutes);
  const [y, m, d] = dateStr.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  return {
    date: dateStr, weekday, grossMinutes, lunchMinutes, netMinutes,
    netHours, norm: dayNorm(dateStr), flex: dailyFlex(netHours, dateStr),
  };
}
