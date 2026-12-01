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
  const column = ([id, label, opt = {}]) => ({ id, label, ref: opt.ref });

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
        // Nothing to relate yet: e.g. links between systems with fewer than two systems.
        const src = cols.find((c) => c.ref);
        if (f.optionalBelow && src && refChoices(values, src.ref).length < f.optionalBelow) return true;
        return (v || []).some((r) => cols.every((c) => cellFilled(c, r?.[c.id])));
      }
      default: return false;
    }
  }

  /** Picked cells of a card whose item changed: [{ field, row, col, seen, now }]. */
  function stale(card, values) {
    const out = [];
    for (const f of card.fields) {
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

  /** Rows started but not finished: [{ field, row, missing: [column ids] }]. Empty rows are left out. */
  function incomplete(card, values) {
    const out = [];
    for (const f of card.fields) {
      if (f.type !== 'rows') continue;
      const cols = f.columns.map(column);
      (values?.[card.id]?.[f.id] || []).forEach((r, row) => {
        const missing = cols.filter((c) => !cellFilled(c, r?.[c.id])).map((c) => c.id);
        if (missing.length && missing.length < cols.length) out.push({ field: f.id, row, missing });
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
        return (v || []).map((r) => cols.map((c) => cellSegs(c, r?.[c.id])))
          .filter((cells) => cells.some((x) => x.length))
          .map((cells) => line(true,
            ...(cells[0].length ? cells[0].map((x) => (x.warn ? x : { ...x, b: true })) : [{ t: '—', b: true }]),
            ...cols.slice(1).flatMap((c, k) => (cells[k + 1].length ? [{ t: ` · ${L(c.label)}: ` }, ...cells[k + 1]] : []))));
      }
      default: return [];
    }
  }

  /** The whole document: { title, steps: [{ title, cards: [{ id, title, lines, memo }] }] }. */
  function doc(steps, project, text) {
    const values = project.data.values || {};
    return {
      title: project.title,
      steps: steps.filter((s) => s.cards.length).map((s) => ({
        title: text.L(s.title),
        cards: s.cards.map((c) => ({
          id: c.id,
          title: text.L(c.title),
          lines: c.fields.flatMap((f) => answerLines(f, values[c.id]?.[f.id], values, text)),
          memo: String(project.data.memos?.[c.id] ?? '').trim(),
        })),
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

  root.GddLogic = { filled, column, refChoices, refNow, isFilled, stale, incomplete, status, suggestions, migrate, doc, markdown };
})(globalThis);
