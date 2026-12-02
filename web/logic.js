// Whether a card is done, empty or needs review. Shared by the page (window.GddLogic) and the
// tests (globalThis.GddLogic). `values` is project.data.values: { card: { field: value } }.
//
// A column with `ref` picks an item from another field: the cell keeps { i, seen }, the index
// and the item's text when it was picked. When the text at that index is no longer `seen`
// (edited, removed or moved), the card needs review until the user confirms or picks again.
// A row with some columns filled and others not also needs review.
'use strict';
(function (root) {
  const filled = (s) => String(s ?? '').trim() !== '';
  const column = ([id, label, opt = {}]) => ({ id, label, ref: opt.ref, long: opt.long, optional: opt.optional });

  /** The items a ref offers now: [{ i, text }], blanks left out. */
  function refChoices(values, ref) {
    const items = values?.[ref.card]?.[ref.field] || [];
    return items
      .map((x, i) => ({ i, text: String((ref.col ? x?.[ref.col] : x) ?? '').trim() }))
      .filter((c) => c.text);
  }

  /** The text a picked cell points at now, or '' when it is gone. */
  function refNow(values, ref, cell) {
    return refChoices(values, ref).find((c) => c.i === cell?.i)?.text || '';
  }

  const picked = (cell) => Number.isInteger(cell?.i);
  const cellFilled = (col, cell) => (col.ref ? picked(cell) : filled(cell));

  // ---------- wireframes ----------
  // A `wire` field holds one wireframe per item of its ref (the screens): [{ screen: { i, seen },
  // portrait, boxes: [{ kind, label, x, y, w, h }] }], boxes in whole grid cells.
  const WIRE = { long: 32, short: 18, maxBoxes: 60, maxLabel: 100, kinds: ['area', 'text', 'button', 'image', 'list'] };
  const wireSize = (frame) => (frame?.portrait ? { w: WIRE.short, h: WIRE.long } : { w: WIRE.long, h: WIRE.short });
  /** A new wireframe starts upright when the game is for phones only (step 1 platforms). */
  const wirePortrait = (values) => {
    const p = values?.audience?.platforms || [];
    return p.length > 0 && p.every((x) => x === 'mobile');
  };
  const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
  /** A box snapped to whole cells and kept inside a frame of `size`, with a known kind and a short label. */
  function fitBox(b, size) {
    const w = clamp(Math.round(Number(b.w) || 1), 1, size.w);
    const h = clamp(Math.round(Number(b.h) || 1), 1, size.h);
    return {
      kind: WIRE.kinds.includes(b.kind) ? b.kind : WIRE.kinds[0],
      label: String(b.label ?? '').trim().slice(0, WIRE.maxLabel),
      x: clamp(Math.round(Number(b.x) || 0), 0, size.w - w),
      y: clamp(Math.round(Number(b.y) || 0), 0, size.h - h),
      w,
      h,
    };
  }
  /** Turning a frame is offered only in a game for phones, or to turn back a frame that stands upright. */
  const wireTurnable = (values, frame) => (values?.audience?.platforms || []).includes('mobile') || Boolean(frame?.portrait);
  /** Boxes from a frame of size `from` stretched to one of size `to`, each keeping its share of the frame. */
  const turnBoxes = (boxes, from, to) => (boxes || []).map((b) => fitBox({
    ...b, x: (b.x * to.w) / from.w, y: (b.y * to.h) / from.h, w: (b.w * to.w) / from.w, h: (b.h * to.h) / from.h,
  }, to));
  /** Boxes are drawn in order, later on top: box k moved to the top (front) or the bottom, and its new index. */
  function stackBox(boxes, k, front) {
    if (!boxes[k]) return { boxes, k };
    const rest = boxes.filter((_, j) => j !== k);
    return front ? { boxes: [...rest, boxes[k]], k: rest.length } : { boxes: [boxes[k], ...rest], k: 0 };
  }
  const frameFor = (frames, i) => (frames || []).find((fr) => fr?.screen?.i === i);
  /** Where a box sits in its frame, in words: by the third its centre falls in ("top left", "centre"), or the whole screen. */
  function wherePlaced(b, size, tr) {
    if (b.w >= size.w && b.h >= size.h) return tr('wireWhole');
    const third = (c, n) => (c < n / 3 ? 0 : c < (2 * n) / 3 ? 1 : 2);
    const x = ['wireLeft', '', 'wireRight'][third(b.x + b.w / 2, size.w)];
    const y = ['wireTop', '', 'wireBottom'][third(b.y + b.h / 2, size.h)];
    if (!x && !y) return tr('wireCentre');
    if (!x || !y) return tr(x || y);
    return tr('wireWhere', { x: tr(x), y: tr(y) });
  }
  /**
   * A wire field's frames as named now, in the order of the screens: [{ name, warn, portrait, boxes }].
   * warn: the screen was renamed or removed since (removed ones come last, under their old name).
   */
  function wireFrames(f, v, values) {
    const order = refChoices(values, f.ref).map((c) => c.i);
    const rank = (fr) => (order.includes(fr.screen.i) ? order.indexOf(fr.screen.i) : order.length);
    return (v || []).filter((fr) => picked(fr?.screen)).sort((a, b) => rank(a) - rank(b)).map((fr) => {
      const now = refNow(values, f.ref, fr.screen);
      return { name: now || fr.screen.seen, warn: now !== fr.screen.seen, portrait: Boolean(fr.portrait), boxes: fr.boxes || [] };
    });
  }

  /** Whether a field has an answer, by type (see rail.js). */
  function isFilled(f, v, values) {
    switch (f.type) {
      case 'text': return filled(v);
      case 'list': return (v || []).filter(filled).length >= (f.min || 1);
      case 'multi': return (v || []).length > 0;
      case 'one': return filled(v);
      case 'yesno': return v === true || v === false;
      case 'rows': {
        const cols = f.columns.map(column);
        // Nothing to relate yet: e.g. links between systems with only one system. With none at all,
        // the card it picks from is still empty, so this one is not done either.
        const src = cols.find((c) => c.ref);
        const items = src ? refChoices(values, src.ref).length : 0;
        if (f.optionalBelow && items > 0 && items < f.optionalBelow) return true;
        return (v || []).some((r) => cols.every((c) => c.optional || cellFilled(c, r?.[c.id])));
      }
      case 'wire': {
        const screens = refChoices(values, f.ref);
        return screens.length > 0 && screens.every((s) => frameFor(v, s.i)?.boxes?.length > 0);
      }
      default: return false;
    }
  }

  /** Picked cells of a card whose item changed: [{ field, row, col, seen, now }]. */
  function stale(card, values) {
    const out = [];
    for (const f of card.fields) {
      if (f.type === 'wire') {
        (values?.[card.id]?.[f.id] || []).forEach((fr, row) => {
          if (!picked(fr?.screen)) return;
          const now = refNow(values, f.ref, fr.screen);
          if (now !== fr.screen.seen) out.push({ field: f.id, row, col: 'screen', seen: fr.screen.seen, now });
        });
      }
      if (f.type !== 'rows') continue;
      const rows = values?.[card.id]?.[f.id] || [];
      for (const c of f.columns.map(column).filter((x) => x.ref)) {
        rows.forEach((r, row) => {
          const cell = r?.[c.id];
          if (!picked(cell)) return;
          const now = refNow(values, c.ref, cell);
          if (now !== cell.seen) out.push({ field: f.id, row, col: c.id, seen: cell.seen, now });
        });
      }
    }
    return out;
  }

  /**
   * Rows started but not finished: [{ field, row, missing: [column ids] }]. Empty rows are left out,
   * and an optional column is never missing.
   */
  function incomplete(card, values) {
    const out = [];
    for (const f of card.fields) {
      if (f.type !== 'rows') continue;
      const cols = f.columns.map(column);
      (values?.[card.id]?.[f.id] || []).forEach((r, row) => {
        const missing = cols.filter((c) => !c.optional && !cellFilled(c, r?.[c.id])).map((c) => c.id);
        if (missing.length && cols.some((c) => cellFilled(c, r?.[c.id]))) out.push({ field: f.id, row, missing });
      });
    }
    return out;
  }

  /**
   * 'review' when a pick went stale, or when the card would be done but a row is half filled;
   * else 'done' when every required field is answered, else 'empty'. (A first row still being
   * typed stays 'empty' rather than flagged.)
   */
  function status(card, values) {
    if (stale(card, values).length) return 'review';
    const v = values?.[card.id] || {};
    const done = card.fields.every((f) => !f.required || isFilled(f, v[f.id], values));
    if (!done) return 'empty';
    return incomplete(card, values).length ? 'review' : 'done';
  }

  /**
   * Trait ids to offer as rows (card.suggest, see rail.js): traits answered "yes", minus those a row
   * already covers (added by the button, which tags the row with the trait, or named the same) and
   * those the user dismissed (data.dismissed[card.id]).
   */
  function suggestions(card, data) {
    const sg = card.suggest;
    if (!sg) return [];
    const traits = data.values?.[sg.card] || {};
    const rows = data.values?.[card.id]?.[sg.field] || [];
    const names = new Set(rows.map((r) => String(r?.[sg.col] ?? '').trim()));
    const tagged = new Set(rows.map((r) => r?.trait));
    const dismissed = new Set(data.dismissed?.[card.id] || []);
    return Object.keys(sg.names).filter((id) => traits[id] === true && !tagged.has(id) && !dismissed.has(id)
      && !Object.values(sg.names[id]).some((n) => names.has(n)));
  }

  /**
   * Brings older saved data up to the current rail. Returns true when it changed something.
   * - Core fun was one line per item (fun.items); it is now rows of action + why (fun.rows).
   *   Each line becomes the action, blanks included, so picks by index still point right.
   */
  function migrate(data) {
    const fun = data.values?.fun;
    if (!Array.isArray(fun?.items) || fun.rows) return false;
    data.values.fun = { rows: fun.items.map((x) => ({ act: String(x ?? '').trim() })) };
    return true;
  }

  // ---------- AI fixes ----------
  // The AI sees each field with its type and current value, picks written as the item's text, and
  // answers with whole new field values as JSON text. applyEdits() checks them against the rail.

  /** A field's value as the AI sees it: rows with picks as the picked item's text. */
  function aiValue(f, v, values) {
    if (f.type === 'wire') {
      return (v || []).filter((fr) => picked(fr?.screen)).map((fr) => ({
        screen: refNow(values, f.ref, fr.screen) || fr.screen.seen, portrait: Boolean(fr.portrait),
        boxes: (fr.boxes || []).map(({ kind, label, x, y, w, h }) => ({ kind, label, x, y, w, h })),
      }));
    }
    if (f.type !== 'rows') return v ?? null;
    const cols = f.columns.map(column);
    return (v || []).map((r) => Object.fromEntries(cols.map((c) => [c.id,
      c.ref ? (picked(r?.[c.id]) ? refNow(values, c.ref, r[c.id]) || r[c.id].seen : '') : String(r?.[c.id] ?? '')])));
  }

  /** Every card with its fields (type, label, options, columns, where picks come from), values and memo. */
  function aiCards(steps, values, L, memos = {}) {
    return steps.flatMap((s) => s.cards.map((c) => ({
      id: c.id, step: L(s.title), title: L(c.title), question: L(c.question), memo: String(memos?.[c.id] ?? ''),
      ...(c.when && { shownWhen: `traits.${c.when} is true` }),
      fields: c.fields.map((f) => ({
        id: f.id, type: f.type,
        ...(f.label && { label: L(f.label) }),
        ...(f.max && { max: f.max }),
        ...(f.options && { options: f.options.map(([id, l]) => ({ id, label: L(l) })) }),
        ...(f.columns && { columns: f.columns.map(column).map((col) => ({ id: col.id, label: L(col.label),
          ...(col.ref && { pickFrom: [col.ref.card, col.ref.field, col.ref.col].filter(Boolean).join('.') }),
          ...(col.optional && { optional: true }) })) }),
        ...(f.ref && { pickFrom: [f.ref.card, f.ref.field, f.ref.col].filter(Boolean).join('.') }),
        value: aiValue(f, values?.[c.id]?.[f.id], values),
      })),
    })));
  }

  // One line of text as the page allows it (MAX_LINE characters). Longer AI text is refused, not cut,
  // so a fix never drops the end of an answer.
  const MAX_LINE = 1000;
  const MAX_MEMO = 4000; // as the memo box allows
  const line = (v) => (typeof v === 'string' && v.trim().length <= MAX_LINE ? v.trim() : undefined);
  const lines = (list) => (list.every((x) => x !== undefined) ? list : undefined);

  /** An AI value checked against its field, or undefined when it does not fit. Picks stay text here. */
  function coerce(f, v) {
    const ids = (f.options || []).map(([id]) => id);
    // More items than the field holds are refused, not cut, so a fix never drops the last ones.
    if (['list', 'rows'].includes(f.type) && Array.isArray(v) && v.length > (f.max || 20)) return undefined;
    switch (f.type) {
      case 'text': return line(v);
      case 'list': return Array.isArray(v) ? lines(v.slice(0, f.max || 20).map(line)) : undefined;
      case 'one': return ids.includes(v) ? v : undefined;
      case 'multi': return Array.isArray(v) && v.every((x) => ids.includes(x)) ? ids.filter((id) => v.includes(id)) : undefined;
      case 'yesno': return typeof v === 'boolean' ? v : undefined;
      case 'rows':
        if (!Array.isArray(v) || !v.every((r) => r && typeof r === 'object' && !Array.isArray(r))) return undefined;
        return lines(v.slice(0, f.max || 20).map((r) => {
          const cells = f.columns.map(column).map((c) => [c.id, r[c.id] === undefined || r[c.id] === null ? '' : line(r[c.id])]);
          return cells.every(([, x]) => x !== undefined) ? Object.fromEntries(cells) : undefined;
        }));
      default: return undefined;
    }
  }

  /**
   * Picks remember their item by position, so when the items of src ({ card, field }) are added,
   * removed or reordered between before and after, the picks of them in other fields move (in
   * after) to where their item is now, matched by text. Only picks that were up to date in before
   * move; one whose item is gone stays and needs review. skip: fields not to touch. Returns the
   * fields it changed: [{ card, field }].
   */
  function followPicks(steps, before, after, src, skip = []) {
    const moved = [];
    const of = (ref) => ref?.card === src.card && ref?.field === src.field;
    const follow = (ref, p) => {
      if (!picked(p) || refNow(before, ref, p) !== p.seen || refNow(after, ref, p) === p.seen) return p;
      const to = refChoices(after, ref).find((c) => c.text === p.seen);
      return to ? { i: to.i, seen: p.seen } : p;
    };
    for (const c of steps.flatMap((s) => s.cards)) {
      for (const f of c.fields) {
        if (skip.some((x) => x.card === c.id && x.field === f.id)) continue;
        const v = after[c.id]?.[f.id];
        if (!Array.isArray(v)) continue;
        let n = 0;
        const step = (ref, p) => { const q = follow(ref, p); if (q !== p) n += 1; return q; };
        if (f.type === 'wire' && of(f.ref)) v.forEach((fr) => { if (fr) fr.screen = step(f.ref, fr.screen); });
        if (f.type === 'rows') {
          for (const col of f.columns.map(column).filter((x) => of(x.ref))) v.forEach((r) => { if (r) r[col.id] = step(col.ref, r[col.id]); });
        }
        if (n) moved.push({ card: c.id, field: f.id });
      }
    }
    return moved;
  }

  /**
   * Applies the AI's edits [{ card, field, value: JSON text }] to copies of values and memos. Field
   * "memo" is the card's memo. Returns { values, memos, changed: [{ card, field }], moved, rejected }.
   * In changed rows, a pick given as text becomes { i, seen } against the edited values; text that
   * matches no item leaves the cell empty. moved: other fields whose picks followed their item
   * (followPicks), since the edits moved it.
   */
  function applyEdits(steps, values, edits, memos = {}) {
    const out = JSON.parse(JSON.stringify(values || {}));
    const outMemos = { ...memos };
    const cards = Object.fromEntries(steps.flatMap((s) => s.cards).map((c) => [c.id, c]));
    const changed = [];
    const mark = (card, field) => { if (!changed.some((c) => c.card === card && c.field === field)) changed.push({ card, field }); };
    let rejected = 0;
    // The AI's answer sometimes holds a broken character (U+FFFD) where a letter was: such a value is
    // refused rather than written into the design, unless the field already had one.
    const broken = (now, was) => JSON.stringify(now).includes('�') && !JSON.stringify(was ?? '').includes('�');
    for (const e of edits || []) {
      if (e?.field === 'memo' && cards[e.card]) {
        let m;
        try { m = JSON.parse(e.value); } catch { /* plain text */ }
        if (typeof m !== 'string') m = e.value;
        if (typeof m !== 'string' || m.length > MAX_MEMO || broken(m, memos[e.card])) { rejected += 1; continue; }
        outMemos[e.card] = m.trim();
        mark(e.card, 'memo');
        continue;
      }
      const f = cards[e?.card]?.fields.find((x) => x.id === e.field);
      let v;
      try { v = JSON.parse(e.value); } catch { /* not json */ }
      // The AI sometimes writes a text field's value as plain text instead of JSON text.
      if (f?.type === 'text' && typeof v !== 'string') v = e.value;
      const val = f ? coerce(f, v) : undefined;
      if (val === undefined || broken(val, values?.[e.card]?.[f.id])) { rejected += 1; continue; }
      (out[e.card] ||= {})[f.id] = val;
      mark(e.card, f.id);
    }
    for (const { card, field } of changed) {
      const f = cards[card].fields.find((x) => x.id === field);
      if (f?.type !== 'rows') continue;
      for (const c of f.columns.map(column).filter((x) => x.ref)) {
        for (const r of out[card][field]) {
          const ch = refChoices(out, c.ref).find((x) => x.text === r[c.id]);
          r[c.id] = ch ? { i: ch.i, seen: ch.text } : null;
        }
      }
    }
    const moved = [];
    for (const src of changed.filter(({ card, field }) => cards[card].fields.find((x) => x.id === field)?.type === 'rows')) {
      for (const m of followPicks(steps, values || {}, out, src, changed)) {
        if (!moved.some((x) => x.card === m.card && x.field === m.field)) moved.push(m);
      }
    }
    return { values: out, memos: outMemos, changed, moved, rejected };
  }

  // ---------- auto review ----------
  // [Auto review] repeats: review, then apply every finding the AI can fix, until nothing important
  // is left. AUTO_ROUNDS bounds it, since each round runs the AI several times.
  const AUTO_ROUNDS = 5;
  /**
   * The next move. After a review ({ phase: 'reviewed', open, fixable }): 'clean' (nothing left),
   * 'hand' (only findings the designer fixes by hand, such as wireframes) or 'apply'. After applying
   * ({ phase: 'applied', applied, round }): 'stuck' (nothing applied), 'rounds' (out of rounds) or 'review'.
   */
  function autoNext(s) {
    if (s.phase === 'reviewed') return !s.open ? 'clean' : !s.fixable ? 'hand' : 'apply';
    return !s.applied ? 'stuck' : s.round >= AUTO_ROUNDS ? 'rounds' : 'review';
  }

  // ---------- the document ----------
  // A card's answers as lines. A line is { li, segs }: li lines are list items, others paragraphs.
  // A seg is { t, b } (b = bold) or { t, warn } (a pick that needs review).
  function answerLines(f, v, values, { L, tr }) {
    const line = (li, ...segs) => ({ li, segs });
    const labelled = (t) => line(false, { t: L(f.label), b: true }, { t: `: ${t}` });
    switch (f.type) {
      case 'text': return filled(v) ? [f.label ? labelled(v.trim()) : line(false, { t: v.trim() })] : [];
      case 'list': return (v || []).filter(filled).map((x) => line(true, { t: x.trim() }));
      case 'multi': return (v || []).length ? [labelled(f.options.filter(([id]) => v.includes(id)).map(([, l]) => L(l)).join(', '))] : [];
      case 'one': { const o = f.options.find(([id]) => id === v); return o ? [labelled(L(o[1]))] : []; }
      case 'yesno': return v === true || v === false ? [line(true, { t: `${L(f.label)}: ${tr(v ? 'yes' : 'no')}` })] : [];
      case 'rows': {
        const cols = f.columns.map(column);
        const cellSegs = (col, cell) => {
          if (!col.ref) return filled(cell) ? [{ t: cell.trim() }] : [];
          if (!picked(cell)) return [];
          const now = refNow(values, col.ref, cell);
          return now === cell.seen ? [{ t: now }] : [{ t: now || cell.seen }, { t: ` (${tr('review')})`, warn: true }];
        };
        const rows = (v || []).map((r) => cols.map((c) => cellSegs(c, r?.[c.id])))
          .filter((cells) => cells.some((x) => x.length))
          .map((cells) => line(true,
            ...(cells[0].length ? cells[0].map((x) => (x.warn ? x : { ...x, b: true })) : [{ t: '—', b: true }]),
            ...cols.slice(1).flatMap((c, k) => (cells[k + 1].length ? [{ t: ` · ${L(c.label)}: ` }, ...cells[k + 1]] : []))));
        // A card with two tables labels each, so their rows don't run together.
        return f.label && rows.length ? [line(false, { t: L(f.label), b: true }), ...rows] : rows;
      }
      case 'wire':
        // Each screen, then its boxes in drawing order (later ones on top) with a rough place, the
        // top-left cell and the size, so the layout can be rebuilt from the text alone.
        return wireFrames(f, v, values).filter((fr) => fr.boxes.length).flatMap((fr) => {
          const size = wireSize(fr);
          return [
            line(false, { t: fr.name, b: true }, ...(fr.warn ? [{ t: ` (${tr('review')})`, warn: true }] : []),
              { t: ` (${tr('wireGrid', { w: size.w, h: size.h })})` }),
            ...fr.boxes.map((b) => line(true, { t: [tr(`wire_${b.kind}`), String(b.label ?? '').trim()].filter(Boolean).join(' ') },
              { t: ` · ${tr('wireBoxAt', { where: wherePlaced(b, size, tr), x: b.x, y: b.y, w: b.w, h: b.h })}` })),
          ];
        });
      default: return [];
    }
  }

  /**
   * The whole document: { title, steps: [{ title, cards: [{ id, title, lines, memo, wires? }] }] }.
   * wires: a card's wireframes with boxes, for the page to draw.
   */
  function doc(steps, project, text) {
    const values = project.data.values || {};
    return {
      title: project.title,
      steps: steps.filter((s) => s.cards.length).map((s) => ({
        title: text.L(s.title),
        cards: s.cards.map((c) => {
          const wires = c.fields.filter((f) => f.type === 'wire')
            .flatMap((f) => wireFrames(f, values[c.id]?.[f.id], values)).filter((fr) => fr.boxes.length);
          return {
            id: c.id,
            title: text.L(c.title),
            lines: c.fields.flatMap((f) => answerLines(f, values[c.id]?.[f.id], values, text)),
            memo: String(project.data.memos?.[c.id] ?? '').trim(),
            ...(wires.length && { wires }),
          };
        }),
      })),
    };
  }

  // Backslash the characters Markdown would read as formatting, and a leading list marker.
  const mdEsc = (t) => t.replace(/([\\`*_{}[\]<>#|~])/g, '\\$1').replace(/^(\s*)([-+]|\d+\.)(\s)/, (m, a, b, c) => `${a}\\${b}${c}`);

  function markdown(d, { tr }) {
    const seg = (x) => (x.warn ? ` _${mdEsc(x.t.trim())}_` : x.b ? `**${mdEsc(x.t)}**` : mdEsc(x.t));
    const out = [`# ${mdEsc(d.title)}`];
    d.steps.forEach((s, i) => {
      out.push('', `## ${i + 1}. ${mdEsc(s.title)}`);
      for (const c of s.cards) {
        out.push('', `### ${mdEsc(c.title)}`, '');
        if (!c.lines.length) out.push(`_${mdEsc(tr('emptyCard'))}_`);
        c.lines.forEach((l, k) => {
          const prev = c.lines[k - 1];
          if (prev && (!l.li || !prev.li)) out.push(''); // paragraphs apart, list items together
          out.push((l.li ? '- ' : '') + l.segs.map(seg).join(''));
        });
        if (c.memo) out.push('', ...c.memo.split('\n').map((x) => `> ${mdEsc(x)}`.trimEnd()));
      }
    });
    return out.join('\n') + '\n';
  }

  /**
   * A new design read from a document: the AI's edits applied to empty values (applyEdits), then the
   * cards the edited traits switch off are dropped, since they would hold answers nobody sees. Returns
   * { values, memos, filled, dropped, rejected }, filled and dropped as card ids.
   */
  function importEdits(steps, edits) {
    const r = applyEdits(steps, {}, edits, {});
    const traits = r.values.traits || {};
    const hidden = new Set(steps.flatMap((s) => s.cards).filter((c) => c.when && traits[c.when] !== true).map((c) => c.id));
    for (const id of hidden) { delete r.values[id]; delete r.memos[id]; }
    const ids = (list) => [...new Set(list.map((c) => c.card))];
    return {
      values: r.values, memos: r.memos, rejected: r.rejected,
      filled: ids(r.changed.filter((c) => !hidden.has(c.card))), dropped: ids(r.changed.filter((c) => hidden.has(c.card))),
    };
  }

  /** The rail as this design sees it: cards with `when` only while that step 1 trait is answered yes. */
  function activeSteps(steps, values) {
    const traits = values?.traits || {};
    return steps.map((s) => ({ ...s, cards: s.cards.filter((c) => !c.when || traits[c.when] === true) }));
  }

  /** True when the project list says the file is newer than the copy on screen (seenAt: its updatedAt). */
  function changedElsewhere(list, id, seenAt) {
    const p = (list || []).find((x) => x.id === id);
    return Boolean(p && p.updatedAt !== seenAt);
  }

  root.GddLogic = {
    activeSteps, changedElsewhere, filled, column, refChoices, refNow, isFilled, stale, incomplete, status, suggestions, migrate,
    aiCards, applyEdits, importEdits, followPicks, MAX_MEMO, AUTO_ROUNDS, autoNext, answerLines, doc, markdown, WIRE, wireSize, wirePortrait, wireTurnable, turnBoxes, fitBox, stackBox, frameFor, wireFrames,
  };
})(globalThis);
