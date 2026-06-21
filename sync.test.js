// sync.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDataFile, GIST_FILENAME, pushGist, pullGist, findGist } from './sync.js';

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
