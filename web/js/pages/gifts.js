import { attr, message, text } from "../core/i18n.js";
import { buttonMarkup, inputMarkup } from "../ui/controls.js";
import { escapeHtml as e } from "../core/api.js";
import { icon } from "../ui/icons.js";
import { createStudioViews } from "../features/studio/studio-views.js";
import { giftLinkDescriptionKeys } from "../shared/delivery/gift-permissions.js";
import { videoFormats } from "../features/gifts/social/video-formats.js";

export function createGiftViews({
  state,
  buttonLink,
  requireLogin,
  location = globalThis.location,
}) {
  // menu: các thao tác chỉnh thiệp trong menu "Thao tác khác" của Studio.
  // Ngoài menu: nút chữ ở cuối hàng Xem món quà · Chia sẻ · Tạo mã QR của trang chia sẻ.
  function ownerGiftActions(gift, { menu = false } = {}) {
    if (gift.status !== 'active') return '';
    const canEdit = gift.invitation && gift.canCorrectEvent !== false && Date.parse(gift.invitation.eventAt) > Date.now();
    const usage = gift.contentEdit;
    const count = usage && { edited: usage.edited, limit: usage.available_edit };
    const content = !usage ? '' : usage.edited >= usage.available_edit
      ? `<p role="status">${text('gift.contentEdit.count', count)} · ${text('gift.contentEdit.limitReached')}</p>`
      : `<button type="button"${menu ? '' : ' class="btn btn--text"'} data-action="edit-published-gift" data-id="${e(gift.slug)}">${icon('pencil', 17)} ${text('gift.contentEdit.open', count)}</button>`;
    if (menu) return content + (canEdit ? `<button type="button" data-action="correct-event" data-id="${e(gift.slug)}">${icon('calendar', 17)} ${text('gift.correction.edit')}</button>` : '');
    const edit = canEdit
      ? `<button type="button" class="btn btn--text" data-action="correct-event" data-id="${e(gift.slug)}">${icon('calendar', 17)} ${text('gift.correction.edit')}</button>` : '';
    return content + edit;
  }
  function ownerEventDetails(gift) {
    if (!gift.invitation) return '';
    const { eventAt, timeZone, venue } = gift.invitation;
    return `<p>${text('gift.interactions.eventDate', { date: { format: 'date', value: eventAt, options: { timeZone, dateStyle: 'medium', timeStyle: 'short' } }, zone: timeZone })} · ${e(venue)}</p>`;
  }
  function socialActions(gift) {
    const regular = new URL(gift.url);
    if ((gift.access?.open ?? 'link') !== 'link' || regular.search || regular.hash) return { story: '', facebook: '' };
    const limited = gift.passwordProtected || gift.deliveryMode === 'roster' || gift.recipientMode === 'self';
    const video = !limited && gift.hasCardStudio && videoFormats().length > 0;
    const note = gift.access?.send === 'invite' ? 'social.inviteReplies' : 'social.regularLink';
    // Máy có bảng chia sẻ thì trang tạo sẵn ảnh story (main.js gọi prepareStory): nút Đăng Story
    // ẩn tới khi ảnh xong. Máy không có bảng chia sẻ vẽ ảnh khi bấm nên nút hiện ngay.
    const quickStory = typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
    const launch = (format, symbol, label, action = 'social-share') =>
      `<button type="button" class="btn btn--outline" data-action="${action}" data-id="${e(gift.slug)}"
        data-value="${e(gift.url)}" data-share-format="${format}" aria-haspopup="dialog"${limited ? ' data-protected' : ''}${action === 'story-share' && quickStory ? ' hidden' : ''}>
        ${icon(symbol, 19)} ${text(label)}</button>`;
    const facebook = `<a class="social-facebook" target="_blank" rel="noopener noreferrer"
      href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(gift.url)}">${text('social.facebook')}${icon('external-link', 16)}</a>`;
    // Tạo story là thao tác tùy chọn: mọi nút đều viền mỏng để nút Sao chép link vẫn là nút chính.
    const story = `<section class="social-launch" aria-labelledby="social-launch-title">
      <h2 id="social-launch-title">${text('social.launch')}</h2>
      <p class="social-launch__lead">${text('social.launchLead')}</p>
      <div class="social-launch-actions">
        ${video ? launch('video', 'play', 'social.launchVideo') : ''}
        ${launch('envelope', 'image', 'social.launchImage')}
        ${launch('story', 'send', 'social.postStory', 'story-share')}
      </div>
      ${gift.inviteUrl ? `<p class="social-link-note">${text(note)}</p>` : ''}
    </section>`;
    return { story, facebook, facebookUrl: gift.url };
  }
  // Nút "Chia sẻ": gom bảng chia sẻ của máy và Facebook vào một menu nổi. Chỉ còn một cách chia sẻ thì
  // hiện thẳng nút đó. Đóng menu khi chọn mục, bấm ra ngoài hoặc nhấn Esc do mountShareMenus lo.
  function shareControl(url, label, share, facebookUrl) {
    const system = share ? `<button type="button" class="btn btn--outline" data-action="share-gift" data-value="${e(url)}">${text(label)}</button>` : '';
    if (!facebookUrl) return system;
    const href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(facebookUrl)}`;
    if (!share) return `<a class="btn btn--outline social-facebook" target="_blank" rel="noopener noreferrer" href="${e(href)}">${icon('brand-facebook', 18)} ${text('social.facebook')}${icon('external-link', 15)}</a>`;
    return `<details class="share-menu">
      <summary class="btn btn--outline">${icon('send', 18)} ${text('gift.share.menu')}${icon('chevron-down', 16)}</summary>
      <div class="share-menu__list">
        <button type="button" data-action="share-gift" data-value="${e(url)}">${icon('smartphone', 18)} ${text('gift.share.menuApps')}</button>
        <a class="social-facebook" target="_blank" rel="noopener noreferrer" href="${e(href)}">${icon('brand-facebook', 18)} ${text('gift.share.menuFacebook')}${icon('external-link', 15)}</a>
      </div>
    </details>`;
  }
  function successPage(gift, inboxDelivery) {
    if (gift.status && gift.status !== "active") return `<section class="success-section"><div class="container"><div class="success-card"><h1>${gift.status === "revoked" ? text("gift.share.revoked") : text("gift.share.expired")}</h1>${buttonLink("/studio", text("auth.recovery.studio"))}</div></div></section>`;
    const passwordNote = gift.deliveryMode === 'roster' ? `<p>${text(gift.passwordProtected ? 'delivery.shareRosterProtected' : 'delivery.shareRoster')}</p>`
      : gift.passwordProtected ? `<p>${text('gift.password.share')}</p>` : '';
    if (gift.recipientMode === 'list' && gift.deliveryMode !== 'roster') return `<section class="success-section" data-gift-id="${e(gift.id)}"><div class="container"><div class="success-card"><h1>${text('gift.share.ready')}</h1>${passwordNote}${ownerEventDetails(gift)}${ownerGiftActions(gift) ? `<div class="success-buttons">${ownerGiftActions(gift)}</div>` : ''}<div data-recipient-results-host data-slug="${e(gift.slug)}"></div></div></div></section>`;
    const deliveryTitle = inboxDelivery === 'sent' ? 'inbox.delivery.sent'
      : inboxDelivery === 'rejected' ? 'inbox.delivery.rejected'
        : inboxDelivery === 'unknown' ? 'inbox.delivery.unknown' : 'gift.share.ready';
    const warning = inboxDelivery === 'rejected' || inboxDelivery === 'unknown';
    const primaryInvited = gift.access?.open === "invite" || (Boolean(gift.deliveryMode) && Boolean(gift.inviteUrl));
    const primaryUrl = primaryInvited ? gift.inviteUrl : gift.url;
    const sharedLink = !gift.inviteUrl;
    const namedRecipients = gift.recipientMode === 'self' || gift.deliveryMode === 'roster';
    const { story, facebook, facebookUrl } = socialActions(gift);
    // Chỉnh sửa thiệp và sửa thông tin sự kiện: nút chữ ở cuối hàng thao tác của link chính.
    const owner = ownerGiftActions(gift);
    const shareLink = (url, invited, primary) => {
      const title = sharedLink ? "gift.share.sharedLink" : invited ? "gift.share.invite" : "gift.share.public";
      const copyLabel = sharedLink ? "gift.share.copyShared" : invited ? "gift.share.copyInvite" : "gift.share.copyPublic";
      const share = typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ url }));
      const linkLabel = primary ? "gift.share.link" : title;
      const rights = giftLinkDescriptionKeys(gift.access, invited, gift.passwordProtected, gift)
        .filter(key => key !== 'gift.share.rights.open' && !(passwordNote && key === 'gift.password.openWithPassword'))
        .map(key => namedRecipients && key === 'gift.share.rights.read' ? 'editor.access.sameRecipient' : key);
      return `<section class="share-option"><h2>${text(title)}</h2><p>${rights.map(key => text(key)).join(' ')}</p>
        <div class="share-link" data-copy-container>
          ${inputMarkup({ id: primary ? 'share-link' : null, 'data-copy-value': true, readonly: true, value: url, 'aria-label': message(linkLabel) })}
          ${buttonMarkup({ class: primary ? 'share-copy-primary' : '', 'data-action': 'copy-link', 'data-value': url }, icon("copy", 18) + ' ' + text(copyLabel))}
        </div>
        <div class="success-buttons">${primary ? buttonLink(new URL(url).pathname + new URL(url).search, text("gift.share.view"), "btn--outline") : ''}
        ${shareControl(url, primary ? "gift.share.share" : invited ? "gift.share.shareInvite" : "gift.share.sharePublic", share, invited || !facebook ? '' : facebookUrl)}
        <button class="btn btn--outline" data-action="qr" data-value="${e(url)}">${icon("qr-code", 18)} ${text(primary ? "gift.share.generateQr" : invited ? "gift.share.inviteQr" : "gift.share.publicQr")}</button>
        ${primary && owner ? `<span class="share-owner-actions">${owner}</span>` : ''}</div></section>`;
    };
    return `<section class="success-section" data-gift-id="${e(gift.id)}"><div class="container"><div class="success-card"><span class="success-emblem">${icon(warning ? "mail" : "check", 35)}</span>
      <h1>${text(deliveryTitle)}</h1>
      ${warning ? `<p role="status">${text('inbox.delivery.linkOnly')}</p>` : ''}
      ${gift.recipientMode === 'self' ? `<p>${text('editor.access.selfName')}</p>` : ''}
      ${passwordNote}
      ${gift.deliveryMode === 'roster' ? '<div data-roster-save hidden></div>' : ''}
      ${sharedLink ? '' : `<div class="sender-share-guide" role="group" ${attr('aria-label', 'gift.share.guide.label')}>
        <ol>
          <li><span aria-hidden="true">01</span><strong>${text('gift.share.guide.preview')}</strong></li>
          <li><span aria-hidden="true">02</span><strong>${text('gift.share.guide.copy')}</strong></li>
          <li><span aria-hidden="true">03</span><strong>${text('gift.share.guide.send')}</strong></li>
        </ol>
        <p>${text('gift.share.guide.hint')}</p>
      </div>`}
      ${shareLink(primaryUrl, primaryInvited, true)}
      ${ownerEventDetails(gift)}
      ${gift.inviteUrl && !gift.deliveryMode ? shareLink(primaryInvited ? gift.url : gift.inviteUrl, !primaryInvited, false) : ''}
      ${gift.inviteUrl ? `<div class="success-foot">${icon("lock", 15)} ${text("gift.share.inviteNotice")}</div>` : ''}
      ${story}
      ${primaryInvited && gift.deliveryMode ? facebook : ''}
      ${namedRecipients || (gift.deliveryMode === 'single' && gift.hasAttendance) ? `<div data-recipient-results-host data-slug="${e(gift.slug)}"></div>` : ''}
    </div></div></section>`;
  }

  function renderReplies(replies, owner = false) {
    return replies.length
      ? replies
        .map(
          (r) =>
            `<article class="reply-item"${owner && r.unread ? ` data-unread-reply="${e(r.id)}"` : ''}><div class="reply-avatar">${e(r.name.charAt(0).toUpperCase())}</div><div><strong>${e(r.name)}</strong><span>${text('common.values.date', { date: { format: 'date', value: r.createdAt } })}</span><p>${e(r.message)}</p>${owner && r.cardName ? `<small>${text("recipient.results.cardName", { name: r.cardName })}</small>` : ""}</div></article>`,
        )
        .join("")
      : `<p class="no-replies">${text("gift.legacy.emptyReplies")}</p>`;
  }

  return {
    successPage,
    renderReplies,
    ...createStudioViews({ state, ownerGiftActions, ownerEventDetails }),
  };
}

export function replyAudienceLabel(audience) {
  const key = { link: 'gift.reply.linkAudience', invite: 'gift.reply.inviteAudienceRecipient', sender: 'gift.reply.senderAudienceRecipient' }[audience];
  return key ? text(key) : '';
}
