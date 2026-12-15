// Gói & tính năng khóa: Admin đặt giá gói, bật thu phí, chọn sticker/hiệu ứng bị khóa, khóa nhạc và cấp gói thủ công.
// Máy chủ kiểm lại mọi giá trị và ghi nhật ký quản trị; lý do được gửi tự động theo loại thao tác, Admin chỉ cần xác nhận.
import { escapeHtml as e } from '../core/api.js';
import { moneyText, text, t, currentLocale } from '../core/i18n.js';
import { icon } from '../ui/icons.js';
import { CARD_PLAN_EFFECTS, cardPlanQuote } from '../shared/card-plan.js';
import { STICKERS } from '../shared/card-studio/stickers.js';
import { notifyPlanChange } from '../features/card-plan/sale-watch.js';
import { createSalePanel } from './admin-card-plan-sales.js';
import { confirmDialog } from '../ui/confirm-dialog.js';

const priceFields = [
  ['basePriceVnd', 'admin.cardPlan.basePrice', 1000, 10_000_000, 1000],
  ['baseRecipients', 'admin.cardPlan.baseRecipients', 1, 1000, 1],
  ['addonPriceVnd', 'admin.cardPlan.addonPrice', 1000, 10_000_000, 1000],
  ['addonRecipients', 'admin.cardPlan.addonRecipients', 1, 1000, 1],
  ['freeSelfRecipients', 'admin.cardPlan.freeSelf', 0, 100, 1],
];
const money = value => ({ format: 'currency', value });
const plainMoney = value => t('common.price.value', { amount: money(value) });
const fold = value => String(value).normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

function statusBanner(view) {
  const { settings } = view;
  const state = view.storage.migrationRequired || !view.storage.available ? 'migration' : !settings.enabled ? 'off' : !view.payment ? 'payment' : view.purchasePaused ? 'outage' : 'on';
  const webhook = new URL(view.webhookPath, location.origin).href;
  return `<div class="admin-plan-banner admin-plan-banner--${state}" role="status">
    <span class="admin-plan-banner__icon">${icon(state === 'on' ? 'check-circle' : state === 'off' ? 'lock' : 'shield', 20)}</span>
    <div><strong>${text('admin.cardPlan.state.' + state)}</strong>
      <p>${text('admin.cardPlan.stateHint.' + state, { migration: view.storage.migrationRequired ?? '' })}</p>
      ${view.payment === 'payos' && settings.enabled && state !== 'migration' ? `<button type="button" class="btn btn--outline" data-change-purchases>
        ${text(view.purchasePaused ? 'admin.cardPlan.resume' : 'admin.cardPlan.pause')}</button><span role="status" data-purchase-feedback></span>` : ''}
      ${view.purchasePaused ? `<a class="btn btn--outline" data-link href="/admin/plan-orders">${text('admin.planOrders.title')}</a>` : ''}
      ${view.payment === 'payos' || state === 'payment' ? `<p class="admin-plan-banner__webhook">${text('admin.cardPlan.webhook')}
        <code>${e(webhook)}</code> <button type="button" class="btn btn--outline" data-copy="${e(webhook)}">${icon('copy', 15)} ${text('studio.gifts.copy')}</button></p>` : ''}
    </div>
  </div>`;
}

// Tóm tắt những gì đổi so với bản đã lưu để hiện trong hộp xác nhận.
function settingChanges(before, after) {
  const rows = [];
  const flag = (key, on, off) => {
    if (before[key] !== after[key]) rows.push([t('admin.cardPlan.' + key), t(before[key] ? on : off), t(after[key] ? on : off)]);
  };
  flag('enabled', 'admin.confirm.on', 'admin.confirm.off');
  for (const [key, label] of priceFields) {
    if (before[key] === after[key]) continue;
    const show = key.endsWith('PriceVnd') ? plainMoney : value => t('admin.cardPlan.exampleRecipients', { count: value });
    rows.push([t(label).replace(/\s*\(VND\)$/, ''), show(before[key]), show(after[key])]);
  }
  flag('lockMusic', 'admin.confirm.locked', 'admin.confirm.unlocked');
  for (const [key, label] of [['lockedEffects', 'admin.cardPlan.effects'], ['lockedStickers', 'admin.cardPlan.stickers']]) {
    const was = new Set(before[key]);
    const now = new Set(after[key]);
    const added = [...now].filter(id => !was.has(id)).length;
    const removed = [...was].filter(id => !now.has(id)).length;
    if (added || removed) rows.push([t(label), t('admin.confirm.lockedCount', { count: was.size }),
      t('admin.confirm.lockedCount', { count: now.size }) + ` (+${added} / −${removed})`]);
  }
  return rows;
}

function examples(settings) {
  return [settings.baseRecipients, settings.baseRecipients + settings.addonRecipients, 50, 100]
    .filter((value, index, list) => list.indexOf(value) === index && value <= 1000)
    .map(count => {
      const quote = cardPlanQuote(settings, null, count);
      return `<li><span>${text('admin.cardPlan.exampleRecipients', { count })}</span><strong>${quote ? moneyText(quote.amountVnd) : text('cardPlan.dialog.quoteLimitTitle')}</strong></li>`;
    }).join('');
}

export function mountAdminCardPlan(host, { api }) {
  const life = new AbortController();
  const { signal } = life;
  let view = null;
  let draft = null;
  let stickers = [];
  let filter = { query: '', locked: false };
  let salePanel = null;
  // Thanh Lưu dính đáy màn hình: báo chiều cao thật cho CSS để nút Lên đầu trang nằm trên thanh, không đè nút Lưu.
  const root = document.documentElement;
  const barObserver = globalThis.ResizeObserver ? new ResizeObserver(([entry]) => {
    root.style.setProperty('--admin-savebar-height', Math.ceil(entry.borderBoxSize?.[0]?.blockSize ?? entry.target.offsetHeight) + 'px');
  }) : null;
  signal.addEventListener('abort', () => {
    barObserver?.disconnect();
    root.style.removeProperty('--admin-savebar-height');
  });

  async function load() {
    host.innerHTML = `<section class="admin-module admin-card-plan"><h1>${text('admin.cardPlan.title')}</h1><p role="status">${text('system.loading')}</p></section>`;
    const [settings, catalog] = await Promise.all([
      api.get('/designs/admin/card-plan/settings', { signal }),
      api.get('/designs/studio-catalog?kind=sticker', { signal }).catch(() => ({ stickers: null })),
    ]);
    if (signal.aborted) return;
    view = settings;
    draft = structuredClone(settings.settings);
    salePanel = createSalePanel({ api, signal, settings: settings.settings, onRevision });
    void salePanel.load();
    stickers = catalog.stickers
      ? catalog.stickers.map(item => ({ id: item.id, ref: item.definition.ref ?? item.id, name: item.name[currentLocale()] ?? item.id }))
      : STICKERS.map(item => ({ id: item.id, ref: item.id, name: t('cardStudio.sticker.' + item.id) }));
    render();
  }

  // Danh sách đợt sale đổi qua khu riêng, không tính là thay đổi chưa lưu của form giá.
  function dirty() { return JSON.stringify({ ...draft, sales: [] }) !== JSON.stringify({ ...view.settings, sales: [] }); }
  function onRevision(revision) {
    view.revision = revision;
    const label = host.querySelector('[data-dirty]');
    if (label && !dirty()) label.textContent = t('admin.cardPlan.saved', { revision });
  }

  function render() {
    const locked = new Set(draft.lockedStickers);
    host.innerHTML = `<section class="admin-module admin-card-plan">
      <header class="admin-card-plan__head"><div><h1>${text('admin.cardPlan.title')}</h1><p>${text('admin.cardPlan.lead')}</p></div></header>
      ${statusBanner(view)}
      <div data-sales-host></div>
      <form class="admin-card-plan__form" data-plan-form>
        <section class="admin-card-plan__panel">
          <label class="admin-switch"><input type="checkbox" name="enabled"${draft.enabled ? ' checked' : ''}>
            <span class="admin-switch__track" aria-hidden="true"></span>
            <span><strong>${text('admin.cardPlan.enabled')}</strong><small>${text('admin.cardPlan.enabledHint')}</small></span></label>
        </section>
        <section class="admin-card-plan__panel admin-card-plan__pricing">
          <h2>${icon('receipt', 18)} ${text('admin.cardPlan.pricing')}</h2>
          <div class="admin-card-plan__fields">${priceFields.map(([name, key, min, max, step]) => `<label class="field">
            <span>${text(key)}</span><input type="number" inputmode="numeric" name="${name}" min="${min}" max="${max}" step="${step}" value="${draft[name]}" required></label>`).join('')}</div>
          <div class="admin-card-plan__preview"><p>${text('admin.cardPlan.summary', {
            price: money(draft.basePriceVnd), count: draft.baseRecipients, addon: money(draft.addonPriceVnd),
            addonCount: draft.addonRecipients, free: draft.freeSelfRecipients })}</p>
            <ul data-plan-examples>${examples(draft)}</ul></div>
        </section>
        <section class="admin-card-plan__panel">
          <h2>${icon('music', 18)} ${text('admin.cardPlan.music')}</h2>
          <label class="admin-switch"><input type="checkbox" name="lockMusic"${draft.lockMusic ? ' checked' : ''}>
            <span class="admin-switch__track" aria-hidden="true"></span>
            <span><strong>${text('admin.cardPlan.lockMusic')}</strong><small>${text('admin.cardPlan.lockMusicHint')}</small></span></label>
        </section>
        <section class="admin-card-plan__panel">
          <h2>${icon('sparkles', 18)} ${text('admin.cardPlan.effects')} <span class="admin-count">${draft.lockedEffects.length}/${CARD_PLAN_EFFECTS.length}</span></h2>
          <p>${text('admin.cardPlan.effectsHint')}</p>
          <div class="admin-lock-grid admin-lock-grid--effects">${CARD_PLAN_EFFECTS.map(kind => `<button type="button" class="admin-lock-chip"
            data-lock-effect="${kind}" aria-pressed="${draft.lockedEffects.includes(kind)}">${icon('lock', 14)}<span>${text('cardStudio.option.effect.' + kind)}</span></button>`).join('')}</div>
        </section>
        <section class="admin-card-plan__panel">
          <h2>${icon('star', 18)} ${text('admin.cardPlan.stickers')} <span class="admin-count">${locked.size}/${stickers.length}</span></h2>
          <p>${text('admin.cardPlan.stickersHint')}</p>
          <div class="admin-lock-tools">
            <label class="field admin-lock-search"><span class="visually-hidden">${text('admin.cardPlan.searchStickers')}</span>
              <input type="search" data-sticker-search value="${e(filter.query)}" placeholder="${e(t('admin.cardPlan.searchStickers'))}"></label>
            <label class="admin-lock-filter"><input type="checkbox" data-sticker-locked${filter.locked ? ' checked' : ''}> ${text('admin.cardPlan.onlyLocked')}</label>
            <button type="button" class="btn btn--outline" data-sticker-bulk="lock">${text('admin.cardPlan.lockVisible')}</button>
            <button type="button" class="btn btn--outline" data-sticker-bulk="unlock">${text('admin.cardPlan.unlockVisible')}</button>
          </div>
          <div class="admin-lock-grid admin-lock-grid--stickers" data-sticker-grid></div>
        </section>
        <div class="admin-card-plan__savebar" data-savebar>
          <span data-dirty>${text(dirty() ? 'admin.cardPlan.unsaved' : 'admin.cardPlan.saved', { revision: view.revision })}</span>
          <button type="button" class="btn btn--outline" data-plan-reset${dirty() ? '' : ' disabled'}>${text('admin.cardPlan.reset')}</button>
          <button type="submit" class="btn btn--dark"${dirty() ? '' : ' disabled'}>${text('admin.cardPlan.save')}</button>
          <p class="admin-card-plan__feedback" role="status" data-plan-feedback></p>
        </div>
      </form>
      <section class="admin-card-plan__panel admin-card-plan__grant">
        <h2>${icon('crown', 18)} ${text('admin.cardPlan.grant')}</h2>
        <p>${text('admin.cardPlan.grantHint')}</p>
        <form data-grant-form class="admin-card-plan__grant-form">
          <label class="field"><span>${text('admin.cardPlan.designId')}</span><input name="designId" required pattern="[0-9a-fA-F\\-]{36}" maxlength="36"></label>
          <label class="field"><span>${text('admin.cardPlan.grantRecipients')}</span><input name="recipients" type="number" min="1" max="1000" value="20" required></label>
          <button type="submit" class="btn btn--dark">${text('admin.cardPlan.grantSubmit')}</button>
          <p role="status" data-grant-feedback></p>
        </form>
      </section>
    </section>`;
    renderStickers();
    salePanel?.attach(host.querySelector('[data-sales-host]'));
    barObserver?.disconnect();
    barObserver?.observe(host.querySelector('[data-savebar]'));
  }

  function renderStickers() {
    const grid = host.querySelector('[data-sticker-grid]');
    if (!grid) return;
    const query = fold(filter.query.trim());
    const locked = new Set(draft.lockedStickers);
    const visible = stickers.filter(item => (!filter.locked || locked.has(item.id)) && (!query || fold(item.name).includes(query) || item.id.includes(query)));
    grid.replaceChildren(...visible.map(item => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'admin-lock-sticker';
      tile.dataset.lockSticker = item.id;
      tile.setAttribute('aria-pressed', String(locked.has(item.id)));
      const art = document.createElement('span');
      art.className = 'admin-lock-sticker__art';
      const name = document.createElement('span');
      name.className = 'admin-lock-sticker__name';
      name.textContent = item.name;
      tile.title = item.name;
      tile.append(art, name);
      tile.insertAdjacentHTML('beforeend', `<span class="admin-lock-sticker__badge">${icon('lock', 12)}</span>`);
      return tile;
    }));
    if (!visible.length) grid.innerHTML = `<p class="admin-lock-empty">${text('admin.cardPlan.noStickers')}</p>`;
    // Ảnh sticker dựng bằng bộ render của Studio, tải sau để trang mở nhanh.
    void import('../features/card-studio/render/sticker.js').then(({ renderSticker }) => {
      for (const tile of grid.querySelectorAll('[data-lock-sticker]')) {
        const item = stickers.find(entry => entry.id === tile.dataset.lockSticker);
        const art = item && renderSticker(item.ref, {});
        if (art) tile.querySelector('.admin-lock-sticker__art').replaceChildren(art);
      }
    }).catch(() => {});
    return visible;
  }

  function syncState() {
    const form = host.querySelector('[data-plan-form]');
    const changed = dirty();
    form.querySelector('[data-dirty]').textContent = t(changed ? 'admin.cardPlan.unsaved' : 'admin.cardPlan.saved', { revision: view.revision });
    form.querySelector('[type=submit]').disabled = !changed;
    form.querySelector('[data-plan-reset]').disabled = !changed;
    host.querySelector('.admin-card-plan__savebar').classList.toggle('is-dirty', changed);
    const counts = host.querySelectorAll('.admin-count');
    if (counts[0]) counts[0].textContent = `${draft.lockedEffects.length}/${CARD_PLAN_EFFECTS.length}`;
    if (counts[1]) counts[1].textContent = `${draft.lockedStickers.length}/${stickers.length}`;
  }

  function toggleList(key, id, force) {
    const list = new Set(draft[key]);
    const on = force ?? !list.has(id);
    if (on) list.add(id); else list.delete(id);
    draft[key] = [...list].sort();
  }

  host.addEventListener('input', event => {
    const target = event.target;
    if (target.matches('[data-sticker-search]')) {
      filter.query = target.value;
      renderStickers();
      return;
    }
    if (!view || !target.form?.matches('[data-plan-form]')) return;
    if (target.type === 'number') {
      const value = Number(target.value);
      if (Number.isSafeInteger(value) && target.checkValidity()) draft[target.name] = value;
      try {
        host.querySelector('[data-plan-examples]').innerHTML = examples(draft);
        host.querySelector('.admin-card-plan__preview p').innerHTML = text('admin.cardPlan.summary', {
          price: money(draft.basePriceVnd), count: draft.baseRecipients, addon: money(draft.addonPriceVnd),
          addonCount: draft.addonRecipients, free: draft.freeSelfRecipients });
      } catch { /* Giá trị đang gõ dở chưa hợp lệ. */ }
    } else if (target.type === 'checkbox' && ['enabled', 'lockMusic'].includes(target.name)) {
      draft[target.name] = target.checked;
    }
    syncState();
  }, { signal });

  host.addEventListener('change', event => {
    if (!event.target.matches('[data-sticker-locked]')) return;
    filter.locked = event.target.checked;
    renderStickers();
  }, { signal });

  host.addEventListener('click', async event => {
    const purchaseButton = event.target.closest('[data-change-purchases]');
    if (purchaseButton) {
      if (purchaseButton.disabled) return;
      purchaseButton.disabled = true;
      try {
        const response = await api.post('/designs/admin/card-plan/purchases',
          { paused: !view.purchasePaused, expectedPauseId: view.pauseId }, { signal });
        notifyPlanChange();
        Object.assign(view, { purchasePaused: response.purchasePaused, pauseId: response.pauseId, payment: response.payment });
        purchaseButton.closest('.admin-plan-banner').outerHTML = statusBanner(view);
      } catch (error) {
        if (!signal.aborted) host.querySelector('[data-purchase-feedback]').textContent = error.message;
        purchaseButton.disabled = false;
      }
      return;
    }
    const effect = event.target.closest('[data-lock-effect]');
    const sticker = event.target.closest('[data-lock-sticker]');
    const bulk = event.target.closest('[data-sticker-bulk]');
    const copy = event.target.closest('[data-copy]');
    if (effect) {
      toggleList('lockedEffects', effect.dataset.lockEffect);
      effect.setAttribute('aria-pressed', String(draft.lockedEffects.includes(effect.dataset.lockEffect)));
    } else if (sticker) {
      toggleList('lockedStickers', sticker.dataset.lockSticker);
      sticker.setAttribute('aria-pressed', String(draft.lockedStickers.includes(sticker.dataset.lockSticker)));
      if (filter.locked) renderStickers();
    } else if (bulk) {
      const visible = [...host.querySelectorAll('[data-lock-sticker]')].map(tile => tile.dataset.lockSticker);
      for (const id of visible) toggleList('lockedStickers', id, bulk.dataset.stickerBulk === 'lock');
      renderStickers();
    } else if (event.target.closest('[data-plan-reset]')) {
      draft = structuredClone(view.settings);
      render();
      return;
    } else if (copy) {
      try { await navigator.clipboard.writeText(copy.dataset.copy); copy.classList.add('is-done'); } catch { /* Trình duyệt chặn clipboard. */ }
      return;
    } else return;
    syncState();
  }, { signal });

  host.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    if (form.matches('[data-plan-form]')) {
      const feedback = form.querySelector('[data-plan-feedback]');
      if (!form.reportValidity()) return;
      const button = form.querySelector('[type=submit]');
      if (button.disabled) return;
      button.disabled = true;
      const rows = settingChanges(view.settings, draft);
      const confirmed = await confirmDialog({ title: t('admin.confirm.settingsTitle'), lead: t('admin.confirm.settingsLead'), rows,
        note: t(draft.enabled ? 'admin.confirm.settingsNoteOn' : 'admin.confirm.settingsNoteOff'), confirmLabel: t('admin.cardPlan.save') });
      if (!confirmed || signal.aborted) {
        button.disabled = !dirty();
        return;
      }
      feedback.textContent = t('admin.cardPlan.saving');
      try {
        const saved = await api.post('/designs/admin/card-plan/settings', {
          settings: draft, expectedRevision: view.revision, reason: 'operational_correction' }, { signal });
        view = saved;
        draft = structuredClone(saved.settings);
        // Giá thường đổi thì khu đợt sale tải lại để so sánh đúng giá gốc mới.
        notifyPlanChange();
        void salePanel.load(saved.settings);
        render();
        host.querySelector('[data-plan-feedback]').textContent = t('admin.cardPlan.savedNow');
      } catch (error) {
        feedback.textContent = error.status === 409 ? t('admin.cardPlan.conflict') : error.message;
        button.disabled = false;
      }
    } else if (form.matches('[data-grant-form]')) {
      const feedback = form.querySelector('[data-grant-feedback]');
      if (!form.reportValidity()) return;
      const button = form.querySelector('[type=submit]');
      if (button.disabled) return;
      button.disabled = true;
      const designId = form.elements.designId.value.trim().toLowerCase();
      const recipients = Number(form.elements.recipients.value);
      const confirmed = await confirmDialog({ title: t('admin.confirm.grantTitle'), iconName: 'crown',
        rows: [[t('admin.cardPlan.designId'), designId], [t('admin.cardPlan.grantRecipients'), t('admin.cardPlan.exampleRecipients', { count: recipients })]],
        note: t('admin.confirm.grantNote'), confirmLabel: t('admin.cardPlan.grantSubmit') });
      if (!confirmed || signal.aborted) {
        button.disabled = false;
        return;
      }
      const signature = JSON.stringify([designId, recipients]);
      if (form.dataset.signature !== signature) {
        form.dataset.signature = signature;
        form.dataset.requestKey = crypto.randomUUID();
      }
      try {
        const result = await api.post('/designs/admin/card-plan/grants', { designId,
          recipients, idempotencyKey: form.dataset.requestKey, reason: 'requested_by_user' }, { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]) });
        feedback.textContent = t('admin.cardPlan.granted', { capacity: result.plan.capacity });
        delete form.dataset.signature;
        form.reset();
      } catch (error) {
        feedback.textContent = error.message;
      } finally { button.disabled = false; }
    }
  }, { signal });

  globalThis.addEventListener('beforeunload', event => {
    if (salePanel?.dirty()) { event.preventDefault(); event.returnValue = true; }
  }, { signal });
  return { beforeLeave: () => !salePanel?.dirty() || globalThis.confirm(t('admin.sale.discard')), ready: load().catch(error => {
    if (!signal.aborted) host.innerHTML = `<section class="admin-module"><h1>${text('admin.cardPlan.title')}</h1><p role="alert">${e(error.message)}</p></section>`;
  }), dispose: () => life.abort() };
}
