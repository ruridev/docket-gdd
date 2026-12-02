// tools/gdd.mjs: the rail for an agent to read, and a checked import of a whole design as a new project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, tmpDir } from './helpers.js';

function gdd(args, { dataDir = tmpDir('tool'), input } = {}) {
  const dir = tmpDir('in');
  const extra = [];
  if (input !== undefined) {
    const file = path.join(dir, 'design.json');
    fs.writeFileSync(file, typeof input === 'string' ? input : JSON.stringify(input));
    extra.push(file);
  }
  const r = spawnSync(process.execPath, ['tools/gdd.mjs', ...args, ...extra], { cwd: ROOT, env: { ...process.env, DOCKET_GDD_DATA: dataDir }, encoding: 'utf8' });
  let out = null;
  try { out = JSON.parse(r.stdout); } catch { /* not json */ }
  return { code: r.status, out, stderr: r.stderr, dataDir };
}

const projects = (dataDir) => {
  try { return fs.readdirSync(path.join(dataDir, 'projects')); } catch { return []; }
};

const good = {
  title: 'Mail cat',
  values: {
    pitch: { text: 'A lost cat delivers letters across a broken town' },
    fun: { rows: [{ act: 'Find the way to a door', why: 'Every street is a small puzzle' }, { act: 'Read the letters', why: 'Each one tells a story' }] },
    traits: { combat: false, economy: true },
    audience: { platforms: ['pc', 'mobile'], session: 'mid' },
    systems: { rows: [{ name: 'Delivery', rule: 'Take a letter to its door', fun: 'Find the way to a door' }] },
  },
  memos: { pitch: 'From the first page of the old document' },
};

test('cards lists every card with its fields, picks and the trait that shows it', () => {
  const { code, out } = gdd(['cards']);
  assert.equal(code, 0);
  const ids = out.cards.map((c) => c.id);
  for (const id of ['pitch', 'fun', 'traits', 'systems', 'items', 'money']) assert.ok(ids.includes(id), id);
  const systems = out.cards.find((c) => c.id === 'systems');
  assert.equal(systems.fields[0].type, 'rows');
  assert.equal(systems.fields[0].max, 12);
  assert.equal(systems.fields[0].columns.find((c) => c.id === 'fun').pickFrom, 'fun.rows.act');
  assert.equal(out.cards.find((c) => c.id === 'money').when, 'economy');
  assert.ok(out.cards.find((c) => c.id === 'audience').fields.find((f) => f.id === 'session').options.some((o) => o.id === 'mid'));
  assert.equal(out.limits.line, 1000);
  assert.equal(out.limits.memo, 4000);
});

test('every trait in step 1 turns on a card of its own, hidden while the answer is no', () => {
  const { out } = gdd(['cards']);
  const traits = out.cards.find((c) => c.id === 'traits').fields.map((f) => f.id);
  for (const t of traits) assert.ok(out.cards.some((c) => c.when === t), `no card for ${t}`);
});

test('the screens step ends with controls: input devices, then each action with its input and, optionally, its screen', () => {
  const { out } = gdd(['cards']);
  const ids = out.cards.map((c) => c.id);
  assert.equal(ids.indexOf('controls'), ids.indexOf('wires') + 1);
  const controls = out.cards.find((c) => c.id === 'controls');
  assert.deepEqual(controls.fields.map((f) => [f.id, f.type]), [['devices', 'multi'], ['rows', 'rows']]);
  const screen = controls.fields[1].columns.find((c) => c.id === 'screen');
  assert.equal(screen.pickFrom, 'screens.rows.name');
  assert.equal(screen.optional, true);
});

test('the rail ends with a production step: art, sound, build order and risks', () => {
  const { out } = gdd(['cards']);
  const last = out.cards.slice(-4);
  assert.deepEqual(last.map((c) => c.id), ['art', 'sound', 'milestones', 'risks']);
  assert.ok(last.every((c) => c.step === last[0].step && !c.when));
  assert.deepEqual(last[2].fields[0].columns.map((c) => c.id), ['name', 'includes', 'done']);
});

test('screens, flow and links have room for a whole game', () => {
  const { out } = gdd(['cards']);
  const max = (id) => out.cards.find((c) => c.id === id).fields[0].max;
  assert.deepEqual([max('screens'), max('flow'), max('links')], [30, 60, 16]);
});

test('a good design is imported as a new project, picks given as text become picks', () => {
  const dataDir = tmpDir('tool');
  const checked = gdd(['check'], { dataDir, input: good });
  assert.equal(checked.code, 0, checked.stderr);
  assert.equal(checked.out.ok, true);
  assert.deepEqual(projects(dataDir), []); // check writes nothing

  const { code, out } = gdd(['import'], { dataDir, input: good });
  assert.equal(code, 0);
  assert.match(out.project.id, /^[0-9a-f]{12}$/);
  const p = JSON.parse(fs.readFileSync(path.join(dataDir, 'projects', `${out.project.id}.json`), 'utf8'));
  assert.equal(p.title, 'Mail cat');
  assert.deepEqual(p.data.values.systems.rows, [{ name: 'Delivery', rule: 'Take a letter to its door', fun: { i: 0, seen: 'Find the way to a door' } }]);
  assert.deepEqual(p.data.values.audience.platforms, ['pc', 'mobile']);
  assert.deepEqual(p.data.memos, good.memos);
  const card = Object.fromEntries(out.cards.map((c) => [c.id, c]));
  assert.equal(card.pitch.status, 'done');
  assert.equal(card.goal.status, 'empty');
  assert.equal(card.money.status, 'empty');
  assert.equal(card.money.hidden, undefined); // shown, since the economy trait is yes
  // A card with some fields answered is still "empty" on the rail; the answered fields tell it apart.
  assert.equal(card.traits.status, 'empty');
  assert.deepEqual(card.traits.answered, ['combat', 'economy']);
  assert.deepEqual(card.audience.answered, ['platforms', 'session']);
  assert.deepEqual(card.goal.answered, []);

  gdd(['import'], { dataDir, input: good });
  assert.equal(projects(dataDir).length, 2); // a second import is another project, the first is kept
});

test('a card that needs review says which rows and columns are unfinished, picks apart', () => {
  const input = {
    title: 'Mail cat',
    values: {
      fun: { rows: [{ act: 'Find the way', why: 'A small puzzle' }] },
      systems: { rows: [{ name: 'Delivery', rule: 'Take a letter', fun: 'Find the way' }, { name: 'Shop', rule: 'Buy a bike' }, { name: 'Post office', fun: 'Find the way' }] },
    },
  };
  const { code, out } = gdd(['check'], { input });
  assert.equal(code, 0);
  const systems = out.cards.find((c) => c.id === 'systems');
  assert.equal(systems.status, 'review');
  assert.deepEqual(systems.unfinished, [
    { field: 'rows', row: 1, missing: ['fun'], missingPicks: ['fun'] },
    { field: 'rows', row: 2, missing: ['rule'], missingPicks: [] },
  ]);
  assert.equal(out.cards.find((c) => c.id === 'fun').unfinished, undefined);
});

test('anything that would not fit or would be lost stops the import, each named', () => {
  const bad = {
    title: 'Mail cat',
    values: {
      pitch: { text: 'x'.repeat(1001) },
      nope: { text: 'Unknown card' },
      goal: { goal: 'Escape', extra: 'Unknown field' },
      audience: { session: 'forever' },
      fun: { rows: [{ act: 'Walk' }, { act: 'Read' }, { act: 'Sort' }, { act: 'Nap' }] }, // max 3
      systems: { rows: [{ name: 'Delivery', fun: 'Something no fun row says' }] },
    },
    memos: { pitch: 'y'.repeat(4001), ghost: 'Unknown card' },
  };
  const { code, out, dataDir } = gdd(['import'], { input: bad });
  assert.equal(code, 1);
  assert.equal(out.ok, false);
  const where = out.errors.map((e) => e.where);
  for (const w of ['pitch.text', 'nope', 'goal.extra', 'audience.session', 'fun.rows', 'systems.rows.0.fun', 'memos.pitch', 'memos.ghost']) assert.ok(where.includes(w), `${w} in ${where}`);
  assert.deepEqual(projects(dataDir), []);
});

test('a missing or bad title, broken JSON and a missing file are refused', () => {
  assert.equal(gdd(['import'], { input: { values: {} } }).out.errors[0].where, 'title');
  assert.equal(gdd(['import'], { input: { title: ' ', values: {} } }).out.errors[0].where, 'title');
  assert.equal(gdd(['check'], { input: '{ not json' }).code, 1);
  assert.equal(gdd(['check', path.join(tmpDir('none'), 'missing.json')]).code, 1);
  assert.equal(gdd(['what']).code, 2);
});
