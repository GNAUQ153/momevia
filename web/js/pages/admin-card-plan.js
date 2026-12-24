// Gói & tính năng khóa: Admin đặt giá gói, bật thu phí, chọn sticker/hiệu ứng bị khóa, khóa nhạc và cấp gói thủ công.
// Trang chia tab (Thu phí & thanh toán, Giá gói, Tính năng khóa, Flash Sale, Cấp gói thủ công): mỗi lúc chỉ hiện một nhóm.
// Máy chủ kiểm lại mọi giá trị và ghi nhật ký quản trị; lý do được gửi tự động theo loại thao tác, Admin chỉ cần xác nhận.
import { escapeHtml as e } from '../core/api.js';
import { moneyText, text, t, currentLocale } from '../core/i18n.js';
import { icon } from '../ui/icons.js';
import { CARD_PLAN_EFFECTS, cardPlanQuote } from '../shared/card-plan.js';
import { STICKERS, STICKER_THEMES } from '../shared/card-studio/stickers.js';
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
const TABS = ['charge', 'pricing', 'locks', 'sale', 'grant'];
// Sticker chia trang thay cho vùng cuộn lồng trong trang: mỗi trang 48 ô (bội của 2, 3, 4, 6, 8 cột).
const STICKER_PAGE = 48;
const STICKER_STATUSES = ['all', 'free', 'locked'];
// Trường của form cài đặt theo từng tab: dùng để đánh dấu tab có thay đổi chưa lưu.
const TAB_FIELDS = {
  charge: ['enabled'],
  pricing: priceFields.map(([name]) => name),
  locks: ['lockMusic', 'lockedEffects', 'lockedStickers'],
};
const money = value => ({ format: 'currency', value });
const plainMoney = value => t('common.price.value', { amount: money(value) });
const fold = value => String(value).normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

function chargeState(view) {
  const { settings } = view;
  return view.storage.migrationRequired || !view.storage.available ? 'migration' : !settings.enabled ? 'off' : !view.payment ? 'payment' : view.purchasePaused ? 'outage' : 'on';
}

function statusBanner(view) {
  const state = chargeState(view);
  return `<div class="admin-plan-banner admin-plan-banner--${state}" role="status" data-charge-status>
    <span class="admin-plan-banner__icon">${icon(state === 'on' ? 'check-circle' : state === 'off' ? 'lock' : 'shield', 20)}</span>
    <div><strong>${text('admin.cardPlan.state.' + state)}</strong>
      <p>${text('admin.cardPlan.stateHint.' + state, { migration: view.storage.migrationRequired ?? '' })}</p></div>
  </div>`;
}

// Tạm dừng nhận thanh toán: có hiệu lực ngay, khác với công tắc Thu phí (phải bấm Lưu cài đặt).
function pauseControls(view) {
  const available = view.payment === 'payos' && view.settings.enabled && chargeState(view) !== 'migration';
  const button = available ? `<button type="button" class="btn btn--outline${view.purchasePaused ? '' : ' admin-sale__danger'}" data-change-purchases>
    ${icon(view.purchasePaused ? 'check-circle' : 'clock', 16)} ${text(view.purchasePaused ? 'admin.cardPlan.resume' : 'admin.cardPlan.pause')}</button>` : '';
  const orders = view.purchasePaused ? `<a class="btn btn--outline" data-link href="/admin/plan-orders">${text('admin.planOrders.title')}</a>` : '';
  return `<h2>${icon('clock', 18)} ${text('admin.cardPlan.pauseTitle')}</h2>
    <p>${text('admin.cardPlan.pauseHint')}</p>
    ${button || orders ? `<div class="admin-card-plan__actions">${button}${orders}</div>` : ''}
    ${available ? '' : `<p class="admin-card-plan__hint">${text('admin.cardPlan.pauseUnavailable')}</p>`}
    <p class="admin-card-plan__feedback" role="status" data-purchase-feedback></p>`;
}

function paymentPanel(view) {
  const webhook = new URL(view.webhookPath, location.origin).href;
  const showWebhook = view.payment === 'payos' || chargeState(view) === 'payment';
  return `<h2>${icon('credit-card', 18)} ${text('admin.cardPlan.paymentTitle')}</h2>
    <dl class="admin-card-plan__facts">
      <div><dt>${text('admin.cardPlan.paymentProvider')}</dt><dd>${view.payment === 'payos' ? 'payOS' : text('admin.cardPlan.paymentNone')}</dd></div>
    </dl>
    ${showWebhook ? `<div class="admin-plan-webhook"><span>${text('admin.cardPlan.webhook')}</span>
      <code>${e(webhook)}</code> <button type="button" class="btn btn--outline" data-copy="${e(webhook)}">${icon('copy', 15)} ${text('studio.gifts.copy')}</button></div>
      <p class="admin-card-plan__hint">${text('admin.cardPlan.webhookHint')}</p>` : ''}`;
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

// Hiệu ứng khóa/mở phân biệt bằng biểu tượng và chữ, không chỉ bằng màu viền.
function effectChip(kind, locked) {
  return `<span class="admin-lock-chip__icon">${icon(locked ? 'lock' : 'unlock', 14)}</span>
    <span class="admin-lock-chip__name">${text('cardStudio.option.effect.' + kind)}</span>
    <span class="admin-lock-chip__state">${text('admin.cardPlan.lockState.' + (locked ? 'locked' : 'free'))}</span>`;
}

let stickerRenderer = null;
const loadStickerRenderer = () => (stickerRenderer ??= import('../features/card-studio/render/sticker.js'));

function initialTab() {
  const value = new URLSearchParams(globalThis.location?.search).get('tab');
  return TABS.includes(value) ? value : TABS[0];
}

export function mountAdminCardPlan(host, { api }) {
  const life = new AbortController();
  const { signal } = life;
  let view = null;
  let draft = null;
  let stickers = [];
  let topics = [];
  let filter = { query: '', topic: '', status: 'all', page: 1 };
  let salePanel = null;
  let tab = initialTab();
  let saleLive = false;
  // Thông báo "Đã lưu" giữ thanh Lưu thêm vài giây sau khi lưu xong rồi ẩn.
  let notice = '';
  let noticeTimer = 0;
  // Thanh Lưu dính đáy màn hình: báo chiều cao thật cho CSS để nút Lên đầu trang nằm trên thanh, không đè nút Lưu.
  const root = document.documentElement;
  const barObserver = globalThis.ResizeObserver ? new ResizeObserver(([entry]) => {
    root.style.setProperty('--admin-savebar-height', Math.ceil(entry.borderBoxSize?.[0]?.blockSize ?? entry.target.offsetHeight) + 'px');
  }) : null;
  signal.addEventListener('abort', () => {
    barObserver?.disconnect();
    clearTimeout(noticeTimer);
    root.style.removeProperty('--admin-savebar-height');
  });

  async function load() {
    host.innerHTML = `<section class="admin-module admin-card-plan"><h1>${text('admin.cardPlan.title')}</h1><p role="status">${text('system.loading')}</p></section>`;
    const [settings, catalog, topicCatalog] = await Promise.all([
      api.get('/designs/admin/card-plan/settings', { signal }),
      api.get('/designs/studio-catalog?kind=sticker', { signal }).catch(() => ({ stickers: null })),
      api.get('/designs/studio-catalog?kind=topic', { signal }).catch(() => ({ topics: null })),
    ]);
    if (signal.aborted) return;
    view = settings;
    draft = structuredClone(settings.settings);
    salePanel = createSalePanel({ api, signal, settings: settings.settings, onRevision, onLive });
    void salePanel.load();
    stickers = catalog.stickers
      ? catalog.stickers.map(item => ({ id: item.id, ref: item.definition.ref ?? item.id, name: item.name[currentLocale()] ?? item.id, topics: item.topics ?? [] }))
      : STICKERS.map(item => ({ id: item.id, ref: item.id, name: t('cardStudio.sticker.' + item.id), topics: item.themes ?? [] }));
    // Nhóm sticker giống Studio: tên lấy từ danh mục chủ đề, chỉ giữ nhóm có sticker.
    const used = new Set(stickers.flatMap(item => item.topics));
    topics = (topicCatalog.topics
      ? topicCatalog.topics.map(item => ({ id: item.id, name: item.name[currentLocale()] ?? item.id }))
      : STICKER_THEMES.map(id => ({ id, name: t('cardStudio.theme.' + id) })))
      .filter(item => used.has(item.id))
      .map(item => ({ ...item, count: stickers.filter(sticker => sticker.topics.includes(item.id)).length }));
    if (filter.topic && !topics.some(item => item.id === filter.topic)) filter.topic = '';
    render();
  }

  // Danh sách đợt sale đổi qua khu riêng, không tính là thay đổi chưa lưu của form giá.
  function dirty() { return JSON.stringify({ ...draft, sales: [] }) !== JSON.stringify({ ...view.settings, sales: [] }); }
  function changedTabs() {
    return Object.keys(TAB_FIELDS).filter(name =>
      TAB_FIELDS[name].some(key => JSON.stringify(draft[key]) !== JSON.stringify(view.settings[key])));
  }
  function onRevision(revision) {
    view.revision = revision;
    if (host.querySelector('[data-savebar]')) syncState();
  }
  // Có đợt sale đang chạy: tab Flash Sale mang nhãn "Đang chạy" để thấy ngay từ tab khác.
  function onLive(live) {
    saleLive = live;
    const badge = host.querySelector('[data-sale-live]');
    if (badge) badge.hidden = !live;
  }

  function tabButton(name) {
    const live = name === 'sale' ? `<span class="admin-plan-tabs__live" data-sale-live${saleLive ? '' : ' hidden'}>${text('admin.cardPlan.saleStatus.active')}</span>` : '';
    const unsaved = TAB_FIELDS[name] ? `<span class="admin-plan-tabs__dot" data-tab-dirty hidden><span class="visually-hidden">${text('admin.cardPlan.tabUnsaved')}</span></span>` : '';
    return `<button type="button" role="tab" id="plan-tab-${name}" aria-controls="plan-panel-${name}" aria-selected="${name === tab}"
      tabindex="${name === tab ? 0 : -1}" data-plan-tab="${name}">${text('admin.cardPlan.tab.' + name)}${live}${unsaved}</button>`;
  }
  const tabPanel = name => `role="tabpanel" id="plan-panel-${name}" aria-labelledby="plan-tab-${name}" data-plan-panel="${name}"${name === tab ? '' : ' hidden'}`;

  function render() {
    const locked = new Set(draft.lockedStickers);
    host.innerHTML = `<section class="admin-module admin-card-plan">
      <header class="admin-card-plan__head"><div><h1>${text('admin.cardPlan.title')}</h1><p>${text('admin.cardPlan.lead')}</p></div></header>
      <div class="admin-plan-tabs" role="tablist" aria-label="${e(t('admin.cardPlan.tabs'))}">${TABS.map(tabButton).join('')}</div>
      <form class="admin-card-plan__form" id="admin-plan-form" data-plan-form>
        <div class="admin-card-plan__tab" ${tabPanel('charge')}>
          <section class="admin-card-plan__panel">
            <h2>${icon('crown', 18)} ${text('admin.cardPlan.chargeTitle')}</h2>
            ${statusBanner(view)}
            <label class="admin-switch"><input type="checkbox" name="enabled"${draft.enabled ? ' checked' : ''}>
              <span class="admin-switch__track" aria-hidden="true"></span>
              <span><strong>${text('admin.cardPlan.enabled')}</strong><small>${text('admin.cardPlan.enabledHint')}</small></span></label>
          </section>
          <section class="admin-card-plan__panel" data-charge-pause>${pauseControls(view)}</section>
          <section class="admin-card-plan__panel" data-charge-payment>${paymentPanel(view)}</section>
        </div>
        <div class="admin-card-plan__tab" ${tabPanel('pricing')}>
          <section class="admin-card-plan__panel admin-card-plan__pricing">
            <h2>${icon('receipt', 18)} ${text('admin.cardPlan.pricing')}</h2>
            <div class="admin-card-plan__fields">${priceFields.map(([name, key, min, max, step]) => `<label class="field">
              <span>${text(key)}</span><input type="number" inputmode="numeric" name="${name}" min="${min}" max="${max}" step="${step}" value="${draft[name]}" required></label>`).join('')}</div>
            <div class="admin-card-plan__preview"><p>${text('admin.cardPlan.summary', {
              price: money(draft.basePriceVnd), count: draft.baseRecipients, addon: money(draft.addonPriceVnd),
              addonCount: draft.addonRecipients, free: draft.freeSelfRecipients })}</p>
              <ul data-plan-examples>${examples(draft)}</ul></div>
          </section>
        </div>
        <div class="admin-card-plan__tab" ${tabPanel('locks')}>
          <section class="admin-card-plan__panel">
            <h2>${icon('music', 18)} ${text('admin.cardPlan.music')}</h2>
            <label class="admin-switch"><input type="checkbox" name="lockMusic"${draft.lockMusic ? ' checked' : ''}>
              <span class="admin-switch__track" aria-hidden="true"></span>
              <span><strong>${text('admin.cardPlan.lockMusic')}</strong><small>${text('admin.cardPlan.lockMusicHint')}</small></span></label>
          </section>
          <section class="admin-card-plan__panel">
            <h2>${icon('sparkles', 18)} ${text('admin.cardPlan.effects')} <span class="admin-count" data-count="effects">${draft.lockedEffects.length}/${CARD_PLAN_EFFECTS.length}</span></h2>
            <p>${text('admin.cardPlan.effectsHint')}</p>
            <div class="admin-lock-grid admin-lock-grid--effects">${CARD_PLAN_EFFECTS.map(kind => `<button type="button" class="admin-lock-chip"
              data-lock-effect="${kind}" aria-pressed="${draft.lockedEffects.includes(kind)}">${effectChip(kind, draft.lockedEffects.includes(kind))}</button>`).join('')}</div>
          </section>
          <section class="admin-card-plan__panel">
            <h2>${icon('star', 18)} ${text('admin.cardPlan.stickers')} <span class="admin-count" data-count="stickers">${locked.size}/${stickers.length}</span></h2>
            <p>${text('admin.cardPlan.stickersHint')}</p>
            <div class="admin-lock-tools">
              <label class="field admin-lock-search"><span class="visually-hidden">${text('admin.cardPlan.searchStickers')}</span>
                <input type="search" data-sticker-search value="${e(filter.query)}" placeholder="${e(t('admin.cardPlan.searchStickers'))}"></label>
              <label class="field admin-lock-topic"><span class="visually-hidden">${text('admin.cardPlan.stickerTopic')}</span>
                <select data-sticker-topic><option value="">${text('admin.cardPlan.stickerTopicAll')}</option>${topics.map(item =>
                  `<option value="${e(item.id)}"${item.id === filter.topic ? ' selected' : ''}>${e(item.name)} (${item.count})</option>`).join('')}</select></label>
              <div class="admin-segmented" role="group" aria-label="${e(t('admin.cardPlan.stickerStatus'))}">${STICKER_STATUSES.map(status =>
                `<button type="button" data-sticker-status="${status}" aria-pressed="${filter.status === status}">${text('admin.cardPlan.lockState.' + status)}</button>`).join('')}</div>
            </div>
            <div class="admin-lock-bulk">
              <p class="admin-card-plan__hint" data-sticker-range aria-live="polite"></p>
              <button type="button" class="btn btn--outline" data-sticker-bulk="lock"></button>
              <button type="button" class="btn btn--outline" data-sticker-bulk="unlock"></button>
            </div>
            <div class="admin-lock-grid admin-lock-grid--stickers" data-sticker-grid></div>
            <nav class="admin-pager" data-sticker-pager aria-label="${e(t('admin.planOrders.pages'))}" hidden></nav>
          </section>
        </div>
      </form>
      <div class="admin-card-plan__tab" ${tabPanel('sale')} data-sales-host></div>
      <div class="admin-card-plan__tab" ${tabPanel('grant')}>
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
      </div>
      <div class="admin-card-plan__savebar" data-savebar hidden>
        <span data-dirty></span>
        <button type="button" class="btn btn--outline" data-plan-reset>${text('admin.cardPlan.reset')}</button>
        <button type="submit" form="admin-plan-form" class="btn btn--dark" data-plan-save>${text('admin.cardPlan.save')}</button>
        <p class="admin-card-plan__feedback" role="status" data-plan-feedback></p>
      </div>
    </section>`;
    renderStickers();
    salePanel?.attach(host.querySelector('[data-sales-host]'));
    barObserver?.disconnect();
    barObserver?.observe(host.querySelector('[data-savebar]'));
    syncState();
  }

  function selectTab(name, { focus = false } = {}) {
    if (!TABS.includes(name)) return;
    tab = name;
    for (const button of host.querySelectorAll('[data-plan-tab]')) {
      const selected = button.dataset.planTab === name;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      if (selected && focus) button.focus();
    }
    for (const panel of host.querySelectorAll('[data-plan-panel]')) panel.hidden = panel.dataset.planPanel !== name;
    // Ghi tab vào địa chỉ trang để tải lại hoặc gửi link vẫn mở đúng tab.
    const url = new URL(globalThis.location.href);
    if (name === TABS[0]) url.searchParams.delete('tab'); else url.searchParams.set('tab', name);
    globalThis.history.replaceState(globalThis.history.state, '', url.pathname + url.search + url.hash);
  }

  // Sticker khớp bộ lọc (tìm kiếm, nhóm, trạng thái), chưa chia trang.
  function filteredStickers() {
    const query = fold(filter.query.trim());
    const locked = new Set(draft.lockedStickers);
    return stickers.filter(item => (filter.status === 'all' || locked.has(item.id) === (filter.status === 'locked'))
      && (!filter.topic || item.topics.includes(filter.topic))
      && (!query || fold(item.name).includes(query) || item.id.includes(query)));
  }

  function stickerState(tile, locked) {
    tile.setAttribute('aria-pressed', String(locked));
    tile.querySelector('.admin-lock-sticker__state').textContent = t('admin.cardPlan.lockState.' + (locked ? 'locked' : 'free'));
  }

  // Nút khóa/mở hàng loạt ghi rõ số sticker đang lọc (mọi trang, không chỉ trang đang xem).
  function syncStickerTools(filtered = filteredStickers()) {
    const locked = new Set(draft.lockedStickers);
    const lockedCount = filtered.filter(item => locked.has(item.id)).length;
    const lock = host.querySelector('[data-sticker-bulk="lock"]');
    const unlock = host.querySelector('[data-sticker-bulk="unlock"]');
    if (!lock) return;
    lock.textContent = t('admin.cardPlan.lockFiltered', { count: filtered.length - lockedCount });
    unlock.textContent = t('admin.cardPlan.unlockFiltered', { count: lockedCount });
    lock.disabled = lockedCount === filtered.length;
    unlock.disabled = lockedCount === 0;
  }

  function renderStickers() {
    const grid = host.querySelector('[data-sticker-grid]');
    if (!grid) return;
    const locked = new Set(draft.lockedStickers);
    const filtered = filteredStickers();
    const pages = Math.max(1, Math.ceil(filtered.length / STICKER_PAGE));
    filter.page = Math.min(Math.max(1, filter.page), pages);
    const first = (filter.page - 1) * STICKER_PAGE;
    const visible = filtered.slice(first, first + STICKER_PAGE);
    host.querySelector('[data-sticker-range]').textContent = filtered.length
      ? t('admin.cardPlan.stickerRange', { from: first + 1, to: first + visible.length, total: filtered.length }) : '';
    const pager = host.querySelector('[data-sticker-pager]');
    pager.hidden = pages <= 1;
    pager.innerHTML = pages > 1 ? `<button type="button" class="btn btn--outline" data-sticker-page="${filter.page - 1}" data-sticker-dir="prev"${filter.page <= 1 ? ' disabled' : ''}>${text('admin.featured.previous')}</button>
      <span>${text('admin.planOrders.page', { page: filter.page, total: pages })}</span>
      <button type="button" class="btn btn--outline" data-sticker-page="${filter.page + 1}" data-sticker-dir="next"${filter.page >= pages ? ' disabled' : ''}>${text('admin.featured.next')}</button>` : '';
    syncStickerTools(filtered);
    grid.replaceChildren(...visible.map(item => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'admin-lock-sticker';
      tile.dataset.lockSticker = item.id;
      const art = document.createElement('span');
      art.className = 'admin-lock-sticker__art';
      const name = document.createElement('span');
      name.className = 'admin-lock-sticker__name';
      name.textContent = item.name;
      const state = document.createElement('span');
      state.className = 'admin-lock-sticker__state';
      tile.title = item.name;
      tile.append(art, name, state);
      tile.insertAdjacentHTML('beforeend', `<span class="admin-lock-sticker__badge">${icon('lock', 12)}</span>`);
      stickerState(tile, locked.has(item.id));
      return tile;
    }));
    if (!visible.length) grid.innerHTML = `<p class="admin-lock-empty">${text('admin.cardPlan.noStickers')}</p>`;
    // Ảnh sticker dựng bằng bộ render của Studio, tải sau để trang mở nhanh; chỉ vẽ trang đang xem.
    void loadStickerRenderer().then(({ renderSticker }) => {
      for (const tile of grid.querySelectorAll('[data-lock-sticker]')) {
        const item = stickers.find(entry => entry.id === tile.dataset.lockSticker);
        const art = item && renderSticker(item.ref, {});
        if (art) tile.querySelector('.admin-lock-sticker__art').replaceChildren(art);
      }
    }).catch(() => {});
    return visible;
  }

  // Thanh Lưu chỉ hiện khi có thay đổi chưa lưu (hoặc vài giây sau khi vừa lưu), kèm tên các tab có thay đổi.
  function syncState() {
    const bar = host.querySelector('[data-savebar]');
    if (!bar) return;
    const changed = dirty();
    const tabs = changedTabs();
    bar.hidden = !changed && !notice;
    bar.classList.toggle('is-dirty', changed);
    bar.querySelector('[data-dirty]').textContent = !changed ? t('admin.cardPlan.saved', { revision: view.revision })
      : tabs.length ? t('admin.cardPlan.unsavedIn', { sections: tabs.map(name => t('admin.cardPlan.tab.' + name)).join(', ') })
        : t('admin.cardPlan.unsaved');
    bar.querySelector('[data-plan-save]').disabled = !changed;
    bar.querySelector('[data-plan-reset]').disabled = !changed;
    if (notice) bar.querySelector('[data-plan-feedback]').textContent = notice;
    for (const dot of host.querySelectorAll('[data-tab-dirty]')) dot.hidden = !tabs.includes(dot.closest('[data-plan-tab]').dataset.planTab);
    const effects = host.querySelector('[data-count="effects"]');
    if (effects) effects.textContent = `${draft.lockedEffects.length}/${CARD_PLAN_EFFECTS.length}`;
    const stickerCount = host.querySelector('[data-count="stickers"]');
    if (stickerCount) stickerCount.textContent = `${draft.lockedStickers.length}/${stickers.length}`;
  }

  function clearNotice() {
    if (!notice) return;
    notice = '';
    clearTimeout(noticeTimer);
    const feedback = host.querySelector('[data-plan-feedback]');
    if (feedback) feedback.textContent = '';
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
      filter.page = 1;
      renderStickers();
      return;
    }
    if (!view || !target.form?.matches('[data-plan-form]')) return;
    clearNotice();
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
    if (!event.target.matches('[data-sticker-topic]')) return;
    filter.topic = event.target.value;
    filter.page = 1;
    renderStickers();
  }, { signal });

  host.addEventListener('keydown', event => {
    const current = event.target.closest?.('[data-plan-tab]');
    if (!current) return;
    const index = TABS.indexOf(current.dataset.planTab);
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(TABS[(next + TABS.length) % TABS.length], { focus: true });
  }, { signal });

  async function changePurchases(button) {
    if (button.disabled) return;
    button.disabled = true;
    const pausing = !view.purchasePaused;
    const confirmed = await confirmDialog({ title: t(pausing ? 'admin.confirm.pauseTitle' : 'admin.confirm.resumeTitle'),
      lead: t(pausing ? 'admin.confirm.pauseLead' : 'admin.confirm.resumeLead'), tone: pausing ? 'danger' : 'default',
      iconName: pausing ? 'clock' : 'check-circle', confirmLabel: t(pausing ? 'admin.cardPlan.pause' : 'admin.cardPlan.resume') });
    if (!confirmed || signal.aborted) {
      button.disabled = false;
      return;
    }
    try {
      const response = await api.post('/designs/admin/card-plan/purchases',
        { paused: pausing, expectedPauseId: view.pauseId }, { signal });
      notifyPlanChange();
      Object.assign(view, { purchasePaused: response.purchasePaused, pauseId: response.pauseId, payment: response.payment });
      host.querySelector('[data-charge-status]').outerHTML = statusBanner(view);
      host.querySelector('[data-charge-pause]').innerHTML = pauseControls(view);
      host.querySelector('[data-charge-payment]').innerHTML = paymentPanel(view);
      host.querySelector('[data-change-purchases]')?.focus();
    } catch (error) {
      if (!signal.aborted) host.querySelector('[data-purchase-feedback]').textContent = error.message;
      button.disabled = false;
    }
  }

  host.addEventListener('click', async event => {
    const tabButtonNode = event.target.closest('[data-plan-tab]');
    if (tabButtonNode) {
      selectTab(tabButtonNode.dataset.planTab);
      return;
    }
    const purchaseButton = event.target.closest('[data-change-purchases]');
    if (purchaseButton) {
      void changePurchases(purchaseButton);
      return;
    }
    const status = event.target.closest('[data-sticker-status]');
    if (status) {
      filter.status = status.dataset.stickerStatus;
      filter.page = 1;
      for (const button of host.querySelectorAll('[data-sticker-status]')) button.setAttribute('aria-pressed', String(button === status));
      renderStickers();
      return;
    }
    const pageButton = event.target.closest('[data-sticker-page]');
    if (pageButton) {
      filter.page = Number(pageButton.dataset.stickerPage);
      renderStickers();
      // Sang trang: đưa đầu lưới sticker vào khung nhìn để không phải cuộn ngược lên.
      host.querySelector('[data-sticker-range]')?.scrollIntoView({ block: 'nearest' });
      // Nút vừa bấm được vẽ lại: giữ tiêu điểm ở nút cùng chiều, hết trang thì sang nút còn lại.
      const dir = pageButton.dataset.stickerDir;
      const next = host.querySelector(`[data-sticker-dir="${dir}"]:not(:disabled)`)
        ?? host.querySelector(`[data-sticker-dir="${dir === 'next' ? 'prev' : 'next'}"]`);
      next?.focus({ preventScroll: true });
      return;
    }
    const effect = event.target.closest('[data-lock-effect]');
    const sticker = event.target.closest('[data-lock-sticker]');
    const bulk = event.target.closest('[data-sticker-bulk]');
    const copy = event.target.closest('[data-copy]');
    if (effect) {
      toggleList('lockedEffects', effect.dataset.lockEffect);
      const locked = draft.lockedEffects.includes(effect.dataset.lockEffect);
      effect.setAttribute('aria-pressed', String(locked));
      effect.innerHTML = effectChip(effect.dataset.lockEffect, locked);
    } else if (sticker) {
      toggleList('lockedStickers', sticker.dataset.lockSticker);
      stickerState(sticker, draft.lockedStickers.includes(sticker.dataset.lockSticker));
      // Đang lọc theo trạng thái thì sticker vừa đổi rời khỏi danh sách; vẽ lại trang hiện tại.
      if (filter.status !== 'all') renderStickers(); else syncStickerTools();
    } else if (bulk) {
      for (const item of filteredStickers()) toggleList('lockedStickers', item.id, bulk.dataset.stickerBulk === 'lock');
      renderStickers();
    } else if (event.target.closest('[data-plan-reset]')) {
      draft = structuredClone(view.settings);
      render();
      return;
    } else if (copy) {
      try { await navigator.clipboard.writeText(copy.dataset.copy); copy.classList.add('is-done'); } catch { /* Trình duyệt chặn clipboard. */ }
      return;
    } else return;
    clearNotice();
    syncState();
  }, { signal });

  host.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    if (form.matches('[data-plan-form]')) {
      const feedback = host.querySelector('[data-plan-feedback]');
      // Ô sai nằm ở tab đang ẩn: mở tab đó trước để trình duyệt chỉ đúng ô cần sửa.
      const invalid = form.querySelector(':invalid');
      if (invalid) selectTab(invalid.closest('[data-plan-panel]')?.dataset.planPanel);
      if (!form.reportValidity()) return;
      const button = host.querySelector('[data-plan-save]');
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
        notice = t('admin.cardPlan.savedNow');
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => {
          notice = '';
          syncState();
        }, 5000);
        render();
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

  // Rời trang khi còn thay đổi chưa lưu (form cài đặt hoặc đợt sale đang soạn): hỏi trước.
  const unsaved = () => Boolean(view && draft && dirty()) || Boolean(salePanel?.dirty());
  globalThis.addEventListener('beforeunload', event => {
    if (unsaved()) { event.preventDefault(); event.returnValue = true; }
  }, { signal });
  return { beforeLeave: () => !unsaved() || globalThis.confirm(t(salePanel?.dirty() ? 'admin.sale.discard' : 'admin.cardPlan.discard')), ready: load().catch(error => {
    if (!signal.aborted) host.innerHTML = `<section class="admin-module"><h1>${text('admin.cardPlan.title')}</h1><p role="alert">${e(error.message)}</p></section>`;
  }), dispose: () => life.abort() };
}
