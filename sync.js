// sync.js — GitHub Gist read/push. Pure helpers + thin fetch I/O.
export const GIST_FILENAME = 'innut-data.json';
const API = 'https://api.github.com';

export function buildDataFile(data) {
  return JSON.stringify(data, null, 2);
}

function headers(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

export async function findGist(token, fetchImpl = fetch) {
  const res = await fetchImpl(`${API}/gists?per_page=100`, { headers: headers(token), cache: 'no-store' });
  if (!res.ok) throw new Error(`findGist failed: ${res.status}`);
  const gists = await res.json();
  const match = gists.find((g) => g.files && g.files[GIST_FILENAME]);
  return match ? match.id : null;
}

export async function pullGist(token, gistId, fetchImpl = fetch) {
  if (!gistId) return null;
  const res = await fetchImpl(`${API}/gists/${gistId}`, { headers: headers(token), cache: 'no-store' });
  if (!res.ok) throw new Error(`pullGist failed: ${res.status}`);
  const gist = await res.json();
  const file = gist.files && gist.files[GIST_FILENAME];
  if (!file || !file.content) return null;
  return JSON.parse(file.content);
}

export async function pushGist(token, gistId, data, fetchImpl = fetch) {
  const body = {
    description: 'Innut time data',
    public: false,
    files: { [GIST_FILENAME]: { content: buildDataFile(data) } },
  };
  const url = gistId ? `${API}/gists/${gistId}` : `${API}/gists`;
  const method = gistId ? 'PATCH' : 'POST';
  const res = await fetchImpl(url, { method, headers: headers(token), body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`pushGist failed: ${res.status}`);
  const gist = await res.json();
  return gist.id;
}

// Runs the fetch → merge → upload cycle. Never uploads without a successful fetch first, so a
// device with old data cannot overwrite newer data, and repeats if something changed meanwhile.
export function createSyncer({
  getToken, getGistId, setGistId, getData, applyRemote, onState, isOnline,
  api = { findGist, pullGist, pushGist },
}) {
  let version = 0;        // bumped on every local change
  let syncedVersion = 0;  // last version known to be on GitHub
  let running = null;

  async function cycle(token) {
    const v = version;
    const gistId = getGistId() || await api.findGist(token);
    const remote = gistId ? await api.pullGist(token, gistId) : null;
    if (remote) applyRemote(remote);
    const upToDate = remote && buildDataFile(remote) === buildDataFile(getData());
    setGistId(upToDate ? gistId : await api.pushGist(token, gistId, getData()));
    syncedVersion = v;
  }

  async function run() {
    const token = getToken();
    if (!token) { onState('local'); return 'local'; }
    onState('syncing');
    try {
      do { await cycle(token); } while (version !== syncedVersion);
      onState('synced');
      return 'synced';
    } catch (e) {
      const result = isOnline() ? 'error' : 'offline';
      onState(result, e.message);
      return result;
    }
  }

  return {
    markChanged() { version++; },
    isDirty: () => version !== syncedVersion,
    sync() {
      running ??= run().finally(() => { running = null; });
      return running;
    },
  };
}
