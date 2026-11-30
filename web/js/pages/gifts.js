import { attr, text } from "../core/i18n.js";
import { api, escapeHtml as e } from "../core/api.js";
import { icon } from "../ui/icons.js";
import { recipientViralCta } from "../ui/recipient-viral.js";
import { recipientJourneyMarkup } from "../features/gifts/recipient-journey.js";
import { createStudioViews } from "../features/studio/studio-views.js";
import { giftLinkDescriptionKeys } from "../shared/gift-permissions.js";
import { isPaidTemplatePrice } from '../shared/template-price.js';

export function createGiftViews({
  state,
  buttonLink,
  requireLogin,
  location = globalThis.location,
}) {
  function livePreview(template) {
    return `<div class="preview-panel"><div class="preview-heading"><span>${icon("eye", 18)} ${text("gift.builder.preview")}</span><span class="preview-live">${text("gift.builder.live")}</span></div>
      <div class="live-preview artwork artwork--${e(template.theme)}">
        <span class="artwork__blur artwork__blur--one"></span><span class="artwork__shape artwork__shape--three"></span>
        <div class="live-preview__inner"><span class="live-preview__eyebrow">${text("gift.builder.noteFor")}</span><h3 id="preview-name">${text("gift.builder.sampleRecipient")}</h3><span class="preview-spark">${icon("sparkles", 42)}</span><p id="preview-message">${text("gift.builder.sampleGreeting")}</p><span id="preview-photo" class="preview-photo" hidden></span><small id="preview-sender">${text("gift.builder.sampleFrom")}</small></div>
      </div><p class="preview-help">${icon("shield", 16)} ${text("gift.builder.previewPrivacy")}</p>
    </div>`;
  }

  async function createPage(template) {
    const isSigned = Boolean(state.user);
    if (!isSigned) {
      setTimeout(() => requireLogin(`/create/${template.id}`), 50);
      return `<section class="section"><div class="container"><div class="centered-loading">${icon("lock", 25)} ${text("gift.builder.login")}</div></div></section>`;
    }
    const [access, paymentOptions] = await Promise.all([
      template.price === 0 ? Promise.resolve({ licensed: true }) :
        api.get(`/checkout/licenses/${encodeURIComponent(template.id)}`).catch(() => null),
      api.get("/checkout/payments/methods").catch(() => null),
    ]);
    const licensed = access?.licensed === true;
    const purchasable = isPaidTemplatePrice(template.price);
    const paymentAvailable = purchasable && Boolean(paymentOptions?.methods?.length);
    const demoAvailable = purchasable && paymentOptions?.demoPurchaseAvailable === true && !paymentAvailable;
    const checkoutNotice = licensed ? '' : `<div class="demo-notice">${icon("shield", 20)}<p>${
      !access || !paymentOptions ? text("errors.unavailable") : !purchasable ? text('errors.payment.priceRange') : paymentAvailable ? text("gift.builder.realCheckout") :
        demoAvailable ? text("gift.builder.demoCheckout") : text("payment.checkout.noMethods")}</p>
      ${paymentOptions?.publicationCreditsQa && (paymentAvailable || demoAvailable) ? `<p>${text('payment.checkout.creditTerms')}</p>` : ''}</div>`;
    const checkoutAction = licensed ? `<button type="submit" class="btn btn--dark btn--wide">${text("gift.builder.publish")} ${icon("arrow", 19)}</button>` :
      !access || !paymentOptions ? '' : paymentAvailable ? `<button type="button" class="btn btn--dark btn--wide" data-action="payment-options" data-id="${e(template.id)}">${text("gift.builder.pay")} ${icon("arrow", 18)}</button>` :
      demoAvailable ? `<button type="button" class="btn btn--dark btn--wide" data-action="demo-buy" data-id="${e(template.id)}">${text("gift.builder.tryDemo")} ${icon("arrow", 18)}</button><p class="helper-text">${text("gift.builder.demoNotice")}</p>` : '';
    return `<section class="builder-section"><div class="container"><div class="breadcrumb"><a href="/template/${encodeURIComponent(template.id)}" data-link>${icon("arrow-left", 17)} ${text("gift.builder.back")}</a><span>/</span><span>${text("home.about.personal.title")}</span></div>
      <div class="builder-header"><div><span class="eyebrow">${text("gift.builder.badge")}</span><h1>${text("gift.builder.headline")} <em>${text("gift.builder.emphasis")}</em></h1><p>${text("gift.builder.intro")}</p></div><span class="builder-template-pill">${icon("layers", 17)} ${e(template.title)}</span></div>
      <div class="builder-grid"><div class="builder-form-wrap"><form id="create-gift-form" data-template-id="${e(template.id)}">
        <div class="form-step-head"><span>01</span><div><h2>${text("gift.builder.toWhom")}</h2><p>${text("gift.builder.toWhomHint")}</p></div></div>
        <div class="form-row"><label class="field"><span>${text("gift.builder.recipient")} <sup>*</sup></span><input id="recipientName" name="recipientName" maxlength="60" required ${attr("placeholder", "gift.builder.recipientExample")} autocomplete="off"/></label>
        <label class="field"><span>${text("gift.reply.name")} <sup>*</sup></span><input id="senderName" name="senderName" maxlength="60" required ${attr("placeholder", "gift.builder.senderExample")} value="${e(state.user.name)}"/></label></div>
        <label class="field"><span>${text("gift.builder.greeting")} <sup>*</sup></span><textarea id="gift-message" name="message" required maxlength="1000" rows="5" ${attr("placeholder", "gift.builder.greetingExample")}></textarea><small>${text("gift.builder.greetingLimit")}</small></label>
        <div class="form-step-head form-step-head--separated"><span>02</span><div><h2>${text("gift.builder.photo")}</h2><p>${text("gift.builder.photoHint")}</p></div></div>
        <label class="photo-drop" for="gift-photo"><span>${icon("upload-cloud", 25)}</span><strong>${text("gift.builder.choosePhoto")}</strong><small>${text("gift.builder.photoTypes")}</small><input type="file" id="gift-photo" class="visually-hidden" accept="image/png,image/jpeg,image/webp"/></label>
        <div class="form-bottom">${checkoutNotice}${checkoutAction}</div>
      </form></div>${livePreview(template)}</div>
    </div></section>`;
  }

  function ownerGiftActions(gift) {
    if (gift.status !== 'active') return '';
    const edit = gift.invitation && gift.canCorrectEvent !== false && Date.parse(gift.invitation.eventAt) > Date.now()
      ? `<button type="button" class="btn btn--outline" data-action="correct-event" data-id="${e(gift.slug)}">${text('gift.correction.edit')}</button>` : '';
    return edit + `<button type="button" class="btn btn--outline" data-action="download-cover" data-id="${e(gift.slug)}">${text('gift.cover.download')}</button>`;
  }
  function ownerEventDetails(gift) {
    if (!gift.invitation) return '';
    const { eventAt, timeZone, venue } = gift.invitation;
    return `<p>${text('gift.interactions.eventDate', { date: { format: 'date', value: eventAt, options: { timeZone, dateStyle: 'medium', timeStyle: 'short' } }, zone: timeZone })} · ${e(venue)}</p>`;
  }
  function successPage(gift) {
    if (gift.status && gift.status !== "active") return `<section class="success-section"><div class="container"><div class="success-card"><h1>${gift.status === "revoked" ? text("gift.share.revoked") : text("gift.share.expired")}</h1>${buttonLink("/studio", text("auth.recovery.studio"))}</div></div></section>`;
    if (gift.recipientMode === 'list') return `<section class="success-section" data-gift-id="${e(gift.id)}"><div class="container"><div class="success-card"><h1>${text('gift.share.ready')}</h1>${ownerEventDetails(gift)}<div class="success-buttons">${ownerGiftActions(gift)}</div><div data-recipient-results-host data-slug="${e(gift.slug)}"></div></div></div></section>`;
    const primaryInvited = gift.access?.open === "invite";
    const primaryUrl = primaryInvited ? gift.inviteUrl : gift.url;
    const shareLink = (url, invited, primary) => {
      const title = invited ? "gift.share.invite" : "gift.share.public";
      const share = typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ url }));
      const linkLabel = primary ? "gift.share.link" : title;
      return `<section class="share-option"><h2>${text(title)}</h2><p>${giftLinkDescriptionKeys(gift.access, invited).map(key => text(key)).join(' ')}</p>
        <div class="share-link" data-copy-container><input ${primary ? 'id="share-link"' : ''} data-copy-value readonly value="${e(url)}" ${attr("aria-label", linkLabel)}/><button data-action="copy-link" data-value="${e(url)}">${icon("copy", 18)} ${text(invited ? "gift.share.copyInvite" : "gift.share.copyPublic")}</button></div>
        <div class="success-buttons">${primary ? buttonLink(new URL(url).pathname + new URL(url).search, text("gift.share.view"), "btn--dark") : ''}
        ${share ? `<button class="btn btn--outline" data-action="share-gift" data-value="${e(url)}">${text(primary ? "gift.share.share" : invited ? "gift.share.shareInvite" : "gift.share.sharePublic")}</button>` : ''}
        <button class="btn btn--outline" data-action="qr" data-value="${e(url)}">${icon("qr-code", 18)} ${text(primary ? "gift.share.generateQr" : invited ? "gift.share.inviteQr" : "gift.share.publicQr")}</button></div></section>`;
    };
    return `<section class="success-section" data-gift-id="${e(gift.id)}"><div class="container"><div class="success-card"><span class="success-emblem">${icon("check", 35)}</span>
      <h1>${text("gift.share.ready")}</h1>
      <div class="sender-share-guide" role="group" ${attr('aria-label', 'gift.share.guide.label')}>
        <ol>
          <li><span aria-hidden="true">01</span><strong>${text('gift.share.guide.preview')}</strong></li>
          <li><span aria-hidden="true">02</span><strong>${text('gift.share.guide.copy')}</strong></li>
          <li><span aria-hidden="true">03</span><strong>${text('gift.share.guide.send')}</strong></li>
        </ol>
        <p>${text('gift.share.guide.hint')}</p>
      </div>
      ${shareLink(primaryUrl, primaryInvited, true)}
      ${ownerEventDetails(gift)}<div class="success-buttons">${ownerGiftActions(gift)}</div>
      ${gift.inviteUrl ? shareLink(primaryInvited ? gift.url : gift.inviteUrl, !primaryInvited, false) : ''}
      ${gift.inviteUrl ? `<div class="success-foot">${icon("lock", 15)} ${text("gift.share.inviteNotice")}</div>` : ''}
    </div></div></section>`;
  }

  function giftPage(gift) {
    const permissions = gift.replyPermissions;
    return `<section class="recipient-page recipient-page--${e(gift.theme)}"><div class="recipient-backdrop recipient-backdrop--one"></div><div class="recipient-backdrop recipient-backdrop--two"></div>
      <div class="recipient-wrapper"><div class="gift-topline"><span>${icon("sparkles", 17)} ${text("gift.legacy.eyebrow")}</span><span>${icon("lock", 14)} ${text("gift.legacy.private")}</span></div>
        ${recipientJourneyMarkup()}
        <div class="recipient-card" id="recipient-card">
          <div class="recipient-sealed"><span class="recipient-sealed__subtitle">${text("gift.legacy.dedicated")}</span><h1>${["list","self"].includes(gift.recipientMode) ? text("recipient.address", { name: gift.recipientName }) : e(gift.recipientName)}</h1><div class="envelope-scene"><span class="envelope-scene__letter"></span><span class="envelope-scene__body"></span><span class="envelope-scene__flap"></span><span class="envelope-scene__seal">${icon("heart", 24)}</span></div>
            <p>${text("gift.legacy.surprise")}</p><button class="btn btn--gift" data-action="open-gift">${text("gift.legacy.open")} ${icon("arrow", 18)}</button></div>
          <div class="recipient-surprise"><span class="eyebrow">${text("gift.legacy.surpriseBadge")}</span><div class="surprise-halo">${icon("sparkles", 67)}</div><h2>${text("gift.legacy.today")}<br><em>${text("gift.legacy.todayEmphasis")}</em></h2><p>${text("gift.legacy.greetingIntro")}</p><button class="btn btn--gift" data-action="reveal-gift">${text("gift.legacy.discover")} ${icon("arrow", 18)}</button></div>
          <div class="recipient-opened"><span class="eyebrow">${text("gift.legacy.letter")}</span><div class="opened-spark">${icon("sparkles", 42)}</div>
            <h1>${text('gift.legacy.address', { recipient: gift.recipientName })}</h1>
            ${gift.photoUrl ? `<img class="recipient-photo" src="${e(gift.photoUrl)}" ${attr("alt", "gift.legacy.photoAlt")}/>` : ""}
            <p class="recipient-message">${e(gift.message)}</p><div class="recipient-signature">${text("templates.copy.signOff")}<br><strong>${e(gift.senderName)}</strong></div>
            ${permissions.canSend ? `<div class="reply-container"><div class="reply-heading">${icon("message-circle", 24)}<div><h2>${text("gift.legacy.replyTitle")}</h2><p>${replyAudienceLabel(permissions.replyAudience)}</p></div></div>
              <form id="reply-form" data-slug="${e(gift.slug)}"><label class="field"><span>${text("gift.legacy.replyName")}</span><input name="name" maxlength="50" ${attr("placeholder", "gift.builder.recipient")} value="${e(gift.recipientName)}"/></label>
                <label class="field"><span>${text("gift.legacy.replyMessage")}</span><textarea name="message" rows="3" maxlength="1000" required ${attr("placeholder", "gift.legacy.replyPlaceholder")}></textarea></label>
                <button class="btn btn--dark" type="submit">${text("gift.legacy.replySend")} ${icon("send", 17)}</button></form>
            </div>` : `<p>${permissions.repliesDisabled ? text("gift.reply.disabled") : text("gift.reply.inviteRequired")}</p>`}
            ${permissions.canRead ? `<div class="memory-container"><h3>${icon("heart", 19)} ${text("gift.legacy.memory")} <span>(${gift.replyCount})</span></h3><div class="reply-list" id="reply-list" aria-live="polite">${text("gift.legacy.loadingReplies")}</div></div>` : ''}
          </div>
        </div>
        <p class="recipient-disclaimer">${text("gift.player.forwarded")}</p>
        <button class="btn btn--outline" data-action="report-content" data-kind="gift" data-id="${e(gift.slug)}">${text("gift.player.report")}</button>
        ${recipientViralCta()}
      </div>
    </section>`;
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
    livePreview,
    createPage,
    successPage,
    giftPage,
    renderReplies,
    ...createStudioViews({ state, ownerGiftActions, ownerEventDetails }),
  };
}

export function replyAudienceLabel(audience) {
  const key = { link: 'gift.reply.linkAudience', invite: 'gift.reply.inviteAudienceRecipient', sender: 'gift.reply.senderAudienceRecipient' }[audience];
  return key ? text(key) : '';
}
