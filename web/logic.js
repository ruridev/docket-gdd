// Whether a card is done, empty or needs review. Shared by the page (window.GddLogic) and the
// tests (globalThis.GddLogic). `values` is project.data.values: { card: { field: value } }.
//
// A column with `ref` picks an item from another field: the cell keeps { i, seen }, the index
// and the item's text when it was picked. When the text at that index is no longer `seen`
// (edited, removed or moved), the card needs review until the user confirms or picks again.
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

  /** 'review' when a pick went stale, else 'done' when every required field is answered, else 'empty'. */
  function status(card, values) {
    if (stale(card, values).length) return 'review';
    const v = values?.[card.id] || {};
    return card.fields.every((f) => !f.required || isFilled(f, v[f.id], values)) ? 'done' : 'empty';
  }

  root.GddLogic = { filled, column, refChoices, refNow, isFilled, stale, status };
})(globalThis);
