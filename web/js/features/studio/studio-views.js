import { attr, text } from '../../core/i18n.js';
import { escapeHtml as e } from '../../core/api.js';
import { icon } from '../../ui/icons.js';

function art(symbol) {
  return `<span class="studio-row__art" aria-hidden="true">${icon(symbol, 22)}</span>`;
}

// Menu "Thao tác khác": nút ba chấm mở bảng nổi (không đẩy chiều cao thẻ). Nhận một hoặc nhiều nhóm mục,
// các nhóm khác rỗng được ngăn bằng một đường kẻ mảnh. Đóng/mở và đóng khi bấm ra ngoài do studio-space.js lo.
function moreActions(...groups) {
  const filled = groups.filter(Boolean);
  if (!filled.length) return '';
  return `<details class="studio-row__more">
    <summary ${attr('title', 'studio.space.actions.more')}>${icon('more', 20)}<span class="visually-hidden">${text('studio.space.actions.more')}</span></summary>
    <div class="studio-row__options">${filled.join('<span class="studio-row__divider" aria-hidden="true"></span>')}</div>
  </details>`;
}

function emptyState(symbol, title, hint, action = '') {
  return `<div class="studio-empty">
    ${art(symbol)}
    <div><strong>${text(title)}</strong>${hint ? `<p>${text(hint)}</p>` : ''}</div>
    ${action}
  </div>`;
}

// Tiêu đề một nhóm: tên + số mục; nút "Xem tất cả" để mở riêng nhóm đó khi đang ở chế độ Tất cả (studio-space.js điền số và ẩn/hiện).
function sectionHeading(id, key) {
  return `<div class="dashboard-heading studio-space__heading">
    <h2 id="sender-${id}-heading">${text(key)}</h2>
    <span class="studio-space__heading-count" data-studio-section-count hidden></span>
    <button type="button" class="studio-space__see-all" data-studio-show="${id}" hidden>${text('studio.space.seeAll')} ${icon('arrow', 16)}</button>
  </div>`;
}

// Nhóm trạng thái người mua lọc được ở danh sách đơn; khớp STUDIO_ORDER_STATUSES phía máy chủ.
export const STUDIO_PLAN_FILTERS = Object.freeze(['pending', 'paid', 'review', 'closed_unpaid', 'refunded']);

// Thanh lọc đơn: chỉ hiện khi xem riêng nhóm Đơn Gói thiệp (CSS ẩn ở chế độ Tất cả); studio-space.js giữ trạng thái chọn.
function planTools() {
  const chips = ['', ...STUDIO_PLAN_FILTERS].map(status => `<button type="button" class="studio-chip" data-plan-status="${status}" aria-pressed="${!status}">
      ${text(status ? 'studio.plans.status.' + status : 'studio.plans.filter.all')}</button>`).join('');
  return `<div class="studio-plan-tools" data-plan-tools>
    <div class="studio-plan-tools__chips" role="group" ${attr('aria-label', 'studio.plans.filter.label')}>${chips}</div>
    <label class="studio-plan-tools__sort">
      <span class="visually-hidden">${text('studio.plans.sort.label')}</span>
      <select data-plan-sort>
        <option value="newest">${text('studio.plans.sort.newest')}</option>
        <option value="oldest">${text('studio.plans.sort.oldest')}</option>
      </select>
    </label>
  </div>`;
}

export function createStudioViews({ state, ownerGiftActions = () => '', ownerEventDetails = () => '' }) {
  // Mobile actions keep their accessible labels even when only the icon is visible.
  const action = (tag, attrs, symbol, key) => `<${tag} class="btn btn--outline studio-space__action" ${attrs} ${attr('title', key)}>${icon(symbol, 18)}<span class="studio-space__action-label">${text(key)}</span></${tag}>`;
  function studioCreatorActions(creatorEnabled, simulation, { join, library }) {
    return `${simulation ? action('a', 'href="/studio/creator/statement" data-link', 'receipt', 'creator.statement') : ''}
        ${library ? action('button', 'type="button" data-studio-library', 'image', 'creator.library') : ''}
        ${creatorEnabled ? action('a', 'href="/studio/creator" data-link', 'user', join ? 'creator.join' : 'creator.entry') : ''}`;
  }

  function dashboard(creatorEnabled = false, simulation = false, { join = false, library = false, sale = false } = {}) {
    // Dải sale nằm trong khung nội dung, cùng bề rộng và khoảng cách với Trang chủ và Khám phá.
    const saleHost = sale ? '<div class="container"><div class="landing-sale-host landing-sale-host--page" data-home-sale hidden></div></div>' : '';
    return `<section class="studio-space__hero">${saleHost}<div class="container studio-space__hero-inner">
      <div class="studio-space__intro">
        <p class="studio-space__greeting">${text('studio.space.welcome', { name: state.user.name })}</p>
        <h1>${text('shell.pages.studio')}</h1>
      </div>
      <div class="studio-space__hero-actions">
        <a class="btn btn--dark" href="/design/new" data-link>${icon('pencil', 18)} ${text('studio.space.hero.create')}</a>
        ${action('a', 'href="/explore" data-link', 'layers', 'studio.space.hero.explore')}
        ${studioCreatorActions(creatorEnabled, simulation, { join, library })}
        ${action('a', 'href="/studio/inbox" data-link', 'inbox', 'inbox.studio.title')}
      </div>
      <aside class="studio-next" aria-labelledby="studio-next-title">
        ${icon('pencil', 16)}
        <span class="studio-next__label">${text('studio.space.next.label')}</span>
        <h2 id="studio-next-title" data-studio-next-title>${text('studio.space.next.loading')}</h2>
        <a href="/design/new" class="studio-next__link" data-studio-resume data-link hidden>
          ${text('studio.drafts.continue')} ${icon('arrow', 16)}
        </a>
      </aside>
      ${state.providers?.recoveryEmail && state.user.provider === 'email' && !state.user.emailVerified
    ? `<a class="studio-space__verify" href="/verify-email" data-link>${text('studio.verify')}</a>` : ''}
    </div></section>
    <section class="studio-space__main"><div class="container studio-space__content">
      <div class="studio-space__results">
        <section class="studio-space__section" id="sender-drafts" aria-labelledby="sender-drafts-heading">
          ${sectionHeading('drafts', 'studio.drafts.title')}
          <div id="studio-drafts-section"></div>
        </section>
        <section class="studio-space__section" id="sender-gifts" aria-labelledby="sender-gifts-heading">
          ${sectionHeading('gifts', 'studio.gifts.title')}
          <div id="studio-gifts-section"></div>
        </section>
        <section class="studio-space__section" id="sender-plans" aria-labelledby="sender-plans-heading">
          ${sectionHeading('plans', 'studio.plans.title')}
          ${planTools()}
          <div id="studio-plans-section"></div>
        </section>
        <section class="studio-space__section" id="sender-trash" aria-labelledby="sender-trash-heading" hidden>
          ${sectionHeading('trash', 'studio.trash.title')}
          <div id="studio-trash-section"></div>
        </section>
      </div>
    </div></section>`;
  }

  // Trạng thái đơn mà người mua thấy (service đổi 'cancelled' thành 'review').
  const orderStatuses = ['pending', 'paid', 'review', 'closed_unpaid'];

  // Ngày giờ cập nhật giúp phân biệt các bản nháp trùng tên (bản nháp cũ đều mang tên mặc định).
  const draftTime = { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' };

  function draftCards(designs, trash = false) {
    return designs.map(draft => {
      const id = e(draft.id);
      const actions = `<button type="button" data-action="duplicate-design" data-id="${id}">${icon('copy', 17)} ${text('studio.drafts.duplicate')}</button>`;
      const remove = `<button type="button" class="studio-row__danger" data-action="archive-design" data-id="${id}" ${attr('aria-label', 'studio.drafts.deleteNamed', { title: draft.title })}>${icon('trash', 17)} ${text('studio.drafts.archive')}</button>`;
      const date = { format: 'date', value: trash ? draft.archivedAt : draft.updatedAt, options: draftTime };
      // Bản nháp: khung thiệp tỉ lệ 5:7, studio-space.js vẽ thiệp đang thiết kế vào khi dòng hiện ra (bút chì là lúc chờ).
      // Bấm vào ảnh cũng mở bản nháp như nút Tiếp tục, nên ẩn khỏi trình đọc màn hình và phím Tab để không lặp.
      const media = trash ? art('trash')
        : `<a class="studio-row__thumb" href="/design/${id}" data-link tabindex="-1" aria-hidden="true" data-draft-thumb="${id}" data-revision="${e(String(draft.revision))}">${icon('pencil', 22)}</a>`;
      return `<article class="my-gift studio-row studio-row--draft">
        <label class="studio-row__select"><input type="checkbox" data-draft-select value="${id}" ${attr('aria-label', 'studio.drafts.select', { title: draft.title })} /></label>
        ${media}
        <div class="my-gift-detail">
          <h3 data-studio-item-title>${e(draft.title)}</h3>
          ${trash ? '' : `<small hidden data-published-edit>${text('studio.drafts.publishedEdit')}</small>`}
          <p>${trash ? text('studio.trash.deletedAt', { date }) : text('studio.drafts.revision', { revision: Number(draft.revision), date })}</p>
        </div>
        <div class="my-gift-actions">
          ${trash ? `<button type="button" class="btn btn--outline" data-action="restore-design" data-id="${id}" ${attr('aria-label', 'studio.trash.restoreNamed', { title: draft.title })}>${icon('rotate-ccw', 17)} ${text('studio.trash.restore')}</button>
          <button type="button" class="studio-row__delete" data-action="purge-design" data-id="${id}" ${attr('aria-label', 'studio.trash.purgeNamed', { title: draft.title })}>${icon('trash', 17)} ${text('studio.trash.purge')}</button>`
          : `<a class="btn btn--outline studio-row__continue" href="/design/${id}" data-studio-draft-link data-link ${attr('aria-label', 'studio.drafts.continueNamed', { title: draft.title })}><span>${text('studio.drafts.continue')}</span> ${icon('arrow', 16)}</a>
          ${moreActions(actions, remove)}`}
        </div>
      </article>`;
    }).join('');
  }

  // Thanh chọn nhiều: xóa một lượt các bản nháp không dùng đến trên trang hiện tại. Ẩn cho tới khi chọn một bản nháp.
  function draftBulkBar(trash = false) {
    return `<div class="studio-bulk" data-draft-bulk hidden>
      <label class="studio-bulk__all"><input type="checkbox" data-draft-select-all /> ${text('studio.drafts.selectAll')}</label>
      <span class="studio-bulk__count" data-draft-selected role="status"></span>
      <button type="button" class="studio-bulk__delete" data-action="${trash ? 'purge-selected-drafts' : 'delete-selected-drafts'}" disabled>${icon('trash', 17)} ${trash ? text('studio.trash.purgeSelected') : text('studio.drafts.deleteSelected')}</button>
    </div>`;
  }

  function studioDrafts({ items }) {
    return `${items.length ? draftBulkBar() : ''}<div class="my-gifts" id="studio-drafts">${items.length ? draftCards(items)
      : emptyState('pencil', 'studio.space.next.empty', 'studio.drafts.empty')}</div>`;
  }

  function studioTrash({ items }) {
    if (!items.length) return emptyState('trash', 'studio.trash.empty');
    return draftBulkBar(true) + `<div class="my-gifts">${draftCards(items, true)}</div>`;
  }

  function giftCard(gift) {
    const active = gift.status === 'active';
    const slug = e(gift.slug);
    const status = ['active', 'expired', 'revoked'].includes(gift.status) ? gift.status : '';
    const url = gift.access?.open === 'invite' || (gift.deliveryMode && gift.inviteUrl) ? gift.inviteUrl : gift.url;
    const share = active
      ? `<a class="btn btn--dark" href="/success/${slug}" data-link>${icon('send', 17)} ${text('studio.gifts.share')}</a>` : '';
    const linkActions = active && (gift.recipientMode !== 'list' || gift.deliveryMode === 'roster')
      ? `<a href="${e(new URL(url).pathname + new URL(url).search)}" data-link>${icon('external-link', 17)} ${text('studio.gifts.open')}</a>
        <button type="button" data-action="copy-link" data-value="${e(url)}">${icon('copy', 17)} ${text('studio.gifts.copy')}</button>` : '';
    const revoke = active ? `<button type="button" class="studio-row__danger" data-action="revoke-gift" data-id="${slug}">${icon('ban', 17)} ${text('studio.gifts.revoke')}</button>` : '';
    const archive = gift.senderArchivedAt
      ? `<button type="button" data-action="restore-gift-list" data-id="${slug}">${icon('rotate-ccw', 17)} ${text('studio.gifts.restoreList')}</button>`
      : !active ? `<button type="button" data-action="archive-gift" data-id="${slug}">${icon('inbox', 17)} ${text('studio.gifts.archive')}</button>` : '';
    const canRenew = active && Number.isInteger(gift.renewalDays) && gift.renewalDays > 0 && gift.renewalDays <= 30;
    const renewButton = className => `<button type="button"${className ? ` class="${className}"` : ''} data-action="renew-gift" data-id="${slug}" data-expiry="${e(gift.expiresAt)}" data-days="${gift.renewalDays}">${icon('clock', 17)} ${text('studio.gifts.renew', { days: gift.renewalDays })}</button>`;
    // Thiệp sắp hết hạn: nút Gia hạn nằm ngay trong dòng cảnh báo thay vì giấu trong menu.
    const expiring = active && gift.expiringSoon;
    const renewal = canRenew && !expiring ? renewButton() : '';
    const results = !gift.hasAttendance && ((gift.recipientMode && gift.recipientMode !== 'manual') || (gift.deliveryMode === 'single' && gift.invitation))
      ? `<button type="button" data-action="recipient-results" data-id="${slug}">${icon('users', 17)} ${text('recipient.results.button', { count: Number(gift.recipientCount || 0) })}</button>` : '';
    const attendance = gift.hasAttendance ? `<button type="button" class="btn btn--outline" data-action="recipient-results" data-id="${slug}">${icon('users', 17)} ${text('recipient.results.attendance', { count: Number(gift.attendanceCount || 0) })}</button>` : '';
    const prioritizeAttendance = gift.hasAttendance && !gift.replyCount && !gift.unreadCount;
    const inbox = `<button type="button"${prioritizeAttendance ? '' : ' class="btn btn--outline studio-row__inbox"'} data-action="gift-inbox" data-id="${slug}">
      ${icon('message-circle', 17)} ${text('studio.gifts.replies', { count: Number(gift.replyCount || 0) })}
      <span class="studio-row__unread" data-unread-count>${gift.unreadCount ? text('studio.gifts.unread', { count: Number(gift.unreadCount) }) : ''}</span>
    </button>`;
    const recipient = gift.deliveryMode === 'roster' ? text('recipient.results.button', { count: Number(gift.recipientCount || 0) })
      : ['list', 'self'].includes(gift.recipientMode) ? text('recipient.mode.' + gift.recipientMode)
      : gift.recipientName ? text('studio.gifts.recipientName', { name: gift.recipientName }) : text('studio.gifts.anonymousLabel');
    // Gói thiệp: chip lượt người nhận và nút mua thêm khi thiệp nhận tên qua link chung hoặc danh sách.
    const plan = gift.cardPlan;
    const planChip = plan?.paid
      ? `<span class="studio-row__plan is-paid">${icon('crown', 14)} ${text('studio.gifts.planUsage', { used: plan.used, capacity: plan.capacity })}</span>`
      : plan && gift.recipientMode === 'self'
        ? `<span class="studio-row__plan">${text('studio.gifts.planFree', { count: plan.confirmed ?? 0, limit: plan.freeLimit ?? 0 })}</span>` : '';
    const planAction = active && state.user?.role !== 'admin' && plan?.active && ['self', 'list'].includes(gift.recipientMode)
      ? `<button type="button" data-action="card-plan-addon" data-design-id="${e(plan.designId)}">${icon('crown', 17)} ${text(plan.paid ? 'studio.gifts.planMore' : 'studio.gifts.planBuy')}</button>` : '';
    const warning = expiring ? `<div class="studio-row__warning" role="status">
      ${icon('clock', 16)}<span>${text('studio.gifts.expiringSoon')}</span>${canRenew ? renewButton('studio-row__warning-action') : ''}
    </div>` : '';
    return `<article class="my-gift studio-row studio-row--gift" data-gift-id="${e(gift.id)}"${status ? ` data-gift-status="${status}"` : ''}>
      ${art('gift')}
      <div class="my-gift-detail">
        <div class="studio-row__title">
          <h3 data-studio-item-title>${e(gift.templateTitle)}</h3>
          ${status ? `<span class="studio-row__status" data-gift-status="${status}">${text('studio.gifts.' + status)}</span>` : ''}
        </div>
        <ul class="studio-row__meta">
          <li data-studio-item-recipient>${icon(gift.deliveryMode === 'roster' || ['list', 'self'].includes(gift.recipientMode) ? 'users' : 'user', 16)}<span>${recipient}</span></li>
          <li>${icon('calendar', 16)}<span>${text('studio.gifts.expiry', { date: { format: 'date', value: gift.expiresAt } })}</span></li>
          ${attendance && !prioritizeAttendance ? `<li>${attendance}</li>` : ''}
          ${planChip ? `<li>${planChip}</li>` : ''}
        </ul>
        ${gift.invitation ? `<div class="studio-row__event">${icon('clock', 16)}${ownerEventDetails(gift)}</div>` : ''}${warning}
      </div>
      <div class="my-gift-actions">${share}
        ${prioritizeAttendance ? attendance : inbox}
        ${moreActions(linkActions, ownerGiftActions(gift, { menu: true }) + results + (prioritizeAttendance ? inbox : '') + planAction + renewal, archive, revoke)}
      </div>
    </article>`;
  }

  function studioGifts({ items, stats }, { searching = false } = {}) {
    const visible = items.filter(gift => !gift.senderArchivedAt);
    const archived = items.filter(gift => gift.senderArchivedAt);
    const metrics = stats?.gifts ? `<dl class="studio-gift-stats">
      <div><dt>${text('studio.stats.gifts')}</dt><dd>${stats.gifts}</dd></div>
      <div><dt>${text('studio.stats.replies')}</dt><dd>${stats.replies}</dd></div>
      <div><dt>${text('studio.stats.templates')}</dt><dd>${stats.templates}</dd></div>
    </dl>` : '';
    const browse = `<a class="btn btn--outline" href="/explore" data-link>${text('studio.gifts.firstTemplate')}</a>`;
    const list = visible.length ? `<div class="my-gifts">${visible.map(giftCard).join('')}</div>`
      : archived.length ? '' : emptyState('gift', 'studio.gifts.empty', 'studio.space.gifts.emptyHint', browse);
    return metrics + list + (archived.length ? `<details class="studio-archive"${searching || !visible.length ? ' open' : ''}>
      <summary>${text('studio.gifts.archiveTitle', { count: archived.length })}</summary>
      <p>${text('studio.gifts.archiveHint')}</p>
      <div class="my-gifts">${archived.map(giftCard).join('')}</div>
    </details>` : '');
  }

  function studioPlans({ items }, { filtered = false } = {}) {
    if (!items.length && filtered) return emptyState('credit-card', 'studio.plans.filteredEmpty', '',
      `<button type="button" class="btn btn--outline" data-plan-status="">${text('studio.plans.clearFilter')}</button>`);
    if (!items.length) return emptyState('credit-card', 'studio.plans.empty');
    return `<div class="my-gifts">${items.map(order => {
      // Hoàn toàn bộ thì nhãn là "Đã hoàn tiền"; trạng thái lạ (dữ liệu cũ) không hiện nhãn.
      const fullRefund = order.refundVnd > 0 && order.refundVnd === order.amountVnd;
      const status = fullRefund ? 'refunded' : orderStatuses.includes(order.status) ? order.status : '';
      const created = order.createdAt ? ' · ' + text('studio.plans.createdAt', { date: { format: 'date', value: order.createdAt, options: draftTime } }) : '';
      // Tên gói (vd. "Gói 20 người nhận") làm tiêu đề; đơn cũ thiếu số người nhận thì dùng mã đơn như trước.
      const product = order.product?.recipients > 0 ? text('studio.plans.product.' + order.product.kind, { count: order.product.recipients }) : '';
      const code = text('studio.plans.code', { code: String(order.code) });
      return `<article class="my-gift studio-row studio-row--order">
      ${art('credit-card')}<div class="my-gift-detail">
        <div class="studio-row__title">
          <h3 data-studio-item-title>${product || code}</h3>
          ${status ? `<span class="studio-row__status" data-order-status="${status}">${text('studio.plans.status.' + status)}</span>` : ''}
        </div>
        ${order.designTitle ? `<p class="studio-row__card-title">${text('studio.plans.card', { title: order.designTitle })}</p>` : ''}
        <p>${product ? code + ' · ' : ''}${text('common.price.value', { amount: { format: 'currency', value: order.amountVnd } })}${created}</p>
        ${order.refundVnd > 0 && !fullRefund ? `<p>${text('cardPlan.case.partialRefund', { amount: { format: 'currency', value: order.refundVnd } })}</p>` : ''}
      </div><a class="btn btn--outline studio-row__view" href="/studio/card-plan/${encodeURIComponent(order.id)}" data-link ${attr('aria-label', 'studio.plans.viewNamed', { code: String(order.code) })}><span>${text('studio.plans.view')}</span> ${icon('arrow', 16)}</a>
    </article>`;
    }).join('')}</div>`;
  }


  return { dashboard, studioCreatorActions, studioDrafts, studioGifts, studioPlans, studioTrash };
}
