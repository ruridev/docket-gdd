// Design projects, one JSON file each in data/projects/. The server does not know the steps:
// it only checks that what the page sends is small, plain JSON.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ID = /^[0-9a-f]{12}$/;
const MAX_TITLE = 100;
export const MAX_STRING = 4000;
const MAX_ITEMS = 200; // array items or object keys, per level
const MAX_DEPTH = 12; // e.g. data.review.findings[i].applied.changes[j].before[row].column.i
export const MAX_BYTES = 256 * 1024;

export function checkTitle(input) {
  const title = String(input ?? '').trim();
  if (!title || title.length > MAX_TITLE || /[\u0000-\u001f\u007f]/.test(title)) return null;
  return title;
}

/** True when v is plain JSON within the limits: strings, numbers, booleans, null, arrays, objects with word keys. */
export function checkData(v, depth = 0) {
  if (depth > MAX_DEPTH) return false;
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'string') return v.length <= MAX_STRING;
  if (Array.isArray(v)) return v.length <= MAX_ITEMS && v.every((x) => checkData(x, depth + 1));
  if (typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return false;
  const keys = Object.keys(v);
  return keys.length <= MAX_ITEMS && keys.every((k) => /^[\w-]{1,64}$/.test(k) && checkData(v[k], depth + 1));
}

export class Projects {
  constructor(dir) {
    this.dir = dir;
  }

  file(id) {
    return ID.test(id) ? path.join(this.dir, `${id}.json`) : null;
  }

  get(id) {
    const f = this.file(id);
    if (!f) return null;
    try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; }
  }

  save(p) {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const f = this.file(p.id);
    const tmp = `${f}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(p, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, f);
    return p;
  }

  list() {
    let names = [];
    try { names = fs.readdirSync(this.dir); } catch { /* no projects yet */ }
    return names
      .filter((n) => n.endsWith('.json'))
      .map((n) => this.get(n.slice(0, -5)))
      .filter(Boolean)
      .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  create(title) {
    const now = new Date().toISOString();
    return this.save({ id: crypto.randomBytes(6).toString('hex'), title, createdAt: now, updatedAt: now, data: {} });
  }

  update(id, { title, data }) {
    const p = this.get(id);
    if (!p) return null;
    return this.save({ ...p, ...(title !== undefined && { title }), ...(data !== undefined && { data }), updatedAt: new Date().toISOString() });
  }

  remove(id) {
    const f = this.file(id);
    if (!f) return false;
    try { fs.unlinkSync(f); return true; } catch { return false; }
  }

  /** Handles /api/projects[/<id>]. Returns { status, body }, or null for other paths. */
  async route(req, pathname, readBody) {
    const m = pathname.match(/^\/api\/projects(?:\/([^/]+))?$/);
    if (!m) return null;
    const id = m[1];
    if (!id) {
      if (req.method === 'GET') return { status: 200, body: { projects: this.list() } };
      if (req.method !== 'POST') return { status: 405, body: { error: 'method' } };
      const title = checkTitle((await readBody())?.title);
      return title ? { status: 200, body: { project: this.create(title) } } : { status: 400, body: { error: 'title' } };
    }
    if (!this.get(id)) return { status: 404, body: { error: 'not_found' } };
    if (req.method === 'GET') return { status: 200, body: { project: this.get(id) } };
    if (req.method === 'DELETE') return { status: 200, body: { ok: this.remove(id) } };
    if (req.method !== 'PUT') return { status: 405, body: { error: 'method' } };
    const body = await readBody();
    if (!body || typeof body !== 'object') return { status: 400, body: { error: 'body' } };
    // base: the updatedAt of the copy the page edited, required with data. A newer file means another
    // tab or an edit outside the app got there first.
    if ('data' in body && body.base !== this.get(id).updatedAt) return { status: 409, body: { error: 'stale' } };
    const change = {};
    if ('title' in body) {
      change.title = checkTitle(body.title);
      if (!change.title) return { status: 400, body: { error: 'title' } };
    }
    if ('data' in body) {
      if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data) || !checkData(body.data) || JSON.stringify(body.data).length > MAX_BYTES) {
        return { status: 400, body: { error: 'data' } };
      }
      change.data = body.data;
    }
    return { status: 200, body: { project: this.update(id, change) } };
  }
}
