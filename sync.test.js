// sync.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDataFile, GIST_FILENAME, pushGist, pullGist, findGist, createSyncer } from './sync.js';

test('buildDataFile produces parseable pretty JSON', () => {
  const data = { version: 1, sessions: [], lunchOverrides: {}, deleted: {} };
  const str = buildDataFile(data);
  assert.ok(str.includes('\n')); // pretty-printed
  assert.deepEqual(JSON.parse(str), data);
});

test('pushGist creates a gist when gistId is null', async () => {
  const calls = [];
  const fakeFetch = async (url, opts) => {
    calls.push({ url, method: opts.method });
    return { ok: true, json: async () => ({ id: 'NEWID' }) };
  };
  const id = await pushGist('tok', null, { version: 1, sessions: [], lunchOverrides: {}, deleted: {} }, fakeFetch);
  assert.equal(id, 'NEWID');
  assert.equal(calls[0].method, 'POST');
});

test('pushGist updates an existing gist with PATCH', async () => {
  const calls = [];
  const fakeFetch = async (url, opts) => {
    calls.push({ url, method: opts.method });
    return { ok: true, json: async () => ({ id: 'EXIST' }) };
  };
  const id = await pushGist('tok', 'EXIST', { version: 1, sessions: [], lunchOverrides: {}, deleted: {} }, fakeFetch);
  assert.equal(id, 'EXIST');
  assert.equal(calls[0].method, 'PATCH');
});

test('pullGist returns parsed data from the file', async () => {
  const fakeFetch = async () => ({
    ok: true,
    json: async () => ({ files: { [GIST_FILENAME]: { content: '{"version":1,"sessions":[],"lunchOverrides":{},"deleted":{}}' } } }),
  });
  const data = await pullGist('tok', 'EXIST', fakeFetch);
  assert.equal(data.version, 1);
});

test('findGist returns the id of the gist holding the data file', async () => {
  const fakeFetch = async () => ({
    ok: true,
    json: async () => ([{ id: 'G1', files: { 'other.json': {} } }, { id: 'G2', files: { [GIST_FILENAME]: {} } }]),
  });
  assert.equal(await findGist('tok', fakeFetch), 'G2');
});

// ---- createSyncer ----
function harness({ remote = { items: ['r'] }, token = 'tok', online = true } = {}) {
  const h = {
    data: { items: ['l'] }, remote, states: [], pushes: 0, gistId: 'G', failPull: false, onPush: null,
  };
  h.syncer = createSyncer({
    getToken: () => token,
    getGistId: () => h.gistId,
    setGistId: (id) => { h.gistId = id; },
    getData: () => h.data,
    applyRemote: (r) => { h.data = { items: [...new Set([...r.items, ...h.data.items])] }; },
    onState: (s) => h.states.push(s),
    isOnline: () => online,
    api: {
      findGist: async () => null,
      pullGist: async () => { if (h.failPull) throw new Error('pullGist failed: 500'); return h.remote; },
      pushGist: async (t, id, data) => {
        h.pushes++;
        const sent = structuredClone(data);
        if (h.onPush) { const f = h.onPush; h.onPush = null; await f(); }
        h.remote = sent;
        return id || 'NEW';
      },
    },
  });
  return h;
}

test('sync merges what is on GitHub before uploading', async () => {
  const h = harness();
  assert.equal(await h.syncer.sync(), 'synced');
  assert.deepEqual(h.remote.items, ['r', 'l']);
});

test('sync does not upload when fetching fails', async () => {
  const h = harness();
  h.failPull = true;
  h.syncer.markChanged();
  assert.equal(await h.syncer.sync(), 'error');
  assert.equal(h.pushes, 0);
  assert.deepEqual(h.remote.items, ['r']);
  assert.equal(h.syncer.isDirty(), true);
});

test('a change made during upload is uploaded before reporting synced', async () => {
  const h = harness();
  h.onPush = async () => {
    h.data = { items: [...h.data.items, 'late'] };
    h.syncer.markChanged();
    assert.equal(h.syncer.isDirty(), true);
  };
  assert.equal(await h.syncer.sync(), 'synced');
  assert.ok(h.remote.items.includes('late'));
  assert.equal(h.syncer.isDirty(), false);
  assert.deepEqual(h.states, ['syncing', 'synced']);
});

test('simultaneous calls share one run', async () => {
  const h = harness();
  const [a, b] = await Promise.all([h.syncer.sync(), h.syncer.sync()]);
  assert.deepEqual([a, b], ['synced', 'synced']);
  assert.equal(h.pushes, 1);
});

test('nothing is uploaded when GitHub already matches', async () => {
  const h = harness({ remote: { items: ['l'] } });
  assert.equal(await h.syncer.sync(), 'synced');
  assert.equal(h.pushes, 0);
});

test('without a token it stays local, and offline is reported as offline', async () => {
  assert.equal(await harness({ token: '' }).syncer.sync(), 'local');
  const h = harness({ online: false });
  h.failPull = true;
  assert.equal(await h.syncer.sync(), 'offline');
});

test('first sync creates the gist and remembers it', async () => {
  const h = harness();
  h.gistId = null;
  assert.equal(await h.syncer.sync(), 'synced');
  assert.equal(h.gistId, 'NEW');
});

test('pullGist bypasses the browser cache', async () => {
  let opts;
  await pullGist('tok', 'G', async (u, o) => { opts = o; return { ok: true, json: async () => ({ files: {} }) }; });
  assert.equal(opts.cache, 'no-store');
});
