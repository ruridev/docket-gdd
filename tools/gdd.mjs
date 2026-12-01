#!/usr/bin/env node
// Lets an agent (or a script) fill docket-gdd from an existing design document.
//
//   node tools/gdd.mjs cards           The rail as JSON: every card, its fields, options and picks.
//   node tools/gdd.mjs check <file>    Checks a design file against the rail; writes nothing.
//   node tools/gdd.mjs import <file>   Checks it, then saves it as a new project in data/projects/.
//
// A design file is { title, values: { card: { field: value } }, memos: { card: text } }. Values are
// plain JSON in the shape `cards` describes; a pick is written as the text of the item it picks.
// Anything that would not fit or would be lost (unknown card or field, text over the limit, too
// many rows, a pick that matches no item) stops the import and is listed, so nothing is dropped.
// Both print each card's status and its answered fields; import also prints the new project.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../server/paths.js';
import { Projects, checkTitle, checkData, MAX_STRING, MAX_BYTES } from '../server/projects.js';

globalThis.window ??= globalThis;
await import('../web/rail.js');
await import('../web/logic.js');
const { RAIL, GddLogic: G } = globalThis;

const LINE = 1000; // what the page lets one line hold (logic.js)
const L = (o) => (o && typeof o === 'object' ? o.ko ?? '' : o ?? '');
const CARDS = RAIL.steps.flatMap((s) => s.cards);
const cardOf = (id) => CARDS.find((c) => c.id === id);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function cards() {
  const seen = G.aiCards(RAIL.steps, {}, L);
  return seen.map((c, n) => {
    const card = CARDS[n];
    return {
      ...c,
      ...(card.when && { when: card.when }),
      help: L(card.help),
      example: L(card.example),
      fields: c.fields.map(({ value, ...f }, k) => {
        const src = card.fields[k];
        return { ...f, required: Boolean(src.required), ...(src.min && { min: src.min }), ...(src.hint && { hint: L(src.hint) }) };
      }),
    };
  });
}

/** Why a value does not fit its field, for the error list. */
function why(f, v) {
  const long = (x) => typeof x === 'string' && x.trim().length > LINE;
  const ids = (f.options || []).map(([id]) => id);
  switch (f.type) {
    case 'text': return typeof v !== 'string' && typeof v !== 'number' ? 'not text' : `longer than ${LINE} characters`;
    case 'list': return !Array.isArray(v) ? 'not a list' : v.length > (f.max || 20) ? `${v.length} items, at most ${f.max || 20}` : `an item is not text or is longer than ${LINE} characters`;
    case 'one': return `not one of: ${ids.join(', ')}`;
    case 'multi': return `not a list of: ${ids.join(', ')}`;
    case 'yesno': return 'not true or false';
    case 'rows': {
      if (!Array.isArray(v) || !v.every(isObject)) return 'not a list of rows';
      if (v.length > (f.max || 20)) return `${v.length} rows, at most ${f.max || 20}`;
      const cols = f.columns.map(([id]) => id);
      for (const [i, r] of v.entries()) {
        const extra = Object.keys(r).filter((k) => !cols.includes(k));
        if (extra.length) return `row ${i} has unknown columns ${extra.join(', ')} (columns: ${cols.join(', ')})`;
        const bad = cols.find((c) => r[c] != null && (typeof r[c] !== 'string' || long(r[c])));
        if (bad) return `row ${i} column ${bad} is not text or is longer than ${LINE} characters`;
      }
      return 'does not fit';
    }
    default: return 'does not fit';
  }
}

/** Checks a design file. Returns { errors, data }; data is ready to save when errors is empty. */
function check(input) {
  const errors = [];
  const err = (where, error) => errors.push({ where, error });
  if (!isObject(input)) return { errors: [{ where: 'file', error: 'not a JSON object' }] };
  const title = checkTitle(input.title);
  if (!title) err('title', 'missing, or longer than 100 characters');
  const values = input.values ?? {};
  if (!isObject(values)) err('values', 'not an object');

  const edits = [];
  for (const [cardId, fields] of Object.entries(isObject(values) ? values : {})) {
    const card = cardOf(cardId);
    if (!card) { err(cardId, `unknown card (cards: ${CARDS.map((c) => c.id).join(', ')})`); continue; }
    if (!isObject(fields)) { err(cardId, 'not an object of fields'); continue; }
    for (const [fieldId, v] of Object.entries(fields)) {
      const f = card.fields.find((x) => x.id === fieldId);
      if (!f) { err(`${cardId}.${fieldId}`, `unknown field (fields: ${card.fields.map((x) => x.id).join(', ')})`); continue; }
      const edit = { card: cardId, field: fieldId, value: JSON.stringify(v) };
      const max = f.max || 20;
      const fits = G.applyEdits(RAIL.steps, {}, [edit]).changed.length > 0
        && !(Array.isArray(v) && v.length > max)
        && !(f.type === 'rows' && v.some((r) => Object.keys(r).some((k) => !f.columns.some(([id]) => id === k))));
      if (fits) edits.push(edit); else err(`${cardId}.${fieldId}`, why(f, v));
    }
  }
  const out = G.applyEdits(RAIL.steps, {}, edits).values;

  // A pick whose text matches no item would come out empty: name it rather than lose it.
  for (const { card: cardId, field: fieldId } of edits) {
    const f = cardOf(cardId).fields.find((x) => x.id === fieldId);
    if (f.type !== 'rows') continue;
    for (const col of f.columns.map(G.column).filter((c) => c.ref)) {
      values[cardId][fieldId].forEach((r, i) => {
        const text = String(r?.[col.id] ?? '').trim();
        if (text && !out[cardId][fieldId][i][col.id]) {
          const choices = G.refChoices(out, col.ref).map((c) => c.text);
          err(`${cardId}.${fieldId}.${i}.${col.id}`, `"${text}" matches no item of ${col.ref.card}.${col.ref.field} (items: ${choices.join(' | ') || 'none'})`);
        }
      });
    }
  }

  const memos = input.memos ?? {};
  if (!isObject(memos)) err('memos', 'not an object');
  for (const [cardId, text] of Object.entries(isObject(memos) ? memos : {})) {
    if (!cardOf(cardId)) err(`memos.${cardId}`, 'unknown card');
    else if (typeof text !== 'string' || text.length > MAX_STRING) err(`memos.${cardId}`, `not text or longer than ${MAX_STRING} characters`);
  }

  const data = { values: out, memos: isObject(memos) ? memos : {} };
  if (!errors.length && (!checkData(data) || JSON.stringify(data).length > MAX_BYTES)) err('file', 'too large or not plain JSON');
  return { errors, data, title };
}

/**
 * Each card's status in the result, the fields that have an answer (a card with some of them is
 * still "empty" on the rail), the half-filled rows that make it "review" (with the empty picks
 * apart from the empty text), and whether a trait not answered yes hides it.
 */
function report(values) {
  const shown = new Set(G.activeSteps(RAIL.steps, values).flatMap((s) => s.cards.map((c) => c.id)));
  return CARDS.map((c) => {
    const unfinished = G.incomplete(c, values).map(({ field, row, missing }) => {
      const picks = c.fields.find((f) => f.id === field).columns.map(G.column).filter((col) => col.ref).map((col) => col.id);
      return { field, row, missing, missingPicks: missing.filter((id) => picks.includes(id)) };
    });
    return {
      id: c.id, title: L(c.title), status: G.status(c, values),
      answered: c.fields.filter((f) => G.isFilled(f, values[c.id]?.[f.id], values)).map((f) => f.id),
      ...(unfinished.length && { unfinished }),
      ...(!shown.has(c.id) && { hidden: true }),
    };
  });
}

const print = (o) => process.stdout.write(JSON.stringify(o, null, 2) + '\n');
const [cmd, file] = process.argv.slice(2);

if (cmd === 'cards') {
  print({ limits: { line: LINE, memo: MAX_STRING }, cards: cards() });
} else if (cmd === 'check' || cmd === 'import') {
  let input;
  try {
    input = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    print({ ok: false, errors: [{ where: 'file', error: e.code === 'ENOENT' || !file ? 'no such file' : 'not valid JSON' }] });
    process.exit(1);
  }
  const { errors, data, title } = check(input);
  if (errors.length) {
    print({ ok: false, errors });
    process.exit(1);
  }
  const result = { ok: true, errors: [], cards: report(data.values) };
  if (cmd === 'import') {
    const projects = new Projects(path.join(DATA_DIR, 'projects'));
    const p = projects.update(projects.create(title).id, { data });
    result.project = { id: p.id, title: p.title };
  }
  print(result);
} else {
  process.stderr.write('Usage: node tools/gdd.mjs cards | check <file> | import <file>\n');
  process.exit(2);
}
