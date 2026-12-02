// docket-gdd UI. Plain JS, no build step. Every value put into HTML goes through esc().
'use strict';

// ---------- language ----------
const LANGS = { ja: '日本語', ko: '한국어', en: 'English' };
const LANG_KEY = 'docket-gdd-lang';
let lang = (() => {
  try { const saved = localStorage.getItem(LANG_KEY); if (LANGS[saved]) return saved; } catch { /* ignore */ }
  const nav = (navigator.language || 'en').slice(0, 2);
  return LANGS[nav] ? nav : 'en';
})();
const tr = (key, p = {}) => (I18N[lang][key] ?? I18N.en[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (sel, root = document) => root.querySelector(sel);

// ---------- state ----------
let modal = null; // { type: 'settings' | 'rename' | 'delete', ... }
let projects = null; // [{ id, title, updatedAt }]
let cur = null; // the open project: { id, title, data: { values: { card: { field: value } }, memos: { card: text } } }
const ui = { card: '', reviewing: false, fixing: -1, batch: null, auto: null, outdated: false }; // batch: { done, total } while applying all
const OPEN_KEY = 'docket-gdd-open';

// The API token from sign-in, kept in this origin's storage (cookies alone are shared with every localhost port)
const apiToken = () => { try { return localStorage.getItem('docket-token') || '1'; } catch { return '1'; } };
// Signed out, or the cookie is valid but this browser has no token: drop the cookie so the page shows the sign-in form
const signedOut = (header) => fetch('/api/auth/logout', { method: 'POST', headers: { [header]: '1' } }).catch(() => {}).then(() => { location.reload(); return new Promise(() => {}); });

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: { 'X-Docket-Gdd': apiToken(), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  // Signed out (or the session ran out): reloading shows the sign-in page.
  if (res.status === 401) return signedOut('X-Docket-Gdd');
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, ok: res.ok, data };
}

function toast(text) {
  const box = $('#toastBox');
  box.innerHTML = `<div class="toast" role="status">${esc(text)}</div>`;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { box.innerHTML = ''; }, 3500);
}

const closeIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
function closeModal() { modal = null; $('#modal').innerHTML = ''; }

// ---------- rail ----------
const L = (o) => (o ? o[lang] ?? o.ko ?? '' : '');
// The steps for the open design: cards switched off by a step 1 trait are left out (logic.js
// activeSteps). Their answers stay saved and come back when the trait is turned on again.
let STEPS = window.RAIL.steps;
let CARDS = [];
function syncRail() {
  STEPS = window.GddLogic.activeSteps(window.RAIL.steps, cur?.data.values);
  CARDS = STEPS.flatMap((s) => s.cards.map((c) => ({ ...c, step: s })));
  if (cur && !cardById(ui.card)) ui.card = 'traits';
}
const cardById = (id) => CARDS.find((c) => c.id === id);
syncRail();
const values = (cardId) => cur.data.values?.[cardId] || {};
const { column, refChoices, stale, incomplete } = window.GddLogic;
const cardStatus = (c) => window.GddLogic.status(c, cur.data.values);
const cardDone = (c) => cardStatus(c) === 'done';

// ---------- saving ----------
// Each change saves the whole project half a second later; a change made while saving saves again after it.
const save = { timer: 0, busy: false, again: false, state: '' };
function setSaveState(state) {
  save.state = state;
  const el = $('#saveState');
  if (el) el.textContent = state ? tr(state) : '';
}
function scheduleSave() {
  clearTimeout(save.timer);
  setSaveState('saving');
  save.timer = setTimeout(saveNow, 500);
}
async function saveNow() {
  clearTimeout(save.timer);
  if (save.busy) { save.again = true; return; }
  save.busy = true;
  const r = await api(`/api/projects/${cur.id}`, { method: 'PUT', body: { data: cur.data, base: cur.updatedAt } }).catch(() => ({ ok: false, data: {} }));
  save.busy = false;
  if (r.ok) cur.updatedAt = r.data.project.updatedAt;
  // The file changed since this page loaded it (another tab, or an edit outside the app): keep it,
  // and ask for a reload instead of overwriting it.
  if (r.data?.error === 'stale') { save.again = false; setSaveState('saveStale'); return showOutdated(); }
  if (save.again) { save.again = false; return saveNow(); }
  setSaveState(r.ok ? 'saved' : 'saveFailed');
}
// Leaving with a change not yet sent: send it anyway.
window.addEventListener('pagehide', () => {
  if (!cur || save.state !== 'saving') return;
  fetch(`/api/projects/${cur.id}`, { method: 'PUT', keepalive: true, headers: { 'X-Docket-Gdd': apiToken(), 'Content-Type': 'application/json' }, body: JSON.stringify({ data: cur.data, base: cur.updatedAt }) });
});

// ---------- changes made elsewhere ----------
// Another tab, or an edit to the file outside the app, makes the copy on screen old. The page checks
// when it comes back into view, every 10 seconds while in view, and when a save is refused, and then
// offers to load the new copy. It never loads by itself, so typing is not interrupted.
async function checkOutdated() {
  if (!cur || ui.outdated || save.busy || document.hidden) return;
  const seenAt = cur.updatedAt;
  const r = await api('/api/projects').catch(() => ({ ok: false }));
  // A save that finished meanwhile changed updatedAt; check again next time.
  if (!r.ok || !cur || cur.updatedAt !== seenAt || save.busy) return;
  if (window.GddLogic.changedElsewhere(r.data.projects, cur.id, seenAt)) showOutdated();
}

// Adds the bar above the card without redrawing it, so a field being typed in keeps its focus.
function showOutdated() {
  ui.outdated = true;
  $('#outdated')?.remove();
  $('#work').insertAdjacentHTML('afterbegin', outdatedHtml());
}
setInterval(checkOutdated, 10_000);
document.addEventListener('visibilitychange', checkOutdated);
window.addEventListener('focus', checkOutdated);

function outdatedHtml() {
  if (!ui.outdated) return '';
  const unsaved = ['saving', 'saveFailed', 'saveStale'].includes(save.state);
  return `<div class="notice warn outdated" id="outdated" role="alert"><strong>${esc(tr('outdated'))}</strong>${unsaved ? `<span>${esc(tr('outdatedUnsaved'))}</span>` : ''}
    <div><button class="btn btn-primary" type="button" data-act="reload">${esc(tr('reloadNew'))}</button></div></div>`;
}

// Loads the new copy and stays on the same card. Changes not yet saved are dropped.
async function reloadProject() {
  clearTimeout(save.timer);
  save.again = false;
  const card = ui.card;
  ui.outdated = false;
  await openProject(cur.id);
  if (cur && cardById(card)) { ui.card = card; render(); }
}

// ---------- projects ----------
async function loadProjects() {
  const r = await api('/api/projects');
  projects = r.data.projects || [];
}

async function openProject(id) {
  const r = await api(`/api/projects/${id}`);
  if (!r.ok) { cur = null; try { localStorage.removeItem(OPEN_KEY); } catch { /* ignore */ } return render(); }
  cur = r.data.project;
  ui.outdated = false;
  cur.data.values ||= {};
  cur.data.memos ||= {};
  const migrated = window.GddLogic.migrate(cur.data);
  try { localStorage.setItem(OPEN_KEY, id); } catch { /* ignore */ }
  syncRail();
  ui.card = CARDS.find((c) => !cardDone(c))?.id || CARDS[0].id;
  setSaveState('');
  render();
  if (migrated) saveNow();
}

async function closeProject() {
  if (save.state === 'saving') await saveNow();
  cur = null;
  try { localStorage.removeItem(OPEN_KEY); } catch { /* ignore */ }
  await loadProjects();
  render();
}

// ---------- panes ----------
function render() {
  syncRail();
  $('#settingsBtn').setAttribute('aria-label', tr('settings'));
  $('#settingsBtn').title = tr('settings');
  $('#hdrMid').innerHTML = cur
    ? `<button class="btn" type="button" data-act="home">${esc(tr('back'))}</button><span class="cur-name">${esc(cur.title)}</span>`
    : '';
  renderSteps();
  renderWork();
  renderPreview();
}

const check = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';

function renderSteps() {
  syncRail();
  if (!cur) {
    $('#steps').innerHTML = `<h2 class="pane-title">${esc(tr('steps'))}</h2><p class="steps-empty">${esc(tr('openOne'))}</p>`;
    return;
  }
  $('#steps').innerHTML = `<h2 class="pane-title">${esc(tr('steps'))}</h2>` + STEPS.map((s, i) => {
    const done = s.cards.filter(cardDone).length;
    return `<section class="step${s.soon ? ' soon' : ''}">
      <h3 class="step-head"><span>${i + 1}. ${esc(L(s.title))}</span><span class="step-n">${s.soon ? esc(tr('soon')) : esc(tr('progress', { n: done, total: s.cards.length }))}</span></h3>
      ${s.cards.map((c) => {
        const st = cardStatus(c);
        return `<button type="button" class="card-btn${ui.card === c.id ? ' on' : ''}" data-card="${esc(c.id)}"${ui.card === c.id ? ' aria-current="step"' : ''}>
          <span class="mark ${st}" title="${esc(tr(st))}">${st === 'done' ? check : st === 'review' ? '!' : ''}</span><span class="nm">${esc(L(c.title))}</span>${aiCount(c.id) ? `<span class="ai-n" title="${esc(tr('aiCount', { n: aiCount(c.id) }))}">AI ${aiCount(c.id)}</span>` : ''}</button>`;
      }).join('')}
    </section>`;
  }).join('');
}

function renderWork() {
  if (!cur) return renderProjects();
  const c = cardById(ui.card);
  const v = values(c.id);
  const i = CARDS.findIndex((x) => x.id === c.id);
  const next = CARDS[i + 1];
  $('#work').innerHTML = `${outdatedHtml()}<div class="card-form" data-cardform="${esc(c.id)}">
    <div class="card-top"><span class="muted small">${esc(L(c.step.title))} · ${esc(L(c.title))}</span><span class="muted small" id="saveState" role="status">${save.state ? esc(tr(save.state)) : ''}</span></div>
    <h1 class="question">${esc(L(c.question))}</h1>
    <p class="help">${esc(L(c.help))}</p>
    <div class="example"><span class="example-l">${esc(tr('example'))}</span><p>${esc(L(c.example))}</p></div>
    ${contextHtml(c)}
    ${aiHtml(c)}
    ${reviewHtml(c)}
    ${suggestHtml(c)}
    ${c.fields.map((f) => fieldHtml(f, v[f.id])).join('')}
    <label class="memo"><span>${esc(tr('memo'))}</span><textarea data-memo rows="3" maxlength="4000" placeholder="${esc(tr('memoHint'))}">${esc(cur.data.memos[c.id] || '')}</textarea></label>
    <div class="card-nav">
      <button class="btn" type="button" data-card="${esc(CARDS[i - 1]?.id || '')}"${i === 0 ? ' disabled' : ''}>${esc(tr('prev'))}</button>
      ${next ? `<button class="btn btn-primary" type="button" data-card="${esc(next.id)}">${esc(tr('next'))}</button>` : `<span class="muted small">${esc(tr('nextSoon'))}</span>`}
    </div>
  </div>`;
}

const delIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

const gridOf = (f) => `grid-template-columns: ${f.columns.map(column).map((c) => `minmax(0, ${c.long ? 2 : 1}fr)`).join(' ')} 32px`;

// One line of text. A long one gets a box that wraps and grows with its text; Enter and pasted
// line breaks do not add lines (see the input and keydown handlers), so it stays one line.
const lineBox = (attrs, v, long) => (long
  ? `<textarea class="in long" ${attrs} rows="3" maxlength="1000">${esc(v || '')}</textarea>`
  : `<input class="in" ${attrs} maxlength="1000" value="${esc(v || '')}">`);

function fieldHtml(f, v) {
  const label = f.label ? `<span class="f-label">${esc(L(f.label))}</span>` : '';
  const ph = esc(L(f.placeholder));
  const named = (name) => `${esc(f.id)}-${name}`;
  switch (f.type) {
    case 'text':
      return `<label class="f">${label}${lineBox(`data-f="${esc(f.id)}" placeholder="${ph}"`, v, f.long)}</label>`;
    case 'list': {
      const items = (v?.length ? v : ['']).slice(0, f.max);
      return `<div class="f">${label}${items.map((x, i) => `<div class="item-row">
          <input class="in" data-f="${esc(f.id)}" data-i="${i}" maxlength="1000" value="${esc(x)}" placeholder="${ph}" aria-label="${esc(`${tr('item')} ${i + 1}`)}">
          ${items.length > (f.min || 1) ? `<button class="icon-btn" type="button" data-act="delItem" data-f="${esc(f.id)}" data-i="${i}" aria-label="${esc(tr('remove'))}" title="${esc(tr('remove'))}">${delIcon}</button>` : ''}
        </div>`).join('')}
        ${items.length < f.max ? `<div><button class="btn btn-sm" type="button" data-act="addItem" data-f="${esc(f.id)}">${esc(tr('add'))}</button></div>` : ''}</div>`;
    }
    case 'multi':
    case 'one':
      return `<fieldset class="f"><legend class="f-label">${esc(L(f.label))}</legend>${f.hint ? `<p class="f-hint">${esc(L(f.hint))}</p>` : ''}<div class="opts">${f.options.map(([id, l]) => {
        const on = f.type === 'multi' ? (v || []).includes(id) : v === id;
        return `<label class="opt"><input type="${f.type === 'multi' ? 'checkbox' : 'radio'}" name="${named('opt')}" data-f="${esc(f.id)}" data-v="${esc(id)}"${on ? ' checked' : ''}>${esc(L(l))}</label>`;
      }).join('')}</div></fieldset>`;
    case 'yesno':
      return `<div class="f yesno" role="radiogroup" aria-label="${esc(L(f.label))}"><span class="f-text"><span class="f-label">${esc(L(f.label))}</span>${f.hint ? `<span class="f-hint">${esc(L(f.hint))}</span>` : ''}</span><div class="opts">${[[true, 'yes'], [false, 'no']].map(([b, l]) => `<label class="opt"><input type="radio" name="${named('yn')}" data-f="${esc(f.id)}" data-v="${b}"${v === b ? ' checked' : ''}>${esc(tr(l))}</label>`).join('')}</div></div>`;
    case 'rows': {
      const rows = (v?.length ? v : [{}]).slice(0, f.max);
      return `<div class="f">${label}<div class="rows">
        <div class="row-cells row-head" style="${gridOf(f)}" aria-hidden="true">${f.columns.map(([, l]) => `<span>${esc(L(l))}</span>`).join('')}<span></span></div>
        ${rows.map((r, i) => `<div class="row-cells" style="${gridOf(f)}">${f.columns.map(column).map((col) => cellHtml(f, col, r?.[col.id], i)).join('')}
          ${rows.length > (f.min || 1) ? `<button class="icon-btn" type="button" data-act="delItem" data-f="${esc(f.id)}" data-i="${i}" aria-label="${esc(tr('remove'))}" title="${esc(tr('remove'))}">${delIcon}</button>` : '<span></span>'}</div>`).join('')}
        </div>${rows.length < f.max ? `<div><button class="btn btn-sm" type="button" data-act="addItem" data-f="${esc(f.id)}">${esc(tr('add'))}</button></div>` : ''}</div>`;
    }
    case 'wire': return window.GddWire.fieldHtml(f, v);
    default: return '';
  }
}

// A text cell, or for a ref column a list of the other card's items.
function cellHtml(f, col, cell, i) {
  const attrs = `data-f="${esc(f.id)}" data-i="${i}" data-c="${esc(col.id)}" aria-label="${esc(`${L(col.label)} ${i + 1}`)}"`;
  if (!col.ref) return lineBox(attrs, cell, col.long);
  const choices = refChoices(cur.data.values, col.ref);
  const on = Number.isInteger(cell?.i) ? cell.i : -1;
  return `<select class="in" ${attrs}><option value="">${esc(tr(choices.length ? 'pick' : 'nothingToPick'))}</option>
    ${choices.map((ch) => `<option value="${ch.i}"${ch.i === on ? ' selected' : ''}>${esc(ch.text)}</option>`).join('')}</select>`;
}

// ---------- AI review ----------
// The whole design goes to the server, which runs the claude CLI (server/review.js). Findings are
// kept in the project (data.review) until the user marks each one done or ignored; nothing in the
// design is changed by them.
const aiFindings = (cardId) => (cur.data.review?.findings || []).filter((f) => f.card === cardId);
const aiCount = (cardId) => aiFindings(cardId).filter((f) => !f.applied).length;
// Wireframes are drawn by hand, so a finding on one has no [Apply]: the AI would bend the design to the drawing.
const byHand = (f) => Boolean(cardById(f.card)?.fields.some((x) => x.type === 'wire'));
const applicable = () => (cur.data.review?.findings || []).filter((f) => !f.applied && !byHand(f));
const pendingCount = () => applicable().length;
const findingOf = (n) => cur.data.review.findings.find((f) => f.n === n);
const aiErr = (code) => (tr(`err_${code}`) === `err_${code}` ? tr('err_review_failed') : tr(`err_${code}`));

// keep: findings already applied (by the auto review) that stay listed, so each can still be undone.
async function runReview({ quiet = false, keep = [] } = {}) {
  const cards = currentDoc().steps.flatMap((s) => s.cards.map((c) => {
    const card = cardById(c.id);
    return {
      id: c.id, step: s.title, title: c.title, question: L(card.question),
      answer: c.lines.map((l) => (l.li ? '- ' : '') + l.segs.map((x) => x.t).join('')).join('\n'), memo: c.memo,
    };
  }));
  ui.reviewing = true;
  renderPreview();
  const ignored = cur.data.review?.ignored || [];
  const r = await api(`/api/projects/${cur.id}/review`, { method: 'POST', body: { cards, lang, ignored } }).catch(() => ({ ok: false, data: {} }));
  ui.reviewing = false;
  if (!r.ok) { renderPreview(); toast(aiErr(r.data.error)); return false; }
  const findings = [...keep, ...r.data.findings].map((f, k) => ({ ...f, n: k }));
  cur.data.review = { at: r.data.at, verdict: r.data.verdict || '', findings, ignored };
  scheduleSave();
  render();
  if (!quiet) toast(r.data.findings.length ? tr('aiDone', { n: r.data.findings.length }) : tr('aiNone'));
  return true;
}

// A field's answer as lines of text, for showing what a fix changed.
const fieldLines = (f, v, vals) => window.GddLogic.answerLines(f, v, vals, docText).map((l) => l.segs.map((x) => x.t).join(''));
const memoLines = (t) => String(t ?? '').split('\n').map((x) => x.trim()).filter(Boolean);

// Only the lines that differ (rows that were edited, added or removed); everything when only the order changed.
function lineDiff(before, after) {
  const from = before.filter((x) => !after.includes(x));
  const to = after.filter((x) => !before.includes(x));
  return from.length || to.length ? { from, to } : { from: before, to: after };
}

// [Apply]: the AI proposes new values for the fields the finding needs, the page checks them against
// the rail (logic.js applyEdits) and applies them at once. The finding keeps the old values for [Undo].
async function applyFix(n, quiet = false) {
  const f = findingOf(n);
  ui.fixing = n;
  render();
  const cards = window.GddLogic.aiCards(STEPS, cur.data.values, L, cur.data.memos);
  const finding = { card: f.card, kind: f.kind, message: f.message, ...(f.suggestion && { suggestion: f.suggestion }) };
  const r = await api(`/api/projects/${cur.id}/fix`, { method: 'POST', body: { cards, finding, lang } }).catch(() => ({ ok: false, data: {} }));
  ui.fixing = -1;
  if (!r.ok) { render(); toast(aiErr(r.data.error)); return 'error'; }
  const res = window.GddLogic.applyEdits(STEPS, cur.data.values, r.data.edits, cur.data.memos);
  if (!res.changed.length) { render(); if (!quiet) toast(tr('fixNone')); return 'none'; }
  const changes = res.changed.map(({ card, field }) => {
    const c = cardById(card);
    if (field === 'memo') {
      const d = lineDiff(memoLines(cur.data.memos[card]), memoLines(res.memos[card]));
      return { card, field, label: `${L(c.title)} · ${tr('memo')}`, before: cur.data.memos[card] ?? null, after: res.memos[card], from: d.from, to: d.to };
    }
    const fd = c.fields.find((x) => x.id === field);
    const d = lineDiff(fieldLines(fd, cur.data.values[card]?.[field], cur.data.values), fieldLines(fd, res.values[card][field], res.values));
    return {
      card, field, label: `${L(c.title)}${fd.label ? ` · ${L(fd.label)}` : ''}`,
      before: cur.data.values[card]?.[field] ?? null, after: res.values[card][field], from: d.from, to: d.to,
    };
  });
  // Fields whose picks only followed a moved item: undone with the fix, not listed as changes.
  for (const { card, field } of res.moved) {
    changes.push({ card, field, label: '', before: cur.data.values[card]?.[field] ?? null, after: res.values[card][field], from: [], to: [] });
  }
  cur.data.values = res.values;
  cur.data.memos = res.memos;
  f.applied = { summary: r.data.summary, changes };
  scheduleSave();
  render();
  if (!quiet) toast(res.rejected ? tr('fixPartly') : tr('fixDone'));
  return 'done';
}

// [Apply all]: every finding not yet applied, one after another, so each fix sees the ones before
// it. Each keeps its own changes and Undo. Stops at the first error (the CLI missing, a timeout…).
async function applyAll({ quiet = false } = {}) {
  const ns = applicable().map((f) => f.n);
  ui.batch = { done: 0, total: ns.length };
  let applied = 0;
  let error = false;
  for (const n of ns) {
    if (ui.auto?.stop) break; // the auto review's [Stop] also ends a batch between fixes
    renderPreview();
    const r = await applyFix(n, true);
    if (r === 'error') { error = true; break; }
    if (r === 'done') applied += 1;
    ui.batch.done += 1;
  }
  const skipped = ui.batch.done - applied;
  ui.batch = null;
  render();
  if (!quiet) toast(tr('applyAllDone', { n: applied, m: skipped }));
  return { applied, error };
}

// [Auto review]: review, apply everything the AI can fix, and again, until nothing important is left
// (logic.js autoNext decides each step, AUTO_ROUNDS at most). [Stop] ends it after the current AI run.
async function autoReview() {
  const G = window.GddLogic;
  ui.auto = { round: 0, applied: 0, stop: false };
  let end;
  for (let round = 1; ; round += 1) {
    ui.auto.round = round;
    if (!(await runReview({ quiet: true, keep: (cur.data.review?.findings || []).filter((f) => f.applied) }))) { end = 'error'; break; }
    if (ui.auto.stop) { end = 'stopped'; break; }
    end = G.autoNext({ phase: 'reviewed', open: cur.data.review.findings.filter((f) => !f.applied).length, fixable: applicable().length });
    if (end !== 'apply') break;
    const r = await applyAll({ quiet: true });
    ui.auto.applied += r.applied;
    if (r.error) { end = 'error'; break; }
    if (ui.auto.stop) { end = 'stopped'; break; }
    end = G.autoNext({ phase: 'applied', applied: r.applied, round });
    if (end !== 'review') break;
  }
  const { round, applied } = ui.auto;
  const left = (cur.data.review?.findings || []).filter((f) => !f.applied).length;
  if (end !== 'error' && cur.data.review) { cur.data.review.auto = { end, r: round, n: applied, left }; scheduleSave(); }
  ui.auto = null;
  render();
  if (end !== 'error') toast(tr(`auto_${end}`, { r: round, n: applied, left })); // an error was already shown
}

// Puts the fields (and memos) back as they were before the fix. If they were edited since, asks first.
function undoFix(n) {
  const f = findingOf(n);
  // Where a change lives: a card's memo, or one of its fields.
  const slot = (ch) => (ch.field === 'memo' ? [cur.data.memos, ch.card] : [(cur.data.values[ch.card] ||= {}), ch.field]);
  const edited = f.applied.changes.some((ch) => { const [o, k] = slot(ch); return JSON.stringify(o[k] ?? null) !== JSON.stringify(ch.after); });
  if (edited && !window.confirm(tr('undoConfirm'))) return;
  for (const ch of f.applied.changes) {
    const [o, k] = slot(ch);
    if (ch.before === null) delete o[k]; else o[k] = ch.before;
  }
  delete f.applied;
  scheduleSave();
  render();
}

// [Ignore]: remembered (up to 50) and sent with the next review, so the same point is not raised again.
function ignoreFinding(n) {
  const f = findingOf(n);
  cur.data.review.ignored = [...(cur.data.review.ignored || []), { card: f.card, message: f.message }].slice(-50);
  dropFinding(n);
}

function dropFinding(n) {
  cur.data.review.findings = cur.data.review.findings.filter((f) => f.n !== n);
  scheduleSave();
  render();
}

// The last review's verdict (can the designer move on?) and how many open findings of each severity remain.
function verdictHtml() {
  const r = cur.data.review;
  if (!r?.verdict) return '';
  const open = (r.findings || []).filter((f) => !f.applied);
  const n = (s) => open.filter((f) => (f.severity || 'major') === s).length;
  const when = new Date(r.at).toLocaleString(lang);
  return `<div class="notice ai ai-verdict${open.length ? '' : ' clean'}"><strong>${esc(tr(open.length ? 'aiVerdict' : 'aiClean', { t: when }))}</strong><span>${esc(r.verdict)}</span>
    <span class="muted small">${esc(open.length ? tr('aiCounts', { b: n('block'), m: n('major') }) : tr('aiZero'))}</span>
    ${r.auto ? `<span class="muted small">${esc(tr(`auto_${r.auto.end}`, r.auto))}</span>` : ''}</div>`;
}

// What the start from a document filled in, until the designer dismisses it or undoes it all.
function importedHtml() {
  const m = cur.data.imported;
  if (!m) return '';
  const all = window.RAIL.steps.flatMap((x) => x.cards);
  const names = (ids) => ids.map((id) => L(all.find((c) => c.id === id)?.title)).filter(Boolean).join(', ');
  return `<div class="notice ai ai-verdict"><strong>${esc(tr('importedTitle', { t: new Date(m.at).toLocaleString(lang) }))}</strong>${m.summary ? `<span>${esc(m.summary)}</span>` : ''}
    <span class="muted small">${esc(tr('importFilled', { n: m.filled.length, cards: names(m.filled) }))}</span>
    ${m.dropped.length ? `<span class="muted small">${esc(tr('importDropped', { cards: names(m.dropped) }))}</span>` : ''}
    ${m.rejected ? `<span class="muted small">${esc(tr('importRejected', { n: m.rejected }))}</span>` : ''}
    <div class="imp-acts"><button class="btn btn-sm" type="button" data-act="importOk">${esc(tr('ok'))}</button><button class="btn btn-sm" type="button" data-act="importUndo">${esc(tr('importUndo'))}</button></div></div>`;
}

// Empties the design again: everything the document filled in, and any edits made since.
function undoImport() {
  if (!window.confirm(tr('importUndoConfirm'))) return;
  cur.data.values = {};
  cur.data.memos = {};
  delete cur.data.imported;
  syncRail();
  ui.card = CARDS[0].id;
  scheduleSave();
  render();
}

function aiHtml(c) {
  const list = aiFindings(c.id);
  if (!list.length) return '';
  return `<div class="notice ai" role="note"><strong>${esc(tr('aiTitle', { t: new Date(cur.data.review.at).toLocaleString(lang) }))}</strong>
    ${list.map((f) => {
      const busy = ui.fixing >= 0 || ui.batch || ui.auto ? ' disabled' : '';
      const sev = f.severity || 'major'; // reviews saved before severities count as major
      const head = `<span class="ai-sev sev-${esc(sev)}">${esc(tr(`sev_${sev}`))}</span> <span class="ai-kind">${esc(tr(`kind_${f.kind}`))}</span> ${esc(f.message)}`;
      if (f.applied) {
        return `<div class="ai-row applied"><div class="ai-text">${head}
          <div class="ai-done"><b>${esc(tr('fixApplied'))}</b>${f.applied.summary ? `: ${esc(f.applied.summary)}` : ''}</div>
          ${f.applied.changes.filter((ch) => ch.from.length || ch.to.length).map((ch) => `<div class="ai-change"><span class="muted">${esc(ch.label)}</span>${ch.from.map((x) => `<div><del>− ${esc(x)}</del></div>`).join('')}${ch.to.map((x) => `<div><ins>+ ${esc(x)}</ins></div>`).join('')}</div>`).join('')}</div>
          <div class="ai-act"><button class="btn btn-sm" type="button" data-act="undoFix" data-n="${f.n}"${busy}>${esc(tr('undo'))}</button><button class="btn btn-sm" type="button" data-act="dropFinding" data-n="${f.n}"${busy}>${esc(tr('ok'))}</button></div></div>`;
      }
      const hand = byHand(f);
      return `<div class="ai-row"><div class="ai-text">${head}${f.suggestion ? `<div class="ai-sg"><b>${esc(tr('suggestion'))}</b>: ${esc(f.suggestion)}</div>` : ''}${hand ? `<div class="muted small">${esc(tr('wireByHand'))}</div>` : ''}</div>
        <div class="ai-act">${hand ? `<button class="btn btn-sm" type="button" data-act="dropFinding" data-n="${f.n}"${busy}>${esc(tr('ok'))}</button>`
          : `<button class="btn btn-sm btn-primary" type="button" data-act="applyFix" data-n="${f.n}" title="${esc(tr('applyHelp'))}"${busy}>${esc(tr(ui.fixing === f.n ? 'applying' : 'apply'))}</button>`}<button class="btn btn-sm" type="button" data-act="ignoreFinding" data-n="${f.n}"${busy}>${esc(tr('ignore'))}</button></div>
      </div>`;
    }).join('')}
  </div>`;
}

// Earlier cards' answers, shown as material to write this card from (card.context in rail.js).
function contextHtml(c) {
  if (!c.context?.length) return '';
  const cards = currentDoc().steps.flatMap((s) => s.cards).filter((x) => c.context.includes(x.id));
  return `<details class="context" open><summary>${esc(tr('context'))}</summary>
    ${cards.map((x) => `<div class="ctx-card"><button class="ctx-title" type="button" data-card="${esc(x.id)}">${esc(x.title)}</button>${x.lines.length ? linesHtml(x.lines) : `<p class="muted">${esc(tr('emptyCard'))}</p>`}</div>`).join('')}
  </details>`;
}

// What needs review: half-filled rows, and picks whose item changed since they were made (each with
// a button to accept the item as it is now).
function reviewHtml(c) {
  const list = stale(c, cur.data.values);
  const half = incomplete(c, cur.data.values);
  if (!list.length && !half.length) return '';
  const rowName = (h) => {
    const f = c.fields.find((x) => x.id === h.field);
    const first = f.columns.map(column)[0];
    const cell = values(c.id)[h.field][h.row]?.[first.id];
    return first.ref ? window.GddLogic.refNow(cur.data.values, first.ref, cell) : String(cell ?? '').trim();
  };
  const colNames = (h) => {
    const cols = c.fields.find((x) => x.id === h.field).columns.map(column);
    return h.missing.map((id) => L(cols.find((x) => x.id === id).label)).join(', ');
  };
  return `<div class="notice warn review" role="alert"><strong>${esc(tr('reviewTitle'))}</strong>
    ${half.map((h) => `<div class="review-row"><span>${esc(tr('reviewIncomplete', { row: h.row + 1, name: rowName(h) || '—', cols: colNames(h) }))}</span></div>`).join('')}
    ${list.map((s) => {
      const wire = c.fields.find((x) => x.id === s.field)?.type === 'wire';
      const text = wire ? tr(s.now ? 'wireChanged' : 'wireGone', { seen: s.seen, now: s.now }) : tr(s.now ? 'reviewChanged' : 'reviewGone', { row: s.row + 1, seen: s.seen, now: s.now });
      return `<div class="review-row"><span>${esc(text)}</span>
      <button class="btn btn-sm" type="button" data-act="confirmRef" data-f="${esc(s.field)}" data-i="${s.row}" data-c="${esc(s.col)}">${esc(tr(s.now ? 'confirm' : wire ? 'wireDrop' : 'clearPick'))}</button></div>`;
    }).join('')}
  </div>`;
}

// Buttons for the step 1 traits answered "yes" that no row covers yet, each with an × for
// "I already have this under another name".
function suggestHtml(c) {
  const ids = window.GddLogic.suggestions(c, cur.data);
  if (!ids.length) return '';
  return `<div class="suggest"><span class="muted small">${esc(tr('suggestHelp'))}</span><div class="chips">
    ${ids.map((id) => {
      const n = L(c.suggest.names[id]);
      return `<span class="sg"><button class="chip" type="button" data-act="suggest" data-trait="${esc(id)}">+ ${esc(n)}</button><button class="sg-x" type="button" data-act="dismiss" data-trait="${esc(id)}" aria-label="${esc(tr('dismiss', { name: n }))}" title="${esc(tr('dismiss', { name: n }))}">${delIcon}</button></span>`;
    }).join('')}</div></div>`;
}

function renderProjects() {
  const list = projects || [];
  $('#work').innerHTML = `<div class="projects">
    <h1 class="question">${esc(tr('myProjects'))}</h1>
    <form class="new-row" data-form="create"><input class="in" id="newTitle" maxlength="100" placeholder="${esc(tr('newTitle'))}" aria-label="${esc(tr('newTitle'))}"><button class="btn btn-primary" type="submit">${esc(tr('create'))}</button><button class="btn" type="button" data-act="importOpen" title="${esc(tr('importHelp'))}">${esc(tr('importStart'))}</button></form>
    ${list.length ? `<div class="plist">${list.map((p) => `<div class="prow">
      <button class="prow-open" type="button" data-open="${esc(p.id)}"><span class="nm">${esc(p.title)}</span><span class="muted small">${esc(tr('updated', { t: new Date(p.updatedAt).toLocaleString(lang) }))}</span></button>
      <button class="btn btn-sm" type="button" data-rename="${esc(p.id)}">${esc(tr('rename'))}</button>
      <button class="btn btn-sm btn-danger" type="button" data-del="${esc(p.id)}">${esc(tr('del'))}</button>
    </div>`).join('')}</div>` : `<p class="muted">${esc(tr('noProjects'))}</p>`}
  </div>`;
}

// The design document so far, built from the rail (logic.js). Clicking a section opens its card.
const docText = { L, tr: (k, p) => tr(k, p) };
const currentDoc = () => window.GddLogic.doc(STEPS, cur, docText);

function linesHtml(lines) {
  const seg = (x) => (x.warn ? `<span class="doc-warn">${esc(x.t)}</span>` : x.b ? `<b>${esc(x.t)}</b>` : esc(x.t));
  let html = '';
  lines.forEach((l, k) => {
    const prevLi = lines[k - 1]?.li;
    if (l.li && !prevLi) html += '<ul>';
    if (!l.li && prevLi) html += '</ul>';
    html += l.li ? `<li>${l.segs.map(seg).join('')}</li>` : `<p>${l.segs.map(seg).join('')}</p>`;
  });
  return lines.at(-1)?.li ? `${html}</ul>` : html;
}

const dlIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
const printIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z"/></svg>';

function renderPreview() {
  if (!cur) {
    $('#preview').innerHTML = `<h2 class="pane-title">${esc(tr('preview'))}</h2><p class="muted small">${esc(tr('previewEmpty'))}</p>`;
    return;
  }
  const d = currentDoc();
  const body = d.steps.map((s, i) => `<h2>${i + 1}. ${esc(s.title)}</h2>${s.cards.map((c) => `<section class="doc-sec${ui.card === c.id ? ' on' : ''}" data-card="${esc(c.id)}"><h3>${esc(c.title)}</h3>
    ${c.wires ? c.wires.map(window.GddWire.figure).join('') : c.lines.length ? linesHtml(c.lines) : `<p class="muted">${esc(tr('emptyCard'))}</p>`}${c.memo ? `<p class="doc-memo">${esc(c.memo)}</p>` : ''}</section>`).join('')}`).join('');
  $('#preview').innerHTML = `<div class="preview-head"><h2 class="pane-title">${esc(tr('preview'))}</h2>
    <button class="btn btn-sm" type="button" data-act="aiReview" title="${esc(tr('aiReviewHelp'))}"${ui.reviewing || ui.batch || ui.auto ? ' disabled' : ''}>${esc(tr(ui.reviewing && !ui.auto ? 'aiReviewing' : 'aiReview'))}</button>
    ${ui.auto ? `<button class="btn btn-sm btn-primary" type="button" disabled>${esc(tr('autoRunning', { r: ui.auto.round, max: window.GddLogic.AUTO_ROUNDS, n: ui.auto.applied, step: ui.batch ? tr('autoStepApply', { done: ui.batch.done + 1, total: ui.batch.total }) : tr('autoStepReview') }))}</button><button class="btn btn-sm" type="button" data-act="autoStop"${ui.auto.stop ? ' disabled' : ''}>${esc(tr(ui.auto.stop ? 'autoStopping' : 'autoStop'))}</button>`
      : `<button class="btn btn-sm" type="button" data-act="autoReview" title="${esc(tr('autoReviewHelp', { max: window.GddLogic.AUTO_ROUNDS }))}"${ui.reviewing || ui.batch || ui.fixing >= 0 ? ' disabled' : ''}>${esc(tr('autoReview'))}</button>`}
    ${ui.auto ? '' : ui.batch ? `<button class="btn btn-sm btn-primary" type="button" disabled>${esc(tr('applyingAll', { done: ui.batch.done, total: ui.batch.total }))}</button>`
      : pendingCount() ? `<button class="btn btn-sm btn-primary" type="button" data-act="applyAll" title="${esc(tr('applyAllHelp'))}"${ui.reviewing || ui.fixing >= 0 ? ' disabled' : ''}>${esc(tr('applyAll', { n: pendingCount() }))}</button>` : ''}
    <button class="btn btn-sm" type="button" data-act="exportMd" title="${esc(tr('exportMdHelp'))}">${dlIcon}Markdown</button>
    <button class="btn btn-sm" type="button" data-act="print" title="${esc(tr('printHelp'))}">${printIcon}${esc(tr('print'))}</button>${importedHtml()}${verdictHtml()}</div>
    <article class="doc"><h1>${esc(d.title)}</h1>${body}</article>`;
}

// Saves the document as <title>.md through the browser's download.
function exportMarkdown() {
  const md = window.GddLogic.markdown(currentDoc(), docText);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
  a.download = `${cur.title.replace(/[\\/:*?"<>|]+/g, '_')}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- editing ----------
function onInput(el) {
  const c = cardById(ui.card);
  if (el.matches('[data-memo]')) {
    cur.data.memos[c.id] = el.value;
  } else {
    const f = c.fields.find((x) => x.id === el.dataset.f);
    if (!f) return;
    const v = (cur.data.values[c.id] ||= {});
    const i = Number(el.dataset.i);
    if (f.type === 'text') v[f.id] = el.value;
    else if (f.type === 'list') { v[f.id] = [...(v[f.id] || [''])]; v[f.id][i] = el.value; }
    else if (f.type === 'rows') {
      const col = f.columns.map(column).find((x) => x.id === el.dataset.c);
      let cell = el.value;
      if (col.ref) {
        const ch = refChoices(cur.data.values, col.ref).find((x) => x.i === Number(el.value));
        cell = ch ? { i: ch.i, seen: ch.text } : null;
      }
      v[f.id] = (v[f.id] || [{}]).map((r) => ({ ...r }));
      v[f.id][i] = { ...v[f.id][i], [col.id]: cell };
    }
    else if (f.type === 'one') v[f.id] = el.dataset.v;
    else if (f.type === 'yesno') v[f.id] = el.dataset.v === 'true';
    else if (f.type === 'multi') {
      const set = new Set(v[f.id] || []);
      if (el.checked) set.add(el.dataset.v); else set.delete(el.dataset.v);
      v[f.id] = f.options.map(([id]) => id).filter((id) => set.has(id));
    }
  }
  scheduleSave();
  renderSteps();
  renderPreview();
  // A cell of a row changes the review notice and the suggestions, which are drawn with the card.
  if (el.dataset.c) refreshNotices();
}

function refreshNotices() {
  const c = cardById(ui.card);
  const form = $('#work .card-form');
  form.querySelector('.review')?.remove();
  form.querySelector('.suggest')?.remove();
  (form.querySelector('.context') || form.querySelector('.example')).insertAdjacentHTML('afterend', reviewHtml(c) + suggestHtml(c));
}

// Accept the picked item as it is now, or clear a pick whose item is gone. A wireframe whose screen
// is gone is removed with it.
function confirmRef(fid, i, cid) {
  const c = cardById(ui.card);
  const f = c.fields.find((x) => x.id === fid);
  const ref = f.type === 'wire' ? f.ref : f.columns.map(column).find((x) => x.id === cid).ref;
  const row = cur.data.values[c.id][fid][i];
  const now = window.GddLogic.refNow(cur.data.values, ref, row[cid]);
  if (f.type === 'wire' && !now) cur.data.values[c.id][fid].splice(i, 1);
  else row[cid] = now ? { i: row[cid].i, seen: now } : null;
  scheduleSave();
  render();
}

// Add a row named after a trait, filling the first empty row if there is one. The row keeps the
// trait id, so renaming it does not bring the suggestion back.
function addSuggested(trait) {
  const c = cardById(ui.card);
  const { field, col } = c.suggest;
  const name = L(c.suggest.names[trait]);
  const v = (cur.data.values[c.id] ||= {});
  const rows = (v[field]?.length ? v[field] : [{}]).map((r) => ({ ...r }));
  const empty = rows.findIndex((r) => Object.values(r).every((x) => x == null || x === ''));
  if (empty >= 0) Object.assign(rows[empty], { [col]: name, trait });
  else if (rows.length < c.fields.find((x) => x.id === field).max) rows.push({ [col]: name, trait });
  else return toast(tr('full'));
  v[field] = rows;
  scheduleSave();
  render();
}

function changeItems(fid, i) {
  const c = cardById(ui.card);
  const f = c.fields.find((x) => x.id === fid);
  const v = (cur.data.values[c.id] ||= {});
  const blank = f.type === 'rows' ? {} : '';
  const items = [...(v[fid]?.length ? v[fid] : [blank])];
  const before = JSON.parse(JSON.stringify(cur.data.values));
  if (i === undefined) items.push(blank); else items.splice(i, 1);
  v[fid] = items;
  // A deleted row moves the ones after it up: picks of them elsewhere follow.
  if (i !== undefined) window.GddLogic.followPicks(STEPS, before, cur.data.values, { card: c.id, field: fid });
  scheduleSave();
  render();
  if (i === undefined) $(`#work [data-f="${fid}"][data-i="${items.length - 1}"]`)?.focus();
}

// ---------- dialogs: rename, delete ----------
function renderDialog() {
  const p = projects.find((x) => x.id === modal.id);
  const head = (t) => `<div class="dlg-head"><h2>${esc(t)}</h2><span class="grow"></span><button class="icon-btn" type="button" data-act="close" aria-label="${esc(tr('close'))}">${closeIcon}</button></div>`;
  $('#modal').innerHTML = `<div class="overlay" data-overlay><section class="dlg edit-dlg" role="dialog" aria-modal="true" aria-label="${esc(tr(modal.type === 'rename' ? 'rename' : 'del'))}">
    ${modal.type === 'rename'
      ? `${head(tr('rename'))}<form class="dlg-body" data-form="rename"><label class="field">${esc(tr('newTitle'))}<input id="renameTitle" maxlength="100" value="${esc(p.title)}"></label>
        <p class="note err" id="dlgErr" role="alert"></p>
        <div class="dlg-foot"><button class="btn" type="button" data-act="close">${esc(tr('cancel'))}</button><button class="btn btn-primary" type="submit">${esc(tr('save'))}</button></div></form>`
      : `${head(tr('del'))}<div class="dlg-body"><p class="m0">${esc(tr('delConfirm', { title: p.title }))}</p>
        <div class="dlg-foot"><button class="btn" type="button" data-act="close">${esc(tr('cancel'))}</button><button class="btn btn-primary btn-danger-fill" type="button" data-act="confirmDel">${esc(tr('del'))}</button></div></div>`}
  </section></div>`;
  $(modal.type === 'rename' ? '#renameTitle' : '[data-act="confirmDel"]').focus();
}

// ---------- dialog: start from a document ----------
// The designer pastes a document or picks a text file; the AI fills the cards it answers (server/review.js
// importDoc), the page checks the edits (logic.js importEdits) and only then creates the project.
const IMPORT_MAX = 150_000; // characters, as the server allows

function renderImport() {
  $('#modal').innerHTML = `<div class="overlay" data-overlay><section class="dlg import-dlg" role="dialog" aria-modal="true" aria-label="${esc(tr('importTitle'))}">
    <div class="dlg-head"><h2>${esc(tr('importTitle'))}</h2><span class="grow"></span><button class="icon-btn" type="button" data-act="close" aria-label="${esc(tr('close'))}">${closeIcon}</button></div>
    <form class="dlg-body" data-form="import">
      <p class="m0 muted">${esc(tr('importHelp'))}</p>
      <label class="field">${esc(tr('newTitle'))}<input id="impTitle" maxlength="100" placeholder="${esc(tr('importTitleHint'))}"></label>
      <label class="field">${esc(tr('importPaste'))}<textarea id="impSource" class="imp-source" maxlength="${IMPORT_MAX}"></textarea></label>
      <div class="imp-file"><label class="btn btn-sm">${esc(tr('importFile'))}<input id="impFile" type="file" accept=".md,.markdown,.txt,text/plain,text/markdown" hidden></label><span class="muted small" id="impFileName"></span></div>
      <p class="note err" id="dlgErr" role="alert"></p>
      <div class="dlg-foot"><span class="muted small grow" id="impBusy"></span><button class="btn" type="button" data-act="close">${esc(tr('cancel'))}</button><button class="btn btn-primary" type="submit" id="impRun">${esc(tr('importRun'))}</button></div>
    </form></section></div>`;
  $('#impSource').focus();
}

// A picked file goes into the text box, so the designer sees what will be read. Text files only.
async function readImportFile(file) {
  $('#dlgErr').textContent = '';
  if (!file) return;
  const text = /\.pdf$/i.test(file.name) || file.type === 'application/pdf' ? '' : await file.text().catch(() => '');
  if (!text || text.includes('\u0000')) { $('#dlgErr').textContent = tr('importNotText'); return; }
  if (text.length > IMPORT_MAX) { $('#dlgErr').textContent = tr('importTooLong', { n: IMPORT_MAX.toLocaleString(lang) }); return; }
  $('#impSource').value = text;
  $('#impFileName').textContent = file.name;
}

async function runImport() {
  const G = window.GddLogic;
  const say = (text) => { $('#dlgErr').textContent = text; };
  const title = $('#impTitle').value.trim();
  const source = $('#impSource').value;
  if (!source.trim()) return say(tr('importEmpty'));
  // Every card, not only those the (empty) traits show: the document may switch traits on.
  const steps = window.RAIL.steps;
  const busy = (on) => {
    for (const el of $('#modal').querySelectorAll('input, textarea, button[type="submit"]')) el.disabled = on;
    $('#impRun').textContent = tr(on ? 'importBusy' : 'importRun');
    $('#impBusy').textContent = on ? tr('importWait') : '';
  };
  say('');
  busy(true);
  const r = await api('/api/import', { method: 'POST', body: { cards: G.aiCards(steps, {}, L, {}), source, lang } }).catch(() => ({ ok: false, data: {} }));
  if (modal?.type !== 'import') return undefined; // closed meanwhile: nothing is created
  busy(false);
  if (!r.ok) return say(r.data.error === 'timeout' ? tr('importTimeout') : aiErr(r.data.error));
  const res = G.importEdits(steps, r.data.edits);
  if (!res.filled.length) return say(tr('importNone'));
  const made = await api('/api/projects', { method: 'POST', body: { title: title || r.data.title || tr('importUntitled') } }).catch(() => ({ ok: false }));
  if (!made.ok) return say(tr('failed'));
  closeModal();
  await openProject(made.data.project.id);
  if (!cur) return undefined;
  cur.data.values = res.values;
  cur.data.memos = res.memos;
  cur.data.imported = { at: new Date().toISOString(), summary: r.data.summary || '', filled: res.filled, dropped: res.dropped, rejected: res.rejected };
  syncRail();
  ui.card = CARDS.find((c) => !cardDone(c))?.id || CARDS[0].id;
  render();
  saveNow();
  return toast(tr('importDone', { n: res.filled.length }));
}

// ---------- settings ----------
const PREVIEW = {
  light: { bg: '#f6f8fa', panel: '#ffffff', border: '#d0d7de', text: '#1f2328', muted: '#656d76', accent: '#0969da', bar: '#ffffff', barText: '#1f2328', font: 'inherit', sample: 'docket' },
  dark: { bg: '#0d1117', panel: '#161b22', border: '#30363d', text: '#e6edf3', muted: '#8d96a0', accent: '#2f81f7', bar: '#161b22', barText: '#e6edf3', font: 'inherit', sample: 'docket' },
  green: { bg: '#0b1410', panel: '#111d17', border: '#24412f', text: '#d6f2e0', muted: '#8fb39d', accent: '#2bff88', bar: '#0b1410', barText: '#2bff88', font: "'Barlow Condensed', sans-serif", sample: 'DOCKET' },
  g6: { bg: '#e2e2e0', panel: '#f1f1ef', border: '#8a8a88', text: '#1b1b1b', muted: '#4f4f4f', accent: '#1b1b1b', bar: '#1b1b1b', barText: '#f1f1ef', font: "'Fusion Pixel KO', monospace", sample: '[docket]' },
};

function renderSettings() {
  const pane = modal.pane;
  const cur = window.docketTheme.current();
  const cards = [['', 'tSystem', [PREVIEW.light, PREVIEW.dark]], ['light', 'tLight', [PREVIEW.light]], ['dark', 'tDark', [PREVIEW.dark]], ['green', 'tGreen', [PREVIEW.green]], ['g6', 'tPixel', [PREVIEW.g6]]]
    .map(([id, label, parts]) => `<button type="button" class="theme-card${cur === id ? ' on' : ''}" role="radio" aria-checked="${cur === id}" data-theme-pick="${id}">
      <span class="prev" aria-hidden="true">${parts.map((p) => `<span class="prev-part" style="background:${p.bg}">
        <span class="prev-bar" style="background:${p.bar};color:${p.barText};font-family:${p.font};box-shadow:inset 0 -1px 0 ${p.border}">${esc(p.sample)}</span>
        <span class="prev-body"><i style="height:18px;background:${p.panel};box-shadow:inset 0 0 0 1px ${p.border}"></i><i style="height:6px;width:70%;background:${p.text}"></i><i style="height:5px;width:50%;background:${p.muted}"></i><i style="margin-top:auto;height:10px;width:44%;background:${p.accent}"></i></span>
      </span>`).join('')}</span>
      <span class="hint">${esc(tr(label))}</span></button>`).join('');
  const langs = Object.entries(LANGS).map(([id, label]) => `<button type="button" class="radio${lang === id ? ' on' : ''}" role="radio" aria-checked="${lang === id}" data-lang-pick="${id}"><span class="ring"></span>${esc(label)}</button>`).join('');
  const panes = [['theme', 'theme'], ['lang', 'language'], ['account', 'account']];
  $('#modal').innerHTML = `<div class="overlay" data-overlay><section class="dlg settings-dlg" role="dialog" aria-modal="true" aria-label="${esc(tr('settings'))}">
    <div class="dlg-head"><h2>${esc(tr('settings'))}</h2><span class="grow"></span>
      <button class="icon-btn" type="button" data-act="close" aria-label="${esc(tr('close'))}">${closeIcon}</button></div>
    <div class="settings-body">
      <nav class="snav" aria-label="${esc(tr('settings'))}">
        ${panes.map(([id, label]) => `<button type="button" class="${pane === id ? 'on' : ''}" data-pane="${id}">${esc(tr(label))}</button>`).join('')}
      </nav>
      <div class="spane">${pane === 'theme'
        ? `<h3>${esc(tr('theme'))}</h3><p>${esc(tr('themeHelp'))}</p><div class="theme-grid" role="radiogroup" aria-label="${esc(tr('theme'))}">${cards}</div>`
        : pane === 'lang'
        ? `<h3>${esc(tr('language'))}</h3><p>${esc(tr('langHelp'))}</p><div class="radios" role="radiogroup" aria-label="${esc(tr('language'))}">${langs}</div>`
        : `<h3>${esc(tr('account'))}</h3><p>${esc(tr('signedInAs', { name: modal.user || '' }))}</p>
          <div><button class="btn" type="button" data-act="signOut">${esc(tr('signOut'))}</button></div>
          <p>${esc(tr('resetHelp'))}</p><p><code class="mono">node server/index.js --reset-password</code></p>`}
      </div>
    </div></section></div>`;
}

function openSettings() {
  modal = { type: 'settings', pane: 'theme', user: '' };
  renderSettings();
  api('/api/auth').then((r) => { if (modal?.type === 'settings') { modal.user = r.data.user || ''; renderSettings(); } });
}

// ---------- events ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, a, [data-overlay], .doc-sec');
  if (!t) return;
  if (t.matches('[data-overlay]')) { if (e.target === t) closeModal(); return; }
  const d = t.dataset;
  if (t.id === 'settingsBtn') return openSettings();
  if (d.pane && modal?.type === 'settings') { modal.pane = d.pane; return renderSettings(); }
  if (d.themePick !== undefined) { window.docketTheme.apply(d.themePick); return renderSettings(); }
  if (d.langPick) {
    lang = d.langPick;
    try { localStorage.setItem(LANG_KEY, lang); } catch { /* ignore */ }
    document.documentElement.lang = lang;
    render();
    return renderSettings();
  }
  if (d.card && cur) {
    ui.card = d.card;
    render();
    return $('#work').scrollTo(0, 0);
  }
  if (d.open) return openProject(d.open);
  if (d.rename) { modal = { type: 'rename', id: d.rename }; return renderDialog(); }
  if (d.del) { modal = { type: 'delete', id: d.del }; return renderDialog(); }
  switch (d.act) {
    case 'close': return closeModal();
    case 'importOpen': modal = { type: 'import' }; return renderImport();
    case 'importOk': delete cur.data.imported; scheduleSave(); return render();
    case 'importUndo': return undoImport();
    case 'reload': return reloadProject();
    case 'signOut': await api('/api/auth/logout', { method: 'POST' }); return location.reload();
    case 'home': return closeProject();
    case 'addItem': return changeItems(d.f);
    case 'delItem': return changeItems(d.f, Number(d.i));
    case 'confirmRef': return confirmRef(d.f, Number(d.i), d.c);
    case 'suggest': return addSuggested(d.trait);
    case 'dismiss': {
      const id = ui.card;
      cur.data.dismissed = { ...cur.data.dismissed, [id]: [...(cur.data.dismissed?.[id] || []), d.trait] };
      scheduleSave();
      return refreshNotices();
    }
    case 'exportMd': return exportMarkdown();
    case 'aiReview': return runReview();
    case 'autoReview': return autoReview();
    case 'autoStop': if (ui.auto) { ui.auto.stop = true; renderPreview(); } return undefined;
    case 'dropFinding': return dropFinding(Number(d.n));
    case 'applyFix': return applyFix(Number(d.n));
    case 'applyAll': return applyAll();
    case 'undoFix': return undoFix(Number(d.n));
    case 'ignoreFinding': return ignoreFinding(Number(d.n));
    case 'print': return window.print();
    case 'confirmDel': {
      const r = await api(`/api/projects/${modal.id}`, { method: 'DELETE' });
      if (!r.ok) return toast(tr('failed'));
      closeModal();
      await loadProjects();
      return render();
    }
    default:
  }
});

document.addEventListener('submit', async (e) => {
  const form = e.target.dataset.form;
  if (!form) return;
  e.preventDefault();
  if (form === 'create') {
    const r = await api('/api/projects', { method: 'POST', body: { title: $('#newTitle').value } });
    if (!r.ok) return toast(tr('errTitle'));
    return openProject(r.data.project.id);
  }
  if (form === 'import') return runImport();
  if (form === 'rename') {
    const r = await api(`/api/projects/${modal.id}`, { method: 'PUT', body: { title: $('#renameTitle').value } });
    if (!r.ok) { $('#dlgErr').textContent = tr('errTitle'); return; }
    closeModal();
    await loadProjects();
    return render();
  }
});

document.addEventListener('input', (e) => {
  if (e.target.matches('textarea.long') && /[\r\n]/.test(e.target.value)) e.target.value = e.target.value.replace(/\s*[\r\n]+\s*/g, ' ');
  if (cur && e.target.closest('#work')) onInput(e.target);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'impFile') readImportFile(e.target.files[0]);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modal) closeModal();
  if (e.key === 'Enter' && e.target.matches('textarea.long')) e.preventDefault();
});

document.documentElement.lang = lang;
(async () => {
  await loadProjects();
  let open = '';
  try { open = localStorage.getItem(OPEN_KEY) || ''; } catch { /* ignore */ }
  if (open && projects.some((p) => p.id === open)) return openProject(open);
  render();
})();
