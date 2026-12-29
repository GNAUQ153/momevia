import { selectMarkup } from '../../ui/select.js';
import { buttonMarkup, fieldMarkup, inputMarkup } from '../../ui/controls.js';
import { escapeHtml } from '../../core/api.js';
import { currentLocale, message, text } from '../../core/i18n.js';

const endpoint = '/designs/admin/studio-featured';
const locations = ['home', 'explore'];
const occasions = ['general', 'birthday', 'wedding', 'graduation', 'meetup', 'christmas'];
const timeZones = ['Asia/Ho_Chi_Minh', 'UTC'];
const reasonCodes = ['scheduled', 'operational_correction', 'policy_violation', 'other'];
const copy = (key, params) => text('admin.featured.' + key, params);
const label = value => escapeHtml(value?.[currentLocale()] ?? value?.vi ?? '');
const options = (values, getLabel) => values.map(value => `<option value="${escapeHtml(value)}">${getLabel(value)}</option>`).join('');
const select = (key, name, contents) => fieldMarkup(copy(key), selectMarkup({ name, required: true }, contents));
const dateInput = (key, name) => fieldMarkup(copy(key), inputMarkup({ type: 'datetime-local', name, required: true }));
const dateLabel = (time, timeZone) => text('common.values.date', {
  date: { format: 'date', value: time, options: { dateStyle: 'medium', timeStyle: 'short', timeZone } },
});
const asUtc = (value, zone) => new Date(value + (zone === 'UTC' ? 'Z' : '+07:00')).toISOString();
const asLocal = (value, zone) => new Date(new Date(value).getTime() + (zone === 'UTC' ? 0 : 25_200_000)).toISOString().slice(0, 16);

function scheduleStatus(row, observedAt, setIds) {
  if (!row.enabled) return 'off';
  if (row.endsAt <= observedAt) return 'ended';
  if (setIds && !setIds.has(row.setId)) return 'unavailableSet';
  if (row.startsAt > observedAt) return 'scheduled';
  return 'inWindow';
}

export function mountAdminFeatured(host, { api }) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let rows = [], selected, page = 1, busy = false, editorZone, previewZone, setLookupFailed = false, previewNumber = 0;
  host.innerHTML = `<section class="admin-module admin-module-ui admin-featured">
    <header class="admin-module-heading"><h1>${copy('title')}</h1>
      <div class="admin-module__toolbar">
      <button type="button" class="btn btn--outline" data-featured-refresh>${text('admin.payments.refresh')}</button>
      <button type="button" class="btn btn--dark" data-featured-new disabled>${copy('new')}</button></div></header>
    <form data-featured-filter class="admin-filter-bar">
      ${fieldMarkup(copy('filter'), inputMarkup({ name: 'q', type: 'search', maxlength: 100, placeholder: message('admin.featured.filterHint') }))}
      ${buttonMarkup({ class: 'btn btn--outline', type: 'submit' }, copy('apply'))}
    </form>
    <div data-featured-list aria-live="polite"></div>
    <p data-featured-set-notice></p>
    <div class="admin-module__toolbar">
      <button type="button" class="btn btn--outline" data-featured-prev disabled>${copy('previous')}</button>
      <button type="button" class="btn btn--outline" data-featured-next disabled>${copy('next')}</button>
    </div>
    <form data-featured-editor class="admin-detail-panel" hidden>
      <h2>${copy('edit')}</h2>
      <div class="admin-module__filters admin-filter-grid">
        ${select('set', 'setId', '')}
        ${select('location', 'location', options(locations, value => copy('location.' + value)))}
        ${select('occasion', 'occasion', options(occasions, value => copy('occasion.' + value)))}
        ${fieldMarkup(copy('position'), inputMarkup({ name: 'position', type: 'number', min: 1, max: 100, value: 1, required: true }))}
        ${select('timeZone', 'timeZone', options(timeZones, value => escapeHtml(value)))}
        ${dateInput('starts', 'startsAt')}${dateInput('ends', 'endsAt')}
        ${select('reason', 'reason', `<option value="">${copy('chooseReason')}</option>${options(reasonCodes, value => text('admin.audit.reason.' + value))}`)}
      </div>
      <label><input type="checkbox" name="enabled" checked> ${copy('enabled')}</label>
      <div class="admin-module__toolbar"><button class="btn btn--dark" type="submit">${copy('save')}</button>
        <button class="btn btn--outline" type="button" data-featured-cancel>${text('common.actions.close')}</button></div>
    </form>
    <p data-featured-feedback aria-live="polite"></p>
    <details class="admin-schedule-preview"><summary>${copy('preview')}</summary>
    <p>${copy('overlap')}</p><form data-featured-preview class="admin-filter-bar">
      ${select('location', 'location', options(locations, value => copy('location.' + value)))}
      ${select('timeZone', 'timeZone', options(timeZones, value => escapeHtml(value)))}
      ${dateInput('previewTime', 'at')}
      <button class="btn btn--outline" type="submit">${copy('preview')}</button>
    </form>
    <div data-featured-preview-result aria-live="polite"></div></details>
  </section>`;
  const find = selector => host.querySelector(selector);
  const [filter, editor, preview] = host.querySelectorAll('form');
  const list = find('[data-featured-list]');
  const feedback = find('[data-featured-feedback]');
  const previewResult = find('[data-featured-preview-result]');
  const previous = find('[data-featured-prev]');
  const next = find('[data-featured-next]');
  const create = find('[data-featured-new]');
  const reloadButton = find('[data-featured-refresh]');
  const setNotice = find('[data-featured-set-notice]');
  const pickSet = editor.elements.setId;
  filter.elements.q.value = (new URLSearchParams(globalThis.location?.search).get('q') || '').slice(0, 100);
  let sets = [];
  let loadNumber = 0;

  async function load(requested) {
    const id = ++loadNumber;
    list.innerHTML = `<p>${text('admin.workspace.metricLoading')}</p>`;
    try {
      const query = new URLSearchParams({ q: filter.elements.q.value, page: requested });
      const data = await api.get(`${endpoint}?${query}`, { signal });
      if (signal.aborted || id !== loadNumber) return;
      ({ items: rows } = data);
      page = data.pagination.page;
      previous.disabled = page <= 1;
      next.disabled = page >= data.pagination.totalPages;
      next.parentElement.hidden = data.pagination.totalPages <= 1;
      create.disabled = !data.storage.available || sets.length === 0;
      setNotice.innerHTML = setLookupFailed ? copy('setLookupFailed')
        : data.storage.available && !sets.length ? copy('noPublishedSets') : '';
      const setNames = new Map(sets.map(set => [set.id, set.name]));
      const observedAt = new Date().toISOString();
      if (!data.storage.available) list.innerHTML = `<p>${copy('storage')}</p>`;
      else if (!rows.length) list.innerHTML = `<p>${copy('empty')}</p>`;
      else list.innerHTML = `<ul class="admin-module__list admin-record-list">${rows.map(row => {
        const state = scheduleStatus(row, observedAt, setLookupFailed ? null : setNames);
        return `<li class="admin-module__item admin-record admin-record--featured">
        <div class="admin-record__primary"><strong>${label(setNames.get(row.setId)) || escapeHtml(row.setId)}</strong>
          <small>${copy('location.' + row.location)} · ${copy('occasion.' + row.occasion)} · ${copy('rank', { position: row.position })}</small></div>
        <dl class="admin-record-fields">
          <div><dt>${copy('starts')}</dt><dd>${dateLabel(row.startsAt, row.timeZone)}</dd></div>
          <div><dt>${copy('ends')}</dt><dd>${dateLabel(row.endsAt, row.timeZone)}</dd></div>
          <div><dt>${copy('timeZone')}</dt><dd>${escapeHtml(row.timeZone)}</dd></div>
        </dl>
        <span class="admin-status" data-status="${state === 'inWindow' ? 'active' : 'inactive'}">${copy(state)}</span>
        <div class="admin-schedule-actions">
          <button type="button" class="btn btn--outline" data-featured-switch="${escapeHtml(row.id)}">${copy(row.enabled ? 'disable' : 'enable')}</button>
          <button type="button" class="btn btn--outline" data-featured-open="${escapeHtml(row.id)}">${copy('edit')}</button>
          <button type="button" class="btn btn--outline" data-featured-row-preview="${escapeHtml(row.id)}">${copy('previewSlot')}</button>
        </div>
      </li>`;
      }).join('')}</ul>`;
    } catch {
      if (!signal.aborted && id === loadNumber) list.innerHTML = `<p role="alert">${copy('loadError')}</p>`;
    }
  }

  async function reload() {
    reloadButton.disabled = true;
    try {
      const result = await api.get('/designs/studio-catalog?kind=set', { signal });
      if (!signal.aborted) { sets = result.sets; setLookupFailed = false; }
    } catch {
      if (!signal.aborted) { sets = []; setLookupFailed = true; }
    } finally {
      if (!signal.aborted) {
        await load(page);
        reloadButton.disabled = false;
      }
    }
  }

  function open(row) {
    selected = row;
    feedback.replaceChildren();
    editor.reset();
    const selectable = new Map(sets.map(set => [set.id, set.name]));
    if (row && !selectable.has(row.setId)) selectable.set(row.setId, { vi: row.setId, en: row.setId });
    pickSet.innerHTML = options([...selectable.keys()], key => label(selectable.get(key)));
    for (const key of ['setId', 'location', 'occasion', 'position', 'timeZone']) if (row) editor.elements[key].value = row[key];
    editor.elements.enabled.checked = row?.enabled ?? true;
    const zone = editorZone = editor.elements.timeZone.value;
    editor.elements.startsAt.value = asLocal(row?.startsAt ?? Date.now(), zone);
    editor.elements.endsAt.value = asLocal(row?.endsAt ?? Date.now() + 86_400_000, zone);
    editor.hidden = false;
    pickSet.focus();
  }

  function shiftTimeZone(controls, names, previous) {
    const zone = controls.elements.timeZone.value;
    for (const name of names) {
      const input = controls.elements[name];
      if (input.value) input.value = asLocal(asUtc(input.value, previous), zone);
    }
    return zone;
  }
  editor.elements.timeZone.addEventListener('change', () => {
    editorZone = shiftTimeZone(editor, ['startsAt', 'endsAt'], editorZone);
  }, { signal });

  editor.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    const button = editor.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const value = Object.fromEntries(new FormData(editor));
      const { timeZone } = value;
      const startsAt = asUtc(value.startsAt, timeZone), endsAt = asUtc(value.endsAt, timeZone);
      if (startsAt >= endsAt) {
        feedback.innerHTML = copy('timeRangeInvalid');
        editor.elements.endsAt.focus();
        return;
      }
      await api.post(endpoint + (selected ? '/' + encodeURIComponent(selected.id) : ''), {
        ...value, position: Number(value.position), enabled: editor.elements.enabled.checked,
        startsAt, endsAt, expectedRevision: selected?.revision ?? 0,
      }, { signal });
      if (signal.aborted) return;
      editor.hidden = true;
      feedback.innerHTML = copy('saved');
      await load(page);
      create.focus();
    } catch (error) {
      if (!signal.aborted) feedback.innerHTML = error.messageKey ? text(error.messageKey) : copy('saveError');
    } finally {
      busy = false;
      button.disabled = false;
    }
  }, { signal });

  previewZone = preview.elements.timeZone.value;
  preview.elements.at.value = asLocal(Date.now(), previewZone);
  preview.elements.timeZone.addEventListener('change', () => {
    previewZone = shiftTimeZone(preview, ['at'], previewZone);
  }, { signal });
  async function showPreview(location, at, timeZone) {
    const id = ++previewNumber;
    previewResult.innerHTML = `<p>${text('admin.workspace.metricLoading')}</p>`;
    try {
      const query = new URLSearchParams({ location, at });
      const { placements } = await api.get(`${endpoint}/preview?${query}`, { signal });
      if (signal.aborted || id !== previewNumber) return;
      const heading = `<p>${copy('location.' + location)} · ${dateLabel(at, timeZone)} · ${escapeHtml(timeZone)}</p>`;
      previewResult.innerHTML = heading + (placements.length ? `<ol class="admin-module__list">${placements.map(row =>
        `<li class="admin-module__item">${copy('rank', { position: row.position })} · ${copy('occasion.' + row.occasion)} ·
          <a data-link href="/design/new?selectedSet=${encodeURIComponent(row.setId)}">${label(row.name) || escapeHtml(row.setId)}</a></li>`).join('')}</ol>`
        : `<p>${copy('noPlacements')}</p>`);
    } catch {
      if (!signal.aborted && id === previewNumber) previewResult.innerHTML = `<p role="alert">${copy('loadError')}</p>`;
    }
  }
  preview.addEventListener('submit', event => {
    event.preventDefault();
    const { location, timeZone, at } = Object.fromEntries(new FormData(preview));
    void showPreview(location, asUtc(at, timeZone), timeZone);
  }, { signal });

  filter.addEventListener('submit', event => { event.preventDefault(); void load(1); }, { signal });
  previous.addEventListener('click', () => { void load(page - 1); }, { signal });
  next.addEventListener('click', () => { void load(page + 1); }, { signal });
  list.addEventListener('click', event => {
    const previewTrigger = event.target.closest('[data-featured-row-preview]');
    if (previewTrigger) {
      const row = rows.find(item => item.id === previewTrigger.dataset.featuredRowPreview);
      if (!row) return;
      const at = new Date().toISOString();
      const instant = row.startsAt <= at && at < row.endsAt ? at : row.startsAt;
      preview.elements.location.value = row.location;
      preview.elements.timeZone.value = previewZone = row.timeZone;
      preview.elements.at.value = asLocal(instant, row.timeZone);
      preview.closest('details').open = true;
      preview.elements.at.focus();
      void showPreview(row.location, instant, row.timeZone);
      return;
    }
    const toggle = event.target.closest('[data-featured-switch]');
    if (toggle) {
      if (busy) return;
      const row = rows.find(item => item.id === toggle.dataset.featuredSwitch);
      const old = list.querySelector('[data-featured-confirm]');
      old?.remove();
      const form = document.createElement('form');
      form.dataset.featuredConfirm = '';
      form.className = 'admin-schedule-confirm admin-filter-bar';
      form.innerHTML = select('reason', 'reason', `<option value="">${copy('chooseReason')}</option>${options(reasonCodes, value => text('admin.audit.reason.' + value))}`)
        + `<button class="btn btn--dark" type="submit">${copy(row.enabled ? 'disable' : 'enable')}</button>
          <button class="btn btn--outline" type="button" data-cancel>${text('common.actions.close')}</button><p role="alert"></p>`;
      toggle.closest('li').append(form);
      form.elements.reason.focus();
      form.querySelector('[data-cancel]').onclick = () => { form.remove(); toggle.focus(); };
      form.onsubmit = async event => {
        event.preventDefault();
        if (busy) return;
        busy = true;
        const submit = form.querySelector('[type=submit]');
        submit.disabled = true;
        const { id, revision, updatedAt: _updatedAt, ...values } = row;
        try {
          await api.post(endpoint + '/' + encodeURIComponent(id), { ...values, enabled: !row.enabled,
            expectedRevision: revision, reason: form.elements.reason.value }, { signal });
          if (signal.aborted) return;
          editor.hidden = true;
          feedback.innerHTML = copy('saved');
          await load(page);
          list.querySelector('[data-featured-switch="'+CSS.escape(id)+'"]')?.focus();
        } catch (error) {
          if (!signal.aborted) form.querySelector('[role=alert]').innerHTML = error.messageKey ? text(error.messageKey) : copy('saveError');
          if (error.status === 409) {
            feedback.innerHTML = copy('conflict');
            await load(page);
          }
        } finally { busy = false; submit.disabled = false; }
      };
      return;
    }
    const trigger = event.target.closest('[data-featured-open]');
    if (trigger) open(rows.find(row => row.id === trigger.dataset.featuredOpen));
  }, { signal });
  create.addEventListener('click', () => open(null), { signal });
  find('[data-featured-cancel]').addEventListener('click', () => { editor.hidden = true; create.focus(); }, { signal });
  reloadButton.addEventListener('click', reload, { signal });
  const ready = reload();
  return { ready, dispose: () => lifetime.abort() };
}
