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
  assert.equal(status(links, { systems: { rows: [] } }), 'empty'); // no systems yet: nothing is done here either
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

test('a fix sees each card\'s memo and can rewrite it, within the memo limit', () => {
  const { applyEdits, aiCards, MAX_MEMO } = globalThis.GddLogic;
  const steps = [{ title: 'S', cards: [
    { id: 'items', title: 'Items', fields: [{ id: 'rows', type: 'rows', max: 8, columns: [['name', 'Name'], ['get', 'Get']] }] },
    { id: 'goal', title: 'Goal', fields: [{ id: 'goal', type: 'text' }] },
  ] }];
  const values = { items: { rows: [{ name: 'Ring', get: 'Comes with keycaps' }] } };
  const memos = { items: 'Ring: not decided yet\nNails are screws' };
  const L = (x) => (typeof x === 'string' ? x : '');
  assert.deepEqual(aiCards(steps, values, L, memos).map((c) => c.memo), ['Ring: not decided yet\nNails are screws', '']);

  const r = applyEdits(steps, values, [
    { card: 'items', field: 'memo', value: 'Nails are screws' }, // plain text
    { card: 'goal', field: 'memo', value: JSON.stringify('Escape is the only ending') }, // JSON text
    { card: 'nope', field: 'memo', value: 'x' },
  ], memos);
  assert.equal(r.rejected, 1);
  assert.deepEqual(r.changed, [{ card: 'items', field: 'memo' }, { card: 'goal', field: 'memo' }]);
  assert.deepEqual(r.memos, { items: 'Nails are screws', goal: 'Escape is the only ending' });
  assert.deepEqual(r.values, values); // a memo edit leaves the answers alone
  assert.equal(memos.items, 'Ring: not decided yet\nNails are screws'); // the input is left alone

  const long = applyEdits(steps, values, [{ card: 'items', field: 'memo', value: 'y'.repeat(MAX_MEMO + 1) }], memos);
  assert.equal(long.rejected, 1);
  assert.deepEqual(long.memos, memos);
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

// ---------- wireframes ----------
const SCREENS = { card: 'screens', field: 'rows', col: 'name' };
const wireCards = [
  { id: 'screens', fields: [{ id: 'rows', type: 'rows', required: true, columns: [['name', 'Name'], ['does', 'Does']] }] },
  { id: 'wires', fields: [{ id: 'frames', type: 'wire', required: true, ref: SCREENS }] },
];
const twoScreens = { rows: [{ name: 'Title', does: 'Start' }, { name: 'Shop', does: 'Buy' }] };
const box = (kind, label, x = 0, y = 0, w = 4, h = 2) => ({ kind, label, x, y, w, h });

test('a box snaps to the grid, stays inside the frame, and keeps a known kind and a short label', () => {
  const { fitBox, wireSize, wirePortrait, WIRE } = globalThis.GddLogic;
  const wide = wireSize({ portrait: false });
  const tall = wireSize({ portrait: true });
  assert.deepEqual(wide, { w: WIRE.long, h: WIRE.short });
  assert.deepEqual(tall, { w: WIRE.short, h: WIRE.long });
  assert.deepEqual(fitBox({ kind: 'button', label: ' Start ', x: 3.4, y: 1.6, w: 4.5, h: 0.2 }, wide), { kind: 'button', label: 'Start', x: 3, y: 2, w: 5, h: 1 });
  assert.deepEqual(fitBox(box('text', 'A', 30, 17, 6, 4), wide), box('text', 'A', wide.w - 6, wide.h - 4, 6, 4)); // pushed back inside
  assert.deepEqual(fitBox(box('area', '', -5, -1, 99, 99), wide), box('area', '', 0, 0, wide.w, wide.h));
  assert.equal(fitBox(box('rocket', 'x'), wide).kind, 'area');
  assert.equal(fitBox(box('text', 'y'.repeat(WIRE.maxLabel + 5)), wide).label.length, WIRE.maxLabel);
  assert.equal(wirePortrait({ audience: { platforms: ['mobile'] } }), true);
  assert.equal(wirePortrait({ audience: { platforms: ['mobile', 'pc'] } }), false);
  assert.equal(wirePortrait({}), false);
});

test('a box moves to the front or the back of the others, so a later background can sit behind them', () => {
  const { stackBox } = globalThis.GddLogic;
  const boxes = [box('button', 'A'), box('text', 'B'), box('image', 'Background')];
  assert.deepEqual(stackBox(boxes, 2, false).boxes.map((b) => b.label), ['Background', 'A', 'B']);
  assert.equal(stackBox(boxes, 2, false).k, 0);
  assert.deepEqual(stackBox(boxes, 0, true).boxes.map((b) => b.label), ['B', 'Background', 'A']);
  assert.equal(stackBox(boxes, 0, true).k, 2);
  assert.deepEqual(boxes.map((b) => b.label), ['A', 'B', 'Background']); // the input is left as it was
  assert.deepEqual(stackBox(boxes, 7, true), { boxes, k: 7 }); // no such box: nothing moves
});

test('wireframes are done when every listed screen has one with a box, and need review when a screen changes', () => {
  const { status, stale, isFilled } = globalThis.GddLogic;
  const [, wires] = wireCards;
  const f = wires.fields[0];
  assert.equal(status(wires, { screens: { rows: [] } }), 'empty'); // no screens yet
  const one = { screens: twoScreens, wires: { frames: [{ screen: { i: 0, seen: 'Title' }, boxes: [box('button', 'Start')] }] } };
  assert.equal(status(wires, one), 'empty'); // Shop has no wireframe
  const both = { ...one, wires: { frames: [...one.wires.frames, { screen: { i: 1, seen: 'Shop' }, boxes: [] }] } };
  assert.equal(isFilled(f, both.wires.frames, both), false); // a wireframe with no box does not count
  both.wires.frames[1].boxes.push(box('list', 'Items'));
  assert.equal(status(wires, both), 'done');

  const renamed = { ...both, screens: { rows: [{ name: 'Title screen', does: 'Start' }, twoScreens.rows[1]] } };
  assert.equal(status(wires, renamed), 'review');
  assert.deepEqual(stale(wires, renamed), [{ field: 'frames', row: 0, col: 'screen', seen: 'Title', now: 'Title screen' }]);
  const gone = { ...both, screens: { rows: [twoScreens.rows[0]] } };
  assert.deepEqual(stale(wires, gone), [{ field: 'frames', row: 1, col: 'screen', seen: 'Shop', now: '' }]);
});

test('wireframes go into the document as text per screen with each box\'s place and size, in screen order, and as frames to draw', () => {
  const { doc, markdown, aiCards } = globalThis.GddLogic;
  const steps = [{ title: 'Screens', cards: wireCards.map((c) => ({ ...c, title: c.id })) }];
  const values = {
    screens: twoScreens,
    wires: { frames: [
      { screen: { i: 1, seen: 'Shop' }, portrait: true, boxes: [box('list', 'Items', 0, 4), box('text', 'Shop', 0, 0)] },
      { screen: { i: 0, seen: 'Title' }, boxes: [box('button', 'Start', 2, 8), box('image', '', 0, 0, 32, 6)] },
    ] },
  };
  const T = {
    wire_area: 'Area', wire_button: 'Button', wire_image: 'Picture', wire_list: 'List', wire_text: 'Text',
    wireGrid: '{w} × {h} cells, 0,0 at top left, later boxes on top', wireBoxAt: '{where} · at {x},{y} · {w}×{h} cells',
    wireLeft: 'left', wireRight: 'right', wireTop: 'top', wireBottom: 'bottom', wireCentre: 'centre', wireWhere: '{y} {x}', wireWhole: 'whole screen',
  };
  const tr = (k, p = {}) => (T[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => (x in p ? p[x] : m));
  const text = { L: (x) => x, tr };
  const d = doc(steps, { title: 'Mail cat', data: { values, memos: {} } }, text);
  const card = d.steps[0].cards[1];
  assert.deepEqual(card.lines.map((l) => [l.li, l.segs.map((s) => s.t).join('')]), [
    [false, 'Title (32 × 18 cells, 0,0 at top left, later boxes on top)'],
    [true, 'Button Start · left · at 2,8 · 4×2 cells'], // drawn first, so the picture covers it where they meet
    [true, 'Picture · top · at 0,0 · 32×6 cells'],
    [false, 'Shop (18 × 32 cells, 0,0 at top left, later boxes on top)'],
    [true, 'List Items · top left · at 0,4 · 4×2 cells'],
    [true, 'Text Shop · top left · at 0,0 · 4×2 cells'],
  ]);
  const whole = doc(steps, { title: 'T', data: { values: { screens: twoScreens, wires: { frames: [{ screen: { i: 0, seen: 'Title' }, boxes: [box('area', 'Room', 0, 0, 32, 18), box('text', 'Logo', 14, 8)] }] } }, memos: {} } }, text);
  assert.deepEqual(whole.steps[0].cards[1].lines.slice(1).map((l) => l.segs.map((s) => s.t).join('')), ['Area Room · whole screen · at 0,0 · 32×18 cells', 'Text Logo · centre · at 14,8 · 4×2 cells']);
  assert.deepEqual(card.wires.map((w) => [w.name, w.portrait, w.boxes.length]), [['Title', false, 2], ['Shop', true, 2]]);
  assert.equal(d.steps[0].cards[0].wires, undefined);
  assert.match(markdown(d, text), /\*\*Title\*\* \(32 × 18 cells[^\n]*\n\n- Button Start · left · at 2,8 · 4×2 cells/);

  const seen = aiCards(steps, values, (x) => x)[1].fields[0];
  assert.equal(seen.pickFrom, 'screens.rows.name');
  assert.deepEqual(seen.value[1], { screen: 'Title', portrait: false, boxes: [box('button', 'Start', 2, 8), box('image', '', 0, 0, 32, 6)] });
});

test('an optional column may stay empty: the row still counts and is not half filled', () => {
  const { status, incomplete, isFilled } = globalThis.GddLogic;
  const card = { id: 'screens', fields: [{ id: 'rows', type: 'rows', required: true,
    columns: [['name', 'Name'], ['does', 'Does'], ['system', 'System', { ref: { card: 'systems', field: 'rows', col: 'name' }, optional: true }]] }] };
  const values = { systems: { rows: [{ name: 'Shop' }] }, screens: { rows: [{ name: 'Title', does: 'Start the game' }, {}] } };
  assert.equal(isFilled(card.fields[0], values.screens.rows, values), true);
  assert.deepEqual(incomplete(card, values), []);
  assert.equal(status(card, values), 'done');
  values.screens.rows.push({ system: { i: 0, seen: 'Shop' } }); // only the optional cell: still half filled
  assert.deepEqual(incomplete(card, values), [{ field: 'rows', row: 2, missing: ['name', 'does'] }]);
});

// ---------- picks follow their item when rows move ----------
const flowCard = { id: 'flow', fields: [{ id: 'rows', type: 'rows', columns: [['from', 'From', { ref: SCREENS }], ['action', 'Action']] }] };
const pickSteps = [{ title: 'S', cards: [...wireCards, flowCard] }];
const at = (i, seen) => ({ i, seen });
const frame = (i, seen, label) => ({ screen: at(i, seen), portrait: false, boxes: [box('area', label)] });

test('a fix that adds a screen in the middle keeps every wireframe and flow row on its screen', () => {
  const { applyEdits } = globalThis.GddLogic;
  const values = {
    screens: { rows: [{ name: 'Title', does: 'a' }, { name: 'Room', does: 'b' }, { name: 'Shop', does: 'c' }, { name: 'Gone', does: 'd' }] },
    wires: { frames: [frame(0, 'Title', 't'), frame(2, 'Shop', 's'), frame(3, 'Gone', 'g'), frame(1, 'Old room', 'r')] },
    flow: { rows: [{ from: at(2, 'Shop'), action: 'Buy' }] },
  };
  const rows = [{ name: 'Title', does: 'a' }, { name: 'Room', does: 'b' }, { name: 'Picker', does: 'new' }, { name: 'Shop', does: 'c' }];
  const r = applyEdits(pickSteps, values, [{ card: 'screens', field: 'rows', value: JSON.stringify(rows) }]);
  assert.deepEqual(r.changed, [{ card: 'screens', field: 'rows' }]);
  assert.deepEqual(r.moved, [{ card: 'wires', field: 'frames' }, { card: 'flow', field: 'rows' }]);
  assert.deepEqual(r.values.wires.frames.map((f) => f.screen), [
    at(0, 'Title'), // did not move
    at(3, 'Shop'), // followed its screen
    at(3, 'Gone'), // its screen is gone: stays, and needs review
    at(1, 'Old room'), // already needed review before: left alone
  ]);
  assert.deepEqual(r.values.flow.rows[0].from, at(3, 'Shop'));
  assert.deepEqual(values.wires.frames[1].screen, at(2, 'Shop')); // the input is left alone
});

test('deleting a row on the page keeps later picks on their items', () => {
  const { followPicks } = globalThis.GddLogic;
  const before = {
    screens: { rows: [{ name: 'Title' }, { name: 'Room' }, { name: 'Shop' }] },
    wires: { frames: [frame(1, 'Room', 'r'), frame(2, 'Shop', 's')] },
    flow: { rows: [{ from: at(0, 'Title'), action: 'Start' }] },
  };
  const after = JSON.parse(JSON.stringify(before));
  after.screens.rows.splice(0, 1);
  const moved = followPicks(pickSteps, before, after, { card: 'screens', field: 'rows' });
  assert.deepEqual(moved, [{ card: 'wires', field: 'frames' }]);
  assert.deepEqual(after.wires.frames.map((f) => f.screen), [at(0, 'Room'), at(1, 'Shop')]);
  assert.deepEqual(after.flow.rows[0].from, at(0, 'Title')); // its screen was deleted: needs review
});

test('an AI value with a broken character the field did not have is refused, not applied', () => {
  const { applyEdits } = globalThis.GddLogic;
  const steps = [{ title: 'S', cards: [
    { id: 'goal', title: 'Goal', fields: [{ id: 'goal', type: 'text' }, { id: 'fail', type: 'text' }] },
    { id: 'systems', title: 'Systems', fields: [{ id: 'rows', type: 'rows', max: 8, columns: [['name', 'Name'], ['rule', 'Rule']] }] },
  ] }];
  const B = '�';
  const values = { goal: { goal: 'Escape', fail: `Already ${B} here` }, systems: { rows: [{ name: 'Jobs', rule: 'Fix' }] } };
  const r = applyEdits(steps, values, [
    { card: 'goal', field: 'goal', value: JSON.stringify(`Esc${B}${B}pe the room`) },
    { card: 'systems', field: 'rows', value: JSON.stringify([{ name: 'Jobs', rule: `Fix it${B}` }]) },
    { card: 'goal', field: 'memo', value: `Note ${B}` },
    { card: 'goal', field: 'fail', value: JSON.stringify(`Already ${B} here, still`) }, // it was there before: not the AI's doing
  ], {});
  assert.equal(r.rejected, 3);
  assert.deepEqual(r.changed, [{ card: 'goal', field: 'fail' }]);
  assert.equal(r.values.goal.goal, 'Escape');
  assert.deepEqual(r.values.systems, values.systems);
  assert.deepEqual(r.memos, {});
});

test('a frame can be turned only in a game for phones, or when it is already turned', () => {
  const { wireTurnable } = globalThis.GddLogic;
  assert.equal(wireTurnable({ audience: { platforms: ['pc'] } }, { portrait: false }), false);
  assert.equal(wireTurnable({ audience: { platforms: ['pc', 'mobile'] } }, { portrait: false }), true);
  assert.equal(wireTurnable({}, { portrait: false }), false);
  assert.equal(wireTurnable({ audience: { platforms: ['pc'] } }, { portrait: true }), true); // so it can be turned back
});

test('turning a frame scales its boxes to the new shape instead of piling them at the edge', () => {
  const { turnBoxes, wireSize } = globalThis.GddLogic;
  const wide = wireSize({ portrait: false });
  const tall = wireSize({ portrait: true });
  const boxes = [box('area', 'Panel', 1, 1, 30, 16), box('button', 'Close', 28, 1, 2, 2), box('list', 'Tools', 15, 3, 15, 4)];
  const turned = turnBoxes(boxes, wide, tall);
  for (const b of turned) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= tall.w && b.y + b.h <= tall.h, JSON.stringify(b));
  assert.deepEqual(turned[0], box('area', 'Panel', 1, 2, 17, 28)); // still most of the frame
  assert.ok(turned[1].x > turned[2].x); // the close button stays right of the tools
  assert.deepEqual(turned.map((b) => b.label), ['Panel', 'Close', 'Tools']);
});

test('AI rows or list items past a field\'s limit are refused, not cut', () => {
  const { applyEdits } = globalThis.GddLogic;
  const steps = [{ title: 'S', cards: [
    { id: 'screens', title: 'Screens', fields: [{ id: 'rows', type: 'rows', max: 2, columns: [['name', 'Name']] }] },
    { id: 'refs', title: 'Refs', fields: [{ id: 'list', type: 'list', max: 2 }] },
  ] }];
  const values = { screens: { rows: [{ name: 'Title' }, { name: 'Room' }] }, refs: { list: ['A'] } };
  const r = applyEdits(steps, values, [
    { card: 'screens', field: 'rows', value: JSON.stringify([{ name: 'Title' }, { name: 'Room' }, { name: 'Printer' }]) },
    { card: 'refs', field: 'list', value: JSON.stringify(['A', 'B', 'C']) },
  ]);
  assert.equal(r.rejected, 2);
  assert.deepEqual(r.values, values);
  const ok = applyEdits(steps, values, [{ card: 'screens', field: 'rows', value: JSON.stringify([{ name: 'Title' }, { name: 'Shop' }]) }]);
  assert.deepEqual(ok.values.screens.rows, [{ name: 'Title' }, { name: 'Shop' }]);
});

test('in the document, a labelled table starts with its label, so two tables in one card stay apart', () => {
  const { answerLines } = globalThis.GddLogic;
  const text = { L: (x) => (typeof x === 'string' ? x : x?.ko ?? ''), tr: (k) => k };
  const people = { id: 'characters', type: 'rows', label: 'People', columns: [['name', 'Name'], ['role', 'Role']] };
  const lines = answerLines(people, [{ name: 'Cat', role: 'Hero' }], {}, text);
  assert.deepEqual(lines[0], { li: false, segs: [{ t: 'People', b: true }] });
  assert.equal(lines.length, 2);
  assert.deepEqual(answerLines(people, [], {}, text), []); // nothing written: no label either
  const plain = answerLines({ ...people, label: undefined }, [{ name: 'Cat', role: 'Hero' }], {}, text);
  assert.equal(plain.length, 1); // cards with one unlabelled table look as before
});

test('the auto review applies what it can, and stops when nothing important is left, only hand work is left, nothing applies, or the rounds run out', () => {
  const { autoNext, AUTO_ROUNDS } = globalThis.GddLogic;
  assert.equal(AUTO_ROUNDS, 5);
  // After a review.
  assert.equal(autoNext({ phase: 'reviewed', open: 0, fixable: 0 }), 'clean');
  assert.equal(autoNext({ phase: 'reviewed', open: 2, fixable: 0 }), 'hand'); // wireframes only
  assert.equal(autoNext({ phase: 'reviewed', open: 3, fixable: 2 }), 'apply');
  // After applying.
  assert.equal(autoNext({ phase: 'applied', applied: 0, round: 1 }), 'stuck');
  assert.equal(autoNext({ phase: 'applied', applied: 2, round: 1 }), 'review');
  assert.equal(autoNext({ phase: 'applied', applied: 2, round: AUTO_ROUNDS }), 'rounds');
});

test('a design read from a document fills cards from nothing, and drops cards its traits switch off', () => {
  const { importEdits, aiCards } = globalThis.GddLogic;
  const steps = [{ title: 'S', cards: [
    { id: 'traits', title: 'Traits', fields: [{ id: 'combat', type: 'yesno' }, { id: 'story', type: 'yesno' }] },
    { id: 'pitch', title: 'Pitch', fields: [{ id: 'text', type: 'text' }] },
    { id: 'combat', title: 'Combat', when: 'combat', fields: [{ id: 'rule', type: 'text' }] },
    { id: 'story', title: 'Story', when: 'story', fields: [{ id: 'rule', type: 'text' }] },
  ] }];
  const L = (x) => x;
  assert.equal(aiCards(steps, {}, L)[2].shownWhen, 'traits.combat is true'); // the AI knows which cards a trait switches on
  assert.equal(aiCards(steps, {}, L)[1].shownWhen, undefined);

  const r = importEdits(steps, [
    { card: 'traits', field: 'story', value: 'true' },
    { card: 'pitch', field: 'text', value: '"A cat delivers mail"' },
    { card: 'pitch', field: 'memo', value: 'Ending: not decided yet' },
    { card: 'story', field: 'rule', value: '"Letters tell it"' },
    { card: 'combat', field: 'rule', value: '"Bite the dog"' }, // combat was never said to be in the game
    { card: 'combat', field: 'memo', value: 'Maybe later' },
    { card: 'pitch', field: 'nope', value: '"x"' },
  ]);
  assert.deepEqual(r.values, { traits: { story: true }, pitch: { text: 'A cat delivers mail' }, story: { rule: 'Letters tell it' } });
  assert.deepEqual(r.memos, { pitch: 'Ending: not decided yet' });
  assert.deepEqual(r.filled, ['traits', 'pitch', 'story']);
  assert.deepEqual(r.dropped, ['combat']);
  assert.equal(r.rejected, 1);
});
