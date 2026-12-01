// Projects: the store's checks, and the API end to end.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkData, checkTitle } from '../server/projects.js';
import { startServer } from './helpers.js';

test('titles are trimmed, and empty, long or control-character titles are refused', () => {
  assert.equal(checkTitle('  Mail cat  '), 'Mail cat');
  assert.equal(checkTitle(' '), null);
  assert.equal(checkTitle('x'.repeat(101)), null);
  assert.equal(checkTitle('a\nb'), null);
});

test('data must be plain, small JSON with word keys', () => {
  assert.ok(checkData({ pitch: { text: 'hi' }, refs: [{ name: 'a' }], traits: { combat: true } }));
  assert.ok(!checkData({ 'bad key': 1 }));
  assert.ok(!checkData({ s: 'x'.repeat(4001) }));
  assert.ok(!checkData({ n: Infinity }));
  let deep = 1;
  for (let i = 0; i < 14; i++) deep = { d: deep };
  assert.ok(!checkData(deep));
});

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('a project is created, listed, saved, renamed and deleted', async () => {
  assert.deepEqual((await s.call('/api/projects')).data.projects, []);
  assert.equal((await s.call('/api/projects', { method: 'POST', body: { title: '' } })).status, 400);
  const { project } = (await s.call('/api/projects', { method: 'POST', body: { title: 'Mail cat' } })).data;
  assert.match(project.id, /^[0-9a-f]{12}$/);

  const data = { values: { pitch: { text: 'A cat delivers mail' } }, memos: { pitch: 'draft' } };
  const saved = await s.call(`/api/projects/${project.id}`, { method: 'PUT', body: { data, base: project.updatedAt } });
  assert.equal(saved.status, 200);
  assert.equal((await s.call(`/api/projects/${project.id}`, { method: 'PUT', body: { data: [], base: saved.data.project.updatedAt } })).status, 400);
  assert.equal((await s.call(`/api/projects/${project.id}`, { method: 'PUT', body: { title: 'Post cat' } })).status, 200);
  const got = (await s.call(`/api/projects/${project.id}`)).data.project;
  assert.equal(got.title, 'Post cat');
  assert.deepEqual(got.data, data);

  const file = path.join(s.dataDir, 'projects', `${project.id}.json`);
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal((await s.call('/api/projects')).data.projects[0].title, 'Post cat');

  assert.equal((await s.call(`/api/projects/${project.id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await s.call(`/api/projects/${project.id}`)).status, 404);
  assert.ok(!fs.existsSync(file));
});

test('a save based on an older copy is refused, so another tab cannot overwrite newer changes', async () => {
  const { project } = (await s.call('/api/projects', { method: 'POST', body: { title: 'Two tabs' } })).data;
  const url = `/api/projects/${project.id}`;
  await new Promise((r) => setTimeout(r, 5));
  const first = await s.call(url, { method: 'PUT', body: { data: { memos: { a: 'new' } }, base: project.updatedAt } });
  assert.equal(first.status, 200);
  assert.notEqual(first.data.project.updatedAt, project.updatedAt);
  const stale = await s.call(url, { method: 'PUT', body: { data: { memos: {} }, base: project.updatedAt } });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.error, 'stale');
  // A page from before this check sends no base at all.
  assert.equal((await s.call(url, { method: 'PUT', body: { data: { memos: {} } } })).status, 409);
  assert.deepEqual((await s.call(url)).data.project.data, { memos: { a: 'new' } });
  const next = await s.call(url, { method: 'PUT', body: { data: { memos: { a: 'newer' } }, base: first.data.project.updatedAt } });
  assert.equal(next.status, 200);
});

test('an id that is not ours is not found, path tricks included', async () => {
  assert.equal((await s.call('/api/projects/..%2F..%2Fauth')).status, 404);
  assert.equal((await s.call('/api/projects/000000000000')).status, 404);
  assert.equal((await s.call('/api/projects/000000000000', { method: 'DELETE' })).status, 404);
});
