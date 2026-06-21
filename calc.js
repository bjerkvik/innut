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
  return sessions
    .filter((s) => s.end != null)
    .reduce((sum, s) => sum + minutesBetween(s.start, s.end), 0);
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
