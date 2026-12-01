// Card status: done, empty, and review when a picked item changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../web/logic.js';

const { status, stale, isFilled, refChoices } = globalThis.GddLogic;

const FUN = { card: 'fun', field: 'items' };
const systems = {
  id: 'systems',
  fields: [{ id: 'rows', type: 'rows', required: true, columns: [['name', 'Name'], ['fun', 'Fun', { ref: FUN }]] }],
};
const links = {
  id: 'links',
  fields: [{
    id: 'rows', type: 'rows', required: true, optionalBelow: 2,
    columns: [['from', 'From', { ref: { card: 'systems', field: 'rows', col: 'name' } }], ['to', 'To', { ref: { card: 'systems', field: 'rows', col: 'name' } }]],
  }],
};
const pick = (values, ref, i) => ({ i, seen: refChoices(values, ref).find((c) => c.i === i).text });

test('choices leave out blank items but keep their index', () => {
  assert.deepEqual(refChoices({ fun: { items: ['Explore', ' ', ' Race '] } }, FUN), [{ i: 0, text: 'Explore' }, { i: 2, text: 'Race' }]);
});

test('a row is filled once every column has a value or a pick', () => {
  const values = { fun: { items: ['Explore'] }, systems: { rows: [{ name: 'Map' }] } };
  assert.equal(status(systems, values), 'empty');
  values.systems.rows[0].fun = pick(values, FUN, 0);
  assert.equal(status(systems, values), 'done');
});

test('editing, removing or moving the picked item asks for review, and confirming clears it', () => {
  const values = { fun: { items: ['Explore', 'Race'] }, systems: { rows: [{ name: 'Map', fun: { i: 0, seen: 'Explore' } }] } };
  values.fun.items[0] = 'Explore alleys';
  assert.equal(status(systems, values), 'review');
  assert.deepEqual(stale(systems, values), [{ field: 'rows', row: 0, col: 'fun', seen: 'Explore', now: 'Explore alleys' }]);
  values.systems.rows[0].fun.seen = 'Explore alleys'; // the user confirms
  assert.equal(status(systems, values), 'done');

  values.fun.items = ['Race', 'Explore alleys']; // moved
  assert.equal(status(systems, values), 'review');
  values.fun.items = ['']; // removed
  assert.equal(stale(systems, values)[0].now, '');
});

test('links are not required until there are two systems', () => {
  const values = { systems: { rows: [{ name: 'Map' }] } };
  assert.equal(status(links, values), 'done');
  values.systems.rows.push({ name: 'Shop' });
  assert.equal(status(links, values), 'empty');
  const ref = links.fields[0].columns[0][2].ref;
  values.links = { rows: [{ from: pick(values, ref, 0), to: pick(values, ref, 1) }] };
  assert.equal(status(links, values), 'done');
  values.systems.rows[1].name = 'Garage'; // a renamed system
  assert.equal(status(links, values), 'review');
});

test('plain fields keep their rules', () => {
  assert.ok(isFilled({ type: 'yesno' }, false));
  assert.ok(!isFilled({ type: 'list', min: 1 }, [' ']));
  assert.ok(isFilled({ type: 'multi' }, ['pc']));
});

test('the document turns into Markdown, with stale picks marked and user text escaped', () => {
  const { doc, markdown } = globalThis.GddLogic;
  const text = { L: (o) => (typeof o === 'string' ? o : o?.ko ?? ''), tr: (k) => ({ yes: 'Yes', no: 'No', review: 'check', emptyCard: 'Nothing yet' })[k] };
  const steps = [
    { title: 'Concept', cards: [
      { id: 'pitch', title: 'Pitch', fields: [{ id: 'text', type: 'text' }] },
      { id: 'fun', title: 'Fun', fields: [{ id: 'items', type: 'list' }] },
      { id: 'traits', title: 'Traits', fields: [{ id: 'combat', type: 'yesno', label: 'Combat' }] },
    ] },
    { title: 'Systems', cards: [systems, { id: 'empty', title: 'Empty', fields: [{ id: 'x', type: 'text' }] }] },
  ];
  const project = {
    title: 'Mail *cat*',
    data: {
      values: { pitch: { text: '- a cat #1' }, fun: { items: ['Explore', 'Race'] }, traits: { combat: false }, systems: { rows: [{ name: 'Map', fun: { i: 0, seen: 'Old' } }] } },
      memos: { fun: 'line one\nline two' },
    },
  };
  assert.equal(markdown(doc(steps, project, text), text), [
    '# Mail \\*cat\\*', '', '## 1. Concept',
    '', '### Pitch', '', '\\- a cat \\#1',
    '', '### Fun', '', '- Explore', '- Race', '', '> line one', '> line two',
    '', '### Traits', '', '- Combat: No',
    '', '## 2. Systems',
    '', '### ', '', '- **Map** · Fun: Explore _(check)_',
    '', '### Empty', '', '_Nothing yet_', '',
  ].join('\n'));
});

test('a half-filled row needs review, even when another row is complete; empty rows do not count', () => {
  const { incomplete } = globalThis.GddLogic;
  const values = {
    fun: { items: ['Explore'] },
    systems: { rows: [{ name: 'Map', fun: { i: 0, seen: 'Explore' } }, { name: 'Mood' }, { name: '', fun: null }] },
  };
  assert.equal(status(systems, values), 'review');
  assert.deepEqual(incomplete(systems, values), [{ field: 'rows', row: 1, missing: ['fun'] }]);
  values.systems.rows[1].fun = { i: 0, seen: 'Explore' };
  assert.equal(status(systems, values), 'done');
});

test('a trait is suggested until a row carries it, a row has its name, or the user dismisses it', () => {
  const { suggestions } = globalThis.GddLogic;
  const card = {
    id: 'systems',
    suggest: { field: 'rows', col: 'name', card: 'traits', names: { growth: { ko: 'Growth' }, creation: { ko: 'Sharing' }, combat: { ko: 'Combat' } } },
    fields: [],
  };
  const data = { values: { traits: { growth: true, creation: true, combat: false }, systems: { rows: [] } } };
  assert.deepEqual(suggestions(card, data), ['growth', 'creation']);
  data.values.systems.rows.push({ name: 'Leveling', trait: 'growth' }); // added by the button, then renamed
  assert.deepEqual(suggestions(card, data), ['creation']);
  data.dismissed = { systems: ['creation'] }; // the user's own "Workshop" row covers it
  assert.deepEqual(suggestions(card, data), []);
  data.dismissed = {};
  data.values.systems.rows.push({ name: ' Sharing ' });
  assert.deepEqual(suggestions(card, data), []);
});

test('old one-line core fun items move into the action column, once', () => {
  const { migrate } = globalThis.GddLogic;
  const data = { values: { fun: { items: ['Explore', ' ', 'Race'] } } };
  assert.equal(migrate(data), true);
  // Blank items stay as empty rows: picks in other cards point at items by index.
  assert.deepEqual(data.values.fun, { rows: [{ act: 'Explore' }, { act: '' }, { act: 'Race' }] });
  assert.equal(migrate(data), false);
  assert.equal(migrate({ values: {} }), false);
});

test('AI edits are checked per field type, and picks given as text become picks', () => {
  const { applyEdits, aiCards } = globalThis.GddLogic;
  const steps = [{ title: 'S', cards: [
    { id: 'fun', title: 'Fun', fields: [{ id: 'rows', type: 'rows', max: 3, columns: [['act', 'Act'], ['why', 'Why']] }] },
    { id: 'goal', title: 'Goal', fields: [{ id: 'goal', type: 'text' }, { id: 'length', type: 'one', options: [['h1', '1h'], ['h10', '10h']] }] },
    { id: 'systems', title: 'Systems', fields: [{ id: 'rows', type: 'rows', max: 8, columns: [['name', 'Name'], ['fun', 'Fun', { ref: { card: 'fun', field: 'rows', col: 'act' } }]] }] },
  ] }];
  const values = { fun: { rows: [{ act: 'Repair', why: '' }] }, systems: { rows: [{ name: 'Jobs', fun: { i: 0, seen: 'Repair' } }] } };
  const L = (x) => (typeof x === 'string' ? x : x?.ko ?? '');

  // What the AI sees: picks as text, options and pick sources named.
  const seen = aiCards(steps, values, L);
  assert.deepEqual(seen[2].fields[0].value, [{ name: 'Jobs', fun: 'Repair' }]);
  assert.equal(seen[2].fields[0].columns[1].pickFrom, 'fun.rows.act');

  const r = applyEdits(steps, values, [
    { card: 'fun', field: 'rows', value: JSON.stringify([{ act: 'Repair', why: 'Puzzle of finding the fault' }, { act: 'Build', why: 'Dream boards' }]) },
    { card: 'systems', field: 'rows', value: JSON.stringify([{ name: 'Jobs', fun: 'Repair' }, { name: 'Workshop', fun: 'Build' }, { name: 'Ghost', fun: 'Nothing like this' }]) },
    { card: 'goal', field: 'length', value: '"h99"' }, // not an option
    { card: 'nope', field: 'x', value: '"y"' },
    { card: 'systems', field: 'rows', value: 'not json' },
  ]);
  assert.equal(r.rejected, 3);
  assert.deepEqual(r.changed, [{ card: 'fun', field: 'rows' }, { card: 'systems', field: 'rows' }]);
  assert.deepEqual(r.values.systems.rows, [
    { name: 'Jobs', fun: { i: 0, seen: 'Repair' } },
    { name: 'Workshop', fun: { i: 1, seen: 'Build' } },
    { name: 'Ghost', fun: null },
  ]);
  assert.equal(values.fun.rows.length, 1); // the input is left alone
});

test('a text field also takes the AI\'s new value as plain text instead of JSON text', () => {
  const { applyEdits } = globalThis.GddLogic;
  const steps = [{ title: 'S', cards: [{ id: 'loop', title: 'Loop', fields: [{ id: 'act', type: 'text' }, { id: 'gain', type: 'text' }, { id: 'again', type: 'text' }] }] }];
  const values = { loop: { act: 'Repair', gain: 'Bread', again: 'More' } };
  const r = applyEdits(steps, values, [
    { card: 'loop', field: 'act', value: 'Repair, then build once a full set (4 kinds) is in the drawer' },
    { card: 'loop', field: 'gain', value: '87' },
    { card: 'loop', field: 'again', value: JSON.stringify('Machines') },
  ]);
  assert.equal(r.rejected, 0);
  assert.deepEqual(r.values.loop, { act: 'Repair, then build once a full set (4 kinds) is in the drawer', gain: '87', again: 'Machines' });
});

test('AI text longer than a field allows is refused, not cut', () => {
  const { applyEdits } = globalThis.GddLogic;
  const steps = [{ title: 'S', cards: [
    { id: 'goal', title: 'Goal', fields: [{ id: 'goal', type: 'text' }] },
    { id: 'systems', title: 'Systems', fields: [{ id: 'rows', type: 'rows', max: 8, columns: [['name', 'Name'], ['rule', 'Rule']] }] },
  ] }];
  const values = { goal: { goal: 'Escape' }, systems: { rows: [{ name: 'Jobs', rule: 'Fix' }] } };
  const long = 'x'.repeat(900);
  const ok = applyEdits(steps, values, [{ card: 'goal', field: 'goal', value: JSON.stringify(long) }]);
  assert.equal(ok.values.goal.goal, long); // 900 characters fit
  const r = applyEdits(steps, values, [
    { card: 'goal', field: 'goal', value: JSON.stringify('y'.repeat(1001)) },
    { card: 'systems', field: 'rows', value: JSON.stringify([{ name: 'Jobs', rule: 'z'.repeat(1001) }]) },
  ]);
  assert.equal(r.rejected, 2);
  assert.deepEqual(r.values, values);
});

test('a project counts as changed elsewhere only when the file is newer than the copy on screen', () => {
  const { changedElsewhere } = globalThis.GddLogic;
  const list = [{ id: 'a1', updatedAt: '2026-01-02T00:00:00.000Z' }, { id: 'b2', updatedAt: '2026-01-01T00:00:00.000Z' }];
  assert.equal(changedElsewhere(list, 'a1', '2026-01-01T00:00:00.000Z'), true);
  assert.equal(changedElsewhere(list, 'b2', '2026-01-01T00:00:00.000Z'), false);
  assert.equal(changedElsewhere(list, 'gone', '2026-01-01T00:00:00.000Z'), false); // deleted: nothing to load
  assert.equal(changedElsewhere(undefined, 'a1', 'x'), false);
});

test('a card with `when` shows only while that step 1 trait is answered yes', () => {
  const { activeSteps } = globalThis.GddLogic;
  const steps = [{ id: 's3', title: 'S3', cards: [{ id: 'detail', fields: [] }, { id: 'money', when: 'economy', fields: [] }] }];
  const ids = (values) => activeSteps(steps, values)[0].cards.map((c) => c.id);
  assert.deepEqual(ids({ traits: { economy: true } }), ['detail', 'money']);
  assert.deepEqual(ids({ traits: { economy: false } }), ['detail']);
  assert.deepEqual(ids({}), ['detail']); // not answered yet
  assert.equal(steps[0].cards.length, 2); // the rail is left alone
});
