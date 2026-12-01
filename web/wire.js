// Wireframes: a `wire` field (rail.js) draws each screen as boxes on a grid. Drag on an empty spot
// to make a box, drag a box to move it, drag its corner handle to resize it. The selected box gets
// a kind and a label below the grid. The geometry rules (grid size, snapping) are in logic.js.
// Uses app.js's page state and helpers (cur, ui, esc, tr, scheduleSave, render…) at call time.
'use strict';
(function () {
  const C = 20; // SVG units per grid cell
  const G = () => window.GddLogic;
  const wui = { screen: null, sel: -1, kind: 'area' }; // the screen shown, the selected box, the kind for new boxes
  let drag = null;
  let turned = null; // the last turn: { screen, boxes before it, boxes after it as JSON }, so turning straight back restores them

  const fieldOf = () => cardById(ui.card)?.fields.find((f) => f.type === 'wire');
  const screensOf = (f) => G().refChoices(cur.data.values, f.ref);
  const framesOf = (f) => cur.data.values[ui.card]?.[f.id] || [];

  /** The screen being drawn: the one picked before if it still exists, else the first. */
  function screenOf(f) {
    const list = screensOf(f);
    if (!list.some((s) => s.i === wui.screen)) { wui.screen = list[0]?.i ?? null; wui.sel = -1; }
    return list.find((s) => s.i === wui.screen) || null;
  }

  /** The frame of the screen being drawn; with make, created (and saved later) when missing. */
  function frameOf(f, make = false) {
    const s = screenOf(f);
    if (!s) return null;
    const found = G().frameFor(framesOf(f), s.i);
    if (found || !make) return found || null;
    const v = (cur.data.values[ui.card] ||= {});
    const frame = { screen: { i: s.i, seen: s.text }, portrait: G().wirePortrait(cur.data.values), boxes: [] };
    v[f.id] = [...framesOf(f), frame];
    return frame;
  }
  const sizeOf = (f) => G().wireSize(frameOf(f) || { portrait: G().wirePortrait(cur.data.values) });

  // ---------- drawing ----------
  const kindName = (k) => tr(`wire_${k}`);

  function boxSvg(b, k, { edit, sel }) {
    const [x, y, w, h] = [b.x * C, b.y * C, b.w * C, b.h * C];
    const inner = [];
    if (b.kind === 'image') inner.push(`<path class="wb-mark" d="M0 0L${w} ${h}M${w} 0L0 ${h}"/>`);
    if (b.kind === 'list') for (let r = 1; r < b.h; r += 1) inner.push(`<path class="wb-mark" d="M${C * 0.3} ${r * C}H${w - C * 0.3}"/>`);
    if (b.kind === 'text') inner.push(`<path class="wb-mark" d="M${C * 0.3} ${h - C * 0.3}H${w - C * 0.3}"/>`);
    const label = b.label || (edit ? kindName(b.kind) : '');
    const center = b.kind === 'button' || b.kind === 'image';
    const text = label ? `<text class="wb-label${b.label ? '' : ' ph'}" x="${center ? w / 2 : C * 0.3}" y="${center ? h / 2 : Math.min(C * 0.75, h / 2)}" text-anchor="${center ? 'middle' : 'start'}" dominant-baseline="middle">${esc(label)}</text>` : '';
    return `<g class="wb wb-${esc(b.kind)}${sel ? ' sel' : ''}"${edit ? ` data-b="${k}"` : ''} transform="translate(${x} ${y})">
      <svg width="${w}" height="${h}" overflow="hidden"><rect class="wb-box" x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${b.kind === 'button' ? 8 : 2}"/>${inner.join('')}${text}</svg>
      ${edit && sel ? `<rect class="wb-handle" data-h="${k}" x="${w - 9}" y="${h - 9}" width="12" height="12"/>` : ''}</g>`;
  }

  /** A frame as SVG. edit: the editor's version, with box ids, the selection and the grid. */
  function frameSvg(frame, { edit = false } = {}) {
    const size = G().wireSize(frame);
    const [W, H] = [size.w * C, size.h * C];
    const grid = edit ? `<path class="wire-grid" d="${Array.from({ length: size.w - 1 }, (_, i) => `M${(i + 1) * C} 0V${H}`).join('')}${Array.from({ length: size.h - 1 }, (_, i) => `M0 ${(i + 1) * C}H${W}`).join('')}"/>` : '';
    const boxes = (frame.boxes || []).map((b, k) => boxSvg(b, k, { edit, sel: edit && k === wui.sel })).join('');
    return `<svg class="wire-svg${edit ? ' edit' : ''}${frame.portrait ? ' tall' : ''}" viewBox="0 0 ${W} ${H}"${edit ? ' data-wire' : ''} role="img" aria-label="${esc(tr('wireTitle', { name: frame.name ?? '' }))}">
      <rect class="wire-bg" width="${W}" height="${H}"/>${grid}${boxes}<rect class="wire-ghost" data-ghost x="0" y="0" width="0" height="0"/></svg>`;
  }

  /** A frame in the document: its screen name, then the drawing. */
  const figure = (fr) => `<figure class="wire-fig"><figcaption>${esc(fr.name)}${fr.warn ? ` <span class="doc-warn">(${esc(tr('review'))})</span>` : ''}</figcaption>${frameSvg(fr)}</figure>`;

  // ---------- the editor ----------
  function fieldHtml(f) {
    const screens = screensOf(f);
    if (!screens.length) return `<div class="f"><p class="muted">${esc(tr('wireNoScreens'))}</p></div>`;
    const s = screenOf(f);
    const frame = frameOf(f) || { portrait: G().wirePortrait(cur.data.values), boxes: [] };
    const b = frame.boxes[wui.sel];
    const has = (i) => G().frameFor(framesOf(f), i)?.boxes?.length > 0;
    return `<div class="f wire" data-wirefield>
      <div class="wire-tabs" role="tablist" aria-label="${esc(tr('wireScreens'))}">${screens.map((x) => `<button type="button" role="tab" class="wire-tab${x.i === s.i ? ' on' : ''}" aria-selected="${x.i === s.i}" data-act="wireScreen" data-i="${x.i}"><span class="mark ${has(x.i) ? 'done' : 'empty'}" aria-hidden="true">${has(x.i) ? check : ''}</span>${esc(x.text)}</button>`).join('')}</div>
      <div class="wire-tools">
        <span class="muted small">${esc(tr('wireNew'))}</span>
        <div class="chips" role="radiogroup" aria-label="${esc(tr('wireNew'))}">${G().WIRE.kinds.map((k) => `<button type="button" class="chip${wui.kind === k ? ' on' : ''}" role="radio" aria-checked="${wui.kind === k}" data-act="wireKind" data-kind="${k}">${esc(kindName(k))}</button>`).join('')}</div>
        <span class="grow"></span>
        ${G().wireTurnable(cur.data.values, frame) ? `<button type="button" class="btn btn-sm" data-act="wireTurn" title="${esc(tr('wireTurnHelp'))}">${esc(tr(frame.portrait ? 'wireTall' : 'wireWide'))}</button>` : ''}
      </div>
      <div class="wire-stage">${frameSvg({ ...frame, name: s.text }, { edit: true })}</div>
      ${b ? `<div class="wire-sel">
        <label class="wire-l">${esc(tr('wireKind'))}<select class="in" data-wire-kind>${G().WIRE.kinds.map((k) => `<option value="${k}"${b.kind === k ? ' selected' : ''}>${esc(kindName(k))}</option>`).join('')}</select></label>
        <label class="wire-l grow">${esc(tr('wireLabel'))}<input class="in" data-wire-label maxlength="${G().WIRE.maxLabel}" value="${esc(b.label)}" placeholder="${esc(kindName(b.kind))}"></label>
        <button type="button" class="btn btn-sm" data-act="wireFront">${esc(tr('wireFront'))}</button>
        <button type="button" class="btn btn-sm" data-act="wireBack">${esc(tr('wireBack'))}</button>
        <button type="button" class="btn btn-sm btn-danger" data-act="wireDel">${esc(tr('wireDelete'))}</button></div>`
        : `<p class="muted small wire-hint">${esc(tr(frame.boxes.length ? 'wirePick' : 'wireHint'))}</p>`}
    </div>`;
  }

  /** Saves after a change to the frame and redraws what depends on it. */
  function changed({ redraw = true } = {}) {
    scheduleSave();
    if (redraw) renderWork();
    renderSteps();
    renderPreview();
  }

  // Grid cell under the pointer, as a fraction (x, y in cells).
  function cellAt(svg, e, size) {
    const r = svg.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h };
  }

  function setRect(el, b) {
    el.setAttribute('x', b.x * C); el.setAttribute('y', b.y * C);
    el.setAttribute('width', b.w * C); el.setAttribute('height', b.h * C);
  }

  document.addEventListener('pointerdown', (e) => {
    const svg = e.target.closest?.('[data-wire]');
    if (!svg || e.button !== 0 || !cur) return;
    const f = fieldOf();
    if (!f) return;
    e.preventDefault();
    const size = sizeOf(f);
    const at = cellAt(svg, e, size);
    const handle = e.target.closest('[data-h]');
    const box = e.target.closest('[data-b]');
    const boxes = frameOf(f)?.boxes || [];
    if (handle) drag = { mode: 'size', k: Number(handle.dataset.h), from: at, start: { ...boxes[Number(handle.dataset.h)] } };
    else if (box) {
      const k = Number(box.dataset.b);
      if (wui.sel !== k) { wui.sel = k; renderWork(); }
      drag = { mode: 'move', k, from: at, start: { ...boxes[k] } };
    } else drag = { mode: 'new', from: at };
    drag.size = size;
    drag.moved = false;
    $('#work [data-wire]')?.setPointerCapture?.(e.pointerId);
  });

  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const svg = $('#work [data-wire]');
    if (!svg) { drag = null; return; }
    const at = cellAt(svg, e, drag.size);
    const dx = at.x - drag.from.x;
    const dy = at.y - drag.from.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.2) drag.moved = true;
    if (!drag.moved) return;
    const fit = (b) => G().fitBox(b, drag.size);
    if (drag.mode === 'new') {
      const x0 = Math.floor(Math.min(drag.from.x, at.x));
      const y0 = Math.floor(Math.min(drag.from.y, at.y));
      drag.box = fit({ kind: wui.kind, label: '', x: x0, y: y0, w: Math.ceil(Math.max(drag.from.x, at.x)) - x0, h: Math.ceil(Math.max(drag.from.y, at.y)) - y0 });
      setRect(svg.querySelector('[data-ghost]'), drag.box);
    } else {
      const s = drag.start;
      // Resizing stops at the frame's edge rather than pushing the box away from it.
      drag.box = fit(drag.mode === 'move' ? { ...s, x: s.x + dx, y: s.y + dy }
        : { ...s, w: Math.min(s.w + dx, drag.size.w - s.x), h: Math.min(s.h + dy, drag.size.h - s.y) });
      const g = svg.querySelector(`[data-b="${drag.k}"]`);
      if (g) { g.setAttribute('transform', `translate(${drag.box.x * C} ${drag.box.y * C})`); setRect(svg.querySelector('[data-ghost]'), drag.box); }
    }
  });

  document.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    const f = fieldOf();
    if (!f) return;
    if (!d.moved || !d.box) {
      if (d.mode === 'new' && wui.sel >= 0) { wui.sel = -1; renderWork(); } // a click on an empty spot clears the selection
      return;
    }
    const frame = frameOf(f, true);
    if (d.mode === 'new') {
      if (frame.boxes.length >= G().WIRE.maxBoxes) { renderWork(); return toast(tr('wireFull', { n: G().WIRE.maxBoxes })); }
      frame.boxes = [...frame.boxes, d.box];
      wui.sel = frame.boxes.length - 1;
    } else {
      frame.boxes = frame.boxes.map((b, k) => (k === d.k ? { ...d.box, kind: b.kind, label: b.label } : b));
    }
    changed();
    if (d.mode === 'new') $('#work [data-wire-label]')?.focus();
  });

  document.addEventListener('pointercancel', () => { if (drag) { drag = null; renderWork(); } });

  document.addEventListener('click', (e) => {
    const t = e.target.closest?.('[data-act^="wire"]');
    if (!t || !cur) return;
    const f = fieldOf();
    if (!f) return;
    e.stopPropagation();
    switch (t.dataset.act) {
      case 'wireScreen': wui.screen = Number(t.dataset.i); wui.sel = -1; return renderWork();
      case 'wireKind': wui.kind = t.dataset.kind; return renderWork();
      case 'wireTurn': {
        const frame = frameOf(f, true);
        const from = G().wireSize(frame);
        const before = frame.boxes;
        // Turned straight back, with nothing edited since: the boxes as they were.
        const back = turned?.screen === wui.screen && turned.after === JSON.stringify(before);
        frame.portrait = !frame.portrait;
        frame.boxes = back ? turned.boxes : G().turnBoxes(before, from, G().wireSize(frame));
        turned = back ? null : { screen: wui.screen, boxes: before, after: JSON.stringify(frame.boxes) };
        return changed();
      }
      case 'wireFront':
      case 'wireBack': {
        const frame = frameOf(f);
        if (!frame?.boxes[wui.sel]) return;
        ({ boxes: frame.boxes, k: wui.sel } = G().stackBox(frame.boxes, wui.sel, t.dataset.act === 'wireFront'));
        return changed();
      }
      case 'wireDel': return removeSelected(f);
      default:
    }
  }, true);

  function removeSelected(f) {
    const frame = frameOf(f);
    if (!frame || wui.sel < 0) return;
    frame.boxes = frame.boxes.filter((_, k) => k !== wui.sel);
    wui.sel = -1;
    changed();
  }

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!cur || !el.matches?.('[data-wire-label], [data-wire-kind]')) return;
    const f = fieldOf();
    const frame = f && frameOf(f);
    const b = frame?.boxes[wui.sel];
    if (!b) return;
    if (el.matches('[data-wire-kind]')) {
      b.kind = G().WIRE.kinds.includes(el.value) ? el.value : b.kind;
      return changed();
    }
    b.label = el.value.slice(0, G().WIRE.maxLabel);
    // Redraw only the box, so the label field keeps its focus.
    const g = $(`#work [data-wire] [data-b="${wui.sel}"]`);
    if (g) g.outerHTML = boxSvg(b, wui.sel, { edit: true, sel: true });
    changed({ redraw: false });
  });

  document.addEventListener('keydown', (e) => {
    if (!cur || wui.sel < 0 || !['Delete', 'Backspace'].includes(e.key) || e.target.closest?.('input, textarea, select')) return;
    const f = fieldOf();
    if (f && frameOf(f)?.boxes[wui.sel]) { e.preventDefault(); removeSelected(f); }
  });

  window.GddWire = { fieldHtml, figure, frameSvg };
})();
