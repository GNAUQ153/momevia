import { bindEffectPreview, effectThumb } from './effect-preview.js';
import { creatorCopy as c } from './copy.js';
import { currentLocale, formatCurrency, onLocaleChange } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { avatarImages } from './avatar.js';
import { node, trapDialog } from '../../ui/editor-dom.js';

const label = (vi, en) => currentLocale() === 'en' ? en : vi;
const statuses = {
  pending: ['Đang duyệt', 'In review'], approved: ['Đã duyệt', 'Approved'], published: ['Đã công bố', 'Published'],
  rejected: ['Từ chối', 'Rejected'], changes: ['Cần chỉnh sửa', 'Changes requested'], hidden: ['Đã ẩn', 'Hidden'],
  draft: ['Bản nháp', 'Draft'],
};
const actions = {
  submit: ['Gửi duyệt bản đã lưu', 'Submit saved version'], publish: ['Chia sẻ miễn phí', 'Publish for free'],
  hide: ['Ngừng phân phối', 'Stop distribution'], approve: ['Duyệt', 'Approve'], changes: ['Yêu cầu sửa', 'Request changes'],
  reject: ['Từ chối', 'Reject'], dismiss: ['Đóng báo cáo', 'Dismiss report'],
};
const failure = error => error.code?.startsWith('CREATOR_MISSING_')
  ? label('Bổ sung khung ảnh và các ô chữ liên kết với những trường đã chọn trong Card Studio, rồi lưu lại tác phẩm.', 'Add a photo frame and text linked to the selected fields in Card Studio, then save the work again.')
  : error.status === 409
  ? label('Phiên bản đã thay đổi. Hãy tải lại để đối chiếu.', 'This version changed. Reload to compare.')
  : error.status === 403 ? label('Kiểm tra trạng thái duyệt hồ sơ và quyền tác giả.', 'Check profile approval and authorship.')
    : label('Chưa lưu được. Vui lòng thử lại.', 'Could not save. Please try again.');
const button = action => `<button type="button" class="btn btn--outline" data-work="publication" data-publish="${action}">${label(...actions[action])}</button>`;
const artworkUrl = id => `/api/designs/creator/artwork/${encodeURIComponent(id)}`;

export async function openCreatorIntent({ trigger, signal, access, proceed, preview, sale = false, onFree, privateAction }) {
  if (signal?.aborted) return;
  const { promise, resolve } = Promise.withResolvers();
  const dialog = node('dialog', { class: 'confirm-dialog creator-page', 'aria-labelledby': 'creator-intent-title' });
  const title = node('h2', { id: 'creator-intent-title' }, c('shareIntentTitle'));
  const lead = node('p', { class: 'confirm-dialog__lead', role: 'status' }, c('worksLoading'));
  const actions = node('div', { class: 'confirm-dialog__actions' });
  const more = node('span');
  dialog.append(node('div', { class: 'confirm-dialog__body' }, title,
    preview ? node('img', { class: 'creator-intent-preview', src: preview, alt: '' }) : null, lead, more, actions));
  const stay = node('button', { type: 'button', class: 'btn btn--outline' }, c('keepPrivate'));
  actions.append(stay);
  document.body.append(dialog);
  let next;
  const lifetime = new AbortController();
  let timer;
  const close = trapDialog(dialog, () => { clearInterval(timer); resolve(next); }, { signal, lifetime });
  stay.addEventListener('click', close);
  function control(copy, action) {
    const button = node('button', { type: 'button', class: 'btn btn--dark', 'data-creator-intent': copy }, c(copy));
    button.addEventListener('click', action);
    actions.append(button);
    return button;
  }
  function link(copy, href) {
    const link = node('a', { href, class: 'btn btn--dark', target: '_blank', rel: 'noopener' }, c(copy));
    actions.append(link);
  }
  if (privateAction) actions.prepend(node('a', { href: privateAction.href, class: 'btn btn--outline', download: '' }, c(privateAction.copy)));
  const persistent = [...actions.children];
  let loading = false;
  async function load(refresh = false) {
    if (!dialog.open || loading || (refresh && document.hidden)) return;
    loading = true;
    if (!refresh) lead.textContent = c('worksLoading');
    try {
      const record = await access({ signal: lifetime.signal });
      if (!dialog.open) return;
      actions.replaceChildren(...persistent);
      more.textContent = '';
      const profile = record.profile;
      if (record.flags.accepting === false || (profile ? record.flags.publicationIntake === false : record.flags.profileIntake === false))
        lead.textContent = c('intakePaused');
      else if (!record.flags.profiles) lead.textContent = c('shareIntentUnavailable');
      else if (!profile) {
        lead.textContent = c('shareIntentJoin');
        link('shareIntentRegister', '/studio/creator');
      } else if (profile.status !== 'active') {
        lead.textContent = c(profile.status === 'pending' ? 'shareIntentPending'
          : profile.status === 'changes' ? 'shareIntentChanges' : 'shareIntentSuspended');
        more.textContent = profile.reason ?? '';
        link(profile.status === 'changes' ? 'edit' : 'title', '/studio/creator');
        if (profile.status === 'suspended') link('shareIntentSupport', '/support');
      } else if (sale && (!record.flags.sales || !record.flags.paymentReady || record.flags.feeBps === null)) {
        lead.textContent = c('communityUnavailable');
        if (onFree) control('priceContinue', () => { next = onFree; close(); });
      } else if (sale && !record.canSell) {
        title.textContent = c('priceTitle');
        lead.textContent = [c('priceLead'), c('priceProfit') + '.', c('priceNote')].join(' ');
        if (record.expiresAt) more.textContent = new Date(record.expiresAt).toLocaleDateString(currentLocale());
        if (record.flags.subscription) {
          control('membership', () => {
            next = async () => {
              const { openMembership } = await import('./membership.js');
              if (!signal?.aborted) openMembership(trigger, { api: sale.api, signal });
            };
            close();
          });
        }
        if (onFree) control('priceContinue', () => { next = onFree; close(); });
      } else if (record.canPublish && proceed) {
        if (refresh) {
          lead.textContent = c('shareIntentReady');
          control(sale ? 'sellInBundle' : 'shareIntentContinue', () => { next = proceed; close(); });
        } else {
          next = proceed;
          close();
        }
      } else {
        lead.textContent = c('shareIntentUnavailable');
        link('title', '/studio/creator');
      }
    } catch {
      if (!refresh && dialog.open) {
        actions.replaceChildren(...persistent);
        lead.textContent = c('shareIntentError');
        control('retry', () => void load());
      }
    } finally { loading = false; }
  }
  timer = setInterval(() => { if (!actions.contains(document.activeElement)) void load(true); }, 12000);
  window.addEventListener('focus', () => void load(true), { signal: lifetime.signal });
  void load();
  const confirmed = await promise;
  if (!signal?.aborted) await confirmed?.();
}

function pinnedArtwork(ids, effect, showEmpty = false) {
  if (!ids?.length) return showEmpty ? `<p class="creator-help">${c('artworkNone')}</p>` : '';
  return `<section class="creator-pinned-artwork" data-pinned-artwork>
    <h4>${c('artworkPinned')} (${ids.length})</h4>
    <div class="creator-pinned-artwork__images">${ids.map((id, index) => effectThumb(id === effect?.assetId ? effect : null, `<img class="creator-artwork-image" src="${artworkUrl(id)}"
      alt="${c('artworkImage')} ${index + 1}" data-artwork-id="${e(id)}" loading="lazy" decoding="async">`)).join('')}</div>
  </section>`;
}

export function publicationPanel(work, { accepting = true, sales = false } = {}) {
  if (!work) return '';
  return `<section class="creator-panel" data-publish-panel>
    <h2>${e(work.title)} · ${label(...(statuses[work.status] || statuses.draft))}</h2>
    ${work.priceVnd ? `<p>${label('Giá bán', 'Sale price')} · ${e(formatCurrency(work.priceVnd))}</p>` : ''}
    <p>${label('Bản đã lưu', 'Saved version')} ${work.revision} · ${work.saves || 0} ${label('lượt lưu','saves')} · ${work.uses || 0} ${label('lượt dùng','uses')}</p>
    ${work.reason ? `<p>${e(work.reason)}</p>` : ''}
    <img width="216" height="270" src="/api/designs/creator/works/${e(work.id)}/cover?revision=${work.revision}" alt="${label('Bìa minh họa', 'Illustrative cover')}">
    <p>${c('artworkPreviewHelp')}</p>
    ${pinnedArtwork(work.artworkIds, work.effect, true)}
    <div class="creator-actions">
      ${accepting && work.status === 'draft' ? button('submit') : ''}
      ${accepting && ['approved','hidden'].includes(work.status) ? (work.priceVnd
        ? sales ? `<button type="button" class="btn btn--outline" data-work="publication" data-publish="publish">${label('Công bố mẫu có phí', 'Publish paid template')}</button>` : ''
        : button('publish')) : ''}
      ${work.publishedVersionId ? button('hide') : ''}
    </div><p role="alert"></p></section>`;
}

export async function publishAction(trigger, work, api, signal) {
  const action = trigger.dataset.publish;
  const input = { expectedRevision: work.revision };
  if (action === 'submit') input.confirmed = true;
  if (action === 'publish') input.versionId = work.versionId;
  trigger.disabled = true;
  try {
    const result = await api.post('/designs/creator/works/' + work.id + '/' + action, input, { signal });
    return { ...work, ...result.work };
  } catch (error) {
    if (!signal.aborted) trigger.closest('[data-publish-panel]').querySelector('[role=alert]').textContent = failure(error);
  } finally { trigger.disabled = false; }
}

function item(row, kind) {
  const report = kind === 'reports';
  const sticker = kind === 'stickers';
  const artwork = kind === 'artwork';
  const options = sticker && row.status === 'approved' ? ['hide'] : report ? ['dismiss', 'hide'] : ['approve','changes','reject'];
  const versionId = report ? row.versionId : row.id;
  const info = [row.topic, row.style, row.collection, row.mode === 'invitation'
    ? label('Thiệp mời','Invitation') : row.mode ? label('Thiệp chúc','Greeting') : null].filter(Boolean);
  const reason = label('Lý do quyết định', 'Decision reason');
  const src = artwork ? artworkUrl(row.id) : `/api/designs/admin/community/${sticker ? 'stickers/' + encodeURIComponent(versionId) : 'reviews/' + encodeURIComponent(versionId) + '/cover'}`;
  return `<article class="creator-queue-row${sticker ? ' creator-queue-sticker' : ''}">
    ${effectThumb(artwork && row.effect, `<img src="${src}" loading="lazy" alt="${artwork ? c('artworkImage') : label('Bìa bản gửi','Submitted cover')}">`)}
    <div class="creator-queue-caption">
      <h3>${artwork ? c('artworkReview') : e(report ? row.reason : row.title)}</h3>
      ${report ? '' : artwork ? `<p>@${e(row.handle)} · ${c('artworkReviewScope')}</p>`
        : `<p>@${e(row.handle)}${info.length ? ' · ' + info.map(e).join(' · ') : ''} · ${row.priceVnd ? e(row.priceVnd) + ' VND' : label('Miễn phí','Free')}</p>`}
      <span class="creator-help" title="${e(versionId)}">${c('revision')} ${e(versionId.slice(0,8))}</span>
    </div>
    <form data-queue="${kind}" data-id="${e(row.id)}" data-revision="${row.revision}">
      <label class="creator-field"><span class="visually-hidden">${reason}</span>
        <textarea name="reason" rows="1" placeholder="${reason}" maxlength="300" required></textarea>
      </label>
      <div class="creator-actions">${options.map(key => `<button class="btn ${key === 'approve' ? 'btn--dark' : 'btn--outline'}" type="submit" value="${key}">${label(...actions[key])}</button>`).join('')}</div>
      <p role="alert"></p>
    </form>${kind === 'reviews' ? pinnedArtwork(row.artworkIds, row.effect) : ''}</article>`;
}

const historyGroups = {
  all: { title: ['Tất cả', 'All'], types: [] },
  profiles: { title: ['Hồ sơ', 'Profiles'], types: ['profile'] },
  works: { title: ['Tác phẩm và báo cáo', 'Works and reports'], types: ['version', 'report'] },
  media: { title: ['Ảnh và sticker', 'Images and stickers'], types: ['artwork', 'sticker'] },
  selling: { title: ['Quyền bán', 'Selling access'], types: ['seller', 'subscription', 'price'] },
  finance: { title: ['Đối soát', 'Finances'], types: ['purchase', 'cost', 'license', 'ledger', 'reconciliation'] },
};

function historyImage(entry, profiles) {
  const { kind, id, title } = entry.preview ?? {};
  const pathId = id && encodeURIComponent(id);
  if (kind === 'cover' && pathId)
    return { url: `/api/designs/admin/community/reviews/${pathId}/cover`, title };
  if (kind === 'sticker' && pathId)
    return { url: `/api/designs/admin/community/stickers/${pathId}`, title };
  if (kind === 'artwork' && pathId) return { url: artworkUrl(id), title: c('artworkImage') };
  if (entry.type === 'profile') {
    const profile = profiles.get(entry.userId);
    const photo = /^photo:([a-f0-9-]{36})$/i.exec(profile?.avatar);
    const url = photo ? '/api/designs/creator/avatars/' + photo[1]
      : Object.hasOwn(avatarImages, profile?.avatar) ? avatarImages[profile.avatar] : '';
    if (url) return { url, title: profile.name, alt: label('Ảnh đại diện hiện tại', 'Current profile picture') };
  }
  return null;
}

function historyEntry(entry, profiles) {
  const date = new Date(entry.at || entry.createdAt);
  const time = Number.isFinite(date.getTime()) ? date.toLocaleString(currentLocale(), {
    hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
  }) : '';
  const kind = {
    profile: c('adminProfiles'), sticker: 'Sticker', artwork: c('artworkReview'), version: label('Tác phẩm', 'Work'), seller: c('adminSelling'),
    report: label('Báo cáo','Report'), subscription: label('Đăng ký năm','Annual plan'),
    price: label('Giá bán','Sale price'), cost: label('Chi phí','Cost'), license: label('Quyền dùng mẫu','License'),
    ledger: c('adminFinance'), purchase: label('Đơn mẫu','Order'), reconciliation: label('Tra soát','Review'),
    settings: label('Tiếp nhận Creator', 'Creator intake'),
  }[entry.type] || entry.type;
  const key = entry.decision || entry.action;
  const decisions = {
    ...actions, submit: ['Gửi duyệt', 'Submit for review'], quota_denied: ['Hết dung lượng', 'Storage quota exceeded'],
    suspend: ['Tạm ngưng', 'Suspend'], restore: ['Chờ duyệt lại', 'Review again'],
    enable: ['Mở tiếp nhận', 'Open intake'], pause: ['Tạm dừng tiếp nhận', 'Pause intake'],
    paid: ['Đã thanh toán', 'Paid'], created: ['Đã tạo', 'Created'], failed: ['Thất bại', 'Failed'],
    seller_suspended: ['Tạm ngưng bán', 'Selling suspended'], review: ['Cần tra soát', 'Needs review'],
    reserved: ['Giữ chỗ', 'Reserved'], issued: ['Đã cấp', 'Granted'], correct: ['Điều chỉnh', 'Adjusted'],
    sale: ['Bán mẫu', 'Sale'], refund: ['Hoàn tiền', 'Refund'], adjustment: ['Điều chỉnh', 'Adjustment'],
    release: ['Khả dụng', 'Released'], hold: ['Tạm giữ', 'Held'], unknown: ['Chưa xác định', 'Unknown'],
    confirmed_unpaid: ['Chưa thanh toán', 'Unpaid'], refund_uncredited: ['Hoàn khoản chưa ghi sổ', 'Uncredited refund'],
  };
  const decision = Object.hasOwn(decisions, key) ? label(...decisions[key]) : key;
  const detail = entry.type === 'price' ? formatCurrency(entry.before) + ' → ' + formatCurrency(entry.after) : entry.reason;
  const preview = historyImage(entry, profiles);
  const summary = [kind, decision].filter(Boolean).join(' · ');
  const alt = preview?.alt ?? label('Mở ảnh xem trước', 'Open preview image');
  return `<li data-log-type="${e(entry.type)}">
    <div class="creator-history__text">
      <time>${e(time)}</time><strong>${e(summary)}</strong>
      ${preview?.title ? `<span class="creator-history__subject">${e(preview.title)}</span>` : ''}
      ${detail ? `<span>${e(detail)}</span>` : ''}
    </div>
    ${entry.preview?.effect && preview ? effectThumb(entry.preview.effect, `<img alt="" src="${e(preview.url)}" loading="lazy">`, 'creator-history__preview')
      : preview ? `<a class="creator-history__preview" href="${e(preview.url)}" target="_blank" rel="noopener"
      aria-label="${e(alt + ' · ' + (preview.title || summary))}">
      <img src="${e(preview.url)}" width="54" height="54" alt="" loading="lazy" decoding="async">
    </a>` : ''}
  </li>`;
}

function renderHistory(host, audit, profiles, view) {
  const size = 8;
  const group = historyGroups[view.group];
  const matching = view.group === 'all' ? audit : audit.filter(entry => group.types.includes(entry.type));
  const pages = Math.ceil(matching.length / size);
  const index = view.page = Math.min(Math.max(0, pages - 1), Math.max(0, view.page));
  const rows = matching.slice(index * size, (index + 1) * size);
  host.innerHTML = `<div class="creator-history-heading">
    <h2>${label('Nhật ký gần đây','Recent activity')}</h2>
    ${pages > 1 ? `<div class="creator-actions">
      <button type="button" data-log-step="-1" aria-label="${c('communityPrevious')}"${!index ? ' disabled' : ''}>‹</button>
      <span>${index + 1} / ${pages}</span>
      <button type="button" data-log-step="1" aria-label="${c('communityNext')}"${index + 1 >= pages ? ' disabled' : ''}>›</button>
    </div>` : ''}
  </div>
  <div class="creator-history-filters" role="group" aria-label="${label('Lọc nhật ký', 'Filter activity')}">
    ${Object.entries(historyGroups).map(([key, { title }]) => `<button type="button" data-log-filter="${key}"
        aria-pressed="${view.group === key}">${label(...title)}</button>`).join('')}
  </div>
  ${rows.length ? `<ol class="creator-history" aria-live="polite">${rows.map(entry => historyEntry(entry, profiles)).join('')}</ol>`
    : `<p class="creator-help" role="status">${view.group === 'all' ? label('Chưa có hoạt động.', 'No activity yet.')
      : label('Chưa có hoạt động trong nhóm này.', 'No activity in this group.')}</p>`}`;
  for (const img of host.querySelectorAll('.creator-history__preview img')) {
    const preview = img.closest('.creator-history__preview');
    img.addEventListener('error', () => { preview.hidden = true; }, { once: true });
    if (img.complete && !img.naturalWidth) preview.hidden = true;
  }
  host.onclick = event => {
    const filter = event.target.closest('[data-log-filter]')?.dataset.logFilter;
    const step = event.target.closest('[data-log-step]')?.dataset.logStep;
    if (filter) {
      if (view.group === filter) return;
      Object.assign(view, { group: filter, page: 0 });
    } else if (step) view.page += Number(step);
    else return;
    renderHistory(host, audit, profiles, view);
    const next = filter ? host.querySelector(`[data-log-filter="${filter}"]`)
      : host.querySelector(`[data-log-step="${step}"]:enabled`) || host.querySelector('[data-log-step]:enabled');
    next?.focus({ preventScroll: true });
  };
}

export async function mountQueue(host, api, signal, counts) {
  if (signal.aborted) return;
  host.className = 'creator-page creator-reviews';
  bindEffectPreview(host, signal);
  const drafts = new Map();
  const history = { group: 'all', page: 0 };
  const draftKey = form => [form.dataset.queue, form.dataset.id, form.dataset.revision].join(':');
  let loading = false;
  let saving = false;
  async function load() {
    if (loading || saving || signal.aborted) return;
    loading = true;
    host.innerHTML = `<p role="status">${label('Đang tải…','Loading…')}</p>`;
    try {
      const { profiles, versions, stickers, reports, artwork = [], audit } = await api.get('/designs/admin/community/reviews', { signal });
      if (signal.aborted) return;
      const pending = stickers.filter(s => s.status === 'pending');
      const shared = stickers.filter(s => s.status === 'approved');
      const pendingArtwork = artwork.filter(image => image.status === 'pending');
      const total = versions.length + reports.length + pending.length + pendingArtwork.length;
      counts({ profiles: profiles.filter(p => p.status === 'pending').length, works: total });
      host.innerHTML = `<section class="creator-queue-group">
        <h2>${label('Chờ xử lý','Pending review')} (${total})</h2>
        ${total ? `<div class="creator-queue-list">${reports.map(row => item(row, 'reports')).join('')}${versions.map(row => item(row, 'reviews')).join('')}
          ${pendingArtwork.map(row => item(row, 'artwork')).join('')}${pending.map(row => item(row, 'stickers')).join('')}</div>`
          : `<p class="creator-help">${c('queueEmpty')}</p>`}
        </section>
        ${shared.length ? `<section class="creator-queue-group"><h2>${label('Sticker đã duyệt','Approved stickers')} (${shared.length})</h2>
          <div class="creator-queue-list">${shared.map(row => item(row, 'stickers')).join('')}</div></section>` : ''}
        <section class="creator-queue-group" data-history></section>`;
      renderHistory(host.querySelector('[data-history]'), audit.slice().reverse(), new Map(profiles.map(profile => [profile.userId, profile])), history);
      for (const form of host.querySelectorAll('[data-queue]')) form.elements.reason.value = drafts.get(draftKey(form)) ?? '';
    } catch {
      if (!signal.aborted) host.innerHTML = `<p role="alert" class="creator-feedback">${c('adminError')}</p>`;
    } finally {
      loading = false;
    }
  }
  host.addEventListener('input', event => {
    const form = event.target.form;
    if (form?.matches('[data-queue]')) drafts.set(draftKey(form), form.elements.reason.value);
  }, { signal });
  host.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || loading) return;
    saving = true;
    const form = event.target;
    const { queue, id, revision } = form.dataset;
    const path = '/designs/admin/community/' + queue + '/' + encodeURIComponent(id) + (queue === 'reviews' ? '/decision' : '');
    const buttons = host.querySelectorAll('form button');
    buttons.forEach(b => b.disabled = true);
    try {
      await api.post(path, { decision: event.submitter.value, expectedRevision: Number(revision), reason: form.elements.reason.value.trim() }, { signal });
      drafts.delete(draftKey(form));
      saving = false;
      if (!signal.aborted) await load();
    } catch (error) {
      if (!signal.aborted) form.querySelector('[role=alert]').textContent = failure(error);
      saving = false;
      buttons.forEach(b => b.disabled = false);
    }
  }, { signal });
  const off = onLocaleChange(() => { if (!host.hidden) void load(); });
  signal.addEventListener('abort', off, { once: true });
  await load();
  return load;
}
