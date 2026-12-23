// merge.js — pure merge / conflict resolution for two data docs
function maxStr(a, b) {
  if (a == null) return b;
  if (b == null) return a;
  return a > b ? a : b;
}

// Union of two keyed maps; per key the entry with the latest updatedAt wins.
function mergeNewest(a = {}, b = {}) {
  const out = { ...a };
  for (const [key, entry] of Object.entries(b)) {
    if (!out[key] || (entry.updatedAt || '') > (out[key].updatedAt || '')) out[key] = entry;
  }
  return out;
}

export function mergeData(a, b) {
  // Sessions: union by id, latest updatedAt wins
  const byId = new Map();
  for (const s of [...(a.sessions || []), ...(b.sessions || [])]) {
    const existing = byId.get(s.id);
    if (!existing || (s.updatedAt || '') > (existing.updatedAt || '')) byId.set(s.id, s);
  }

  // Deleted tombstones: union by id, latest timestamp wins
  const deleted = {};
  for (const src of [a.deleted || {}, b.deleted || {}]) {
    for (const [id, ts] of Object.entries(src)) deleted[id] = maxStr(deleted[id], ts);
  }

  // Apply tombstones unless the surviving session edit is newer
  const sessions = [];
  for (const s of byId.values()) {
    const tomb = deleted[s.id];
    if (tomb && (s.updatedAt || '') <= tomb) continue;
    sessions.push(s);
  }

  return {
    version: 1,
    updatedAt: maxStr(a.updatedAt, b.updatedAt),
    sessions: sessions.sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start)),
    lunchOverrides: mergeNewest(a.lunchOverrides, b.lunchOverrides),
    deleted,
    projects: mergeNewest(a.projects, b.projects),
    projectHours: mergeNewest(a.projectHours, b.projectHours),
  };
}
