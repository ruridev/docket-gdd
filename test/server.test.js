// The HTTP guards: Host, Origin, the API header and the session.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startServer } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(() => s.stop());

test('signed out, the page is the sign-in page and the API answers 401', async () => {
  const page = await (await fetch(s.base + '/')).text();
  assert.match(page, /authForm/);
  const r = await fetch(s.base + '/api/anything', { headers: { 'X-Docket-Gdd': '1' } });
  assert.equal(r.status, 401);
});

test('the API needs its header, and a foreign Origin is refused', async () => {
  assert.equal((await s.call('/api/auth', { headers: { 'X-Docket-Gdd': '' } })).status, 403);
  assert.equal((await s.call('/api/auth', { headers: { Origin: 'http://evil.example' } })).status, 403);
});

test('a request for another host name is refused (DNS rebinding)', async () => {
  // fetch() can't set Host, so use http.request
  const status = await new Promise((resolve, reject) => {
    http.get(s.base + '/', { headers: { Host: 'evil.example' } }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject);
  });
  assert.equal(status, 403);
});

test('signed in, the page is the app and static files stay inside web/', async () => {
  const page = await (await fetch(s.base + '/', { headers: { Cookie: s.cookie } })).text();
  assert.match(page, /id="steps"/);
  assert.equal((await fetch(s.base + '/..%2Fpackage.json')).status, 404);
  assert.equal((await s.call('/api/auth')).data.user, 'alice');
  assert.equal((await s.call('/api/unknown')).status, 404);
});

test('a letter split between two pieces of a request body is saved whole', async () => {
  const { project } = (await s.call('/api/projects', { method: 'POST', body: { title: 'Split' } })).data;
  const body = Buffer.from(JSON.stringify({ data: { values: { pitch: { text: 'Café cats' } }, memos: {} }, base: project.updatedAt }));
  const k = body.indexOf(0xc3) + 1; // inside the two bytes of the accented letter
  const status = await new Promise((resolve, reject) => {
    const req = http.request(`${s.base}/api/projects/${project.id}`, {
      method: 'PUT',
      headers: { 'X-Docket-Gdd': s.token, Cookie: s.cookie, 'Content-Type': 'application/json', 'Content-Length': body.length },
    }, (r) => { r.resume(); resolve(r.statusCode); });
    req.on('error', reject);
    req.write(body.subarray(0, k));
    setTimeout(() => req.end(body.subarray(k)), 100);
  });
  assert.equal(status, 200);
  assert.equal((await s.call(`/api/projects/${project.id}`)).data.project.data.values.pitch.text, 'Café cats');
});

test('only the page on port 4600 and this app itself may show it in a frame', async () => {
  const res = await fetch(`${s.base}/`);
  const fa = /frame-ancestors([^;]*)/.exec(res.headers.get('content-security-policy'))[1].trim();
  assert.equal(fa, "'self' http://localhost:4600 http://127.0.0.1:4600");
  assert.equal(res.headers.get('x-frame-options'), null);
});
