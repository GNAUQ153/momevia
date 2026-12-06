import { attr, message, setText, t, text } from '../core/i18n.js';
import { escapeHtml as e } from '../core/api.js';
import { buttonMarkup, inputMarkup } from '../ui/controls.js';
import { icon } from '../ui/icons.js';
import { mountInbox } from '../features/gifts/inbox.js';
import { trackGiftAction } from '../features/analytics/journey.js';

// Nhóm hành động studio; nhận dependency từ Application Controller.
export function createStudioActions({
  api,
  refreshStudio,
  render,
  navigate,
  openModal,
  modal,
  getRenderGeneration,
  setDisposeInbox,
  renderReplies,
  copyText,
}) {
  const giftId = control => control.closest('[data-gift-id]')?.dataset.giftId;
  const copyGiftLink = async control => {
    const id = giftId(control);
    if (await copyText(control) && id) trackGiftAction('link_copied', id);
  };
  return [
    [["edit-published-gift"], async (_action, element) => {
      if (element.disabled) return;
      element.disabled = true;
      element.dataset.mutationId ||= crypto.randomUUID();
      try {
        const { design } = await api.post(`/gifts/gifts/mine/${encodeURIComponent(element.dataset.id)}/content-edit`,
          { mutationId: element.dataset.mutationId });
        if (element.isConnected) await navigate(`/design/${encodeURIComponent(design.id)}`);
      } finally { if (element.isConnected) element.disabled = false; }
    }],
    [["correct-event"], async (_action, element) => {
      const { gift } = await api.get('/gifts/gifts/mine/' + encodeURIComponent(element.dataset.id) + '/event');
      const { openEventCorrection } = await import('../features/gifts/event-correction.js');
      if (element.isConnected) openEventCorrection({ gift, api, openModal, modal, render });
    }],
    [["download-cover"], async (_action, element) => {
      if (element.disabled) return;
      element.disabled = true;
      try {
        const { downloadPublishedCover } = await import('../features/gifts/published-cover.js');
        const id = await downloadPublishedCover(api, element.dataset.id, () => element.isConnected);
        if (id) trackGiftAction('image_downloaded', id);
      } finally { if (element.isConnected) element.disabled = false; }
    }],
    [["revoke-gift"], async (_action, element) => {
      if (!window.confirm(t("studio.gifts.confirmRevoke"))) return;
      await api.post(`/gifts/gifts/mine/${encodeURIComponent(element.dataset.id)}/revoke`);
      await refreshStudio('gifts');
    }],
    [["archive-design", "restore-design", "purge-design"], async (action, element) => {
      if (element.disabled) return;
      const operation = { 'archive-design': 'archive', 'restore-design': 'restore', 'purge-design': 'purge' }[action];
      if (operation === 'archive' && !window.confirm(t('studio.drafts.confirmArchive'))) return;
      const title = element.closest('.studio-row')?.querySelector('[data-studio-item-title]')?.textContent;
      if (operation === 'purge' && !window.confirm(t('studio.trash.confirmPurge', { title }))) return;
      element.disabled = true;
      try {
        await api.post(`/designs/designs/${encodeURIComponent(element.dataset.id)}/${operation}`);
      } finally {
        await refreshStudio('drafts', 'trash');
        if (element.isConnected) element.disabled = false;
      }
    }],
    // Xóa nhiều bản nháp đã chọn: gọi lần lượt endpoint lưu trữ, rồi tải lại danh sách dù có lỗi giữa chừng.
    [["delete-selected-drafts", "purge-selected-drafts"], async (action, element) => {
      if (element.disabled) return;
      const section = element.closest('.studio-space__section');
      const ids = [...section.querySelectorAll('[data-draft-select]:checked')].map(box => box.value);
      const purge = action === 'purge-selected-drafts';
      if (!ids.length || !window.confirm(t(purge ? 'studio.trash.confirmPurgeMany' : 'studio.drafts.confirmDeleteMany', { count: ids.length }))) return;
      element.disabled = true;
      try {
        for (const id of ids) await api.post(`/designs/designs/${encodeURIComponent(id)}/${purge ? 'purge' : 'archive'}`);
      } finally {
        await refreshStudio('drafts', 'trash');
      }
    }],
    [["renew-gift"], async (action, element) => {
      if (!window.confirm(t("studio.gifts.confirmRenew", { days: Number(element.dataset.days) }))) return;
      element.disabled = true;
      try {
        await api.post(`/gifts/gifts/mine/${encodeURIComponent(element.dataset.id)}/renew`, { expectedExpiresAt: element.dataset.expiry });
        await refreshStudio('gifts');
      } finally { if (element.isConnected) element.disabled = false; }
      return;
    }],
    [["archive-gift", "restore-gift-list"], async (action, element) => {
      const archived = action === "archive-gift";
      if (archived && !window.confirm(t("studio.gifts.confirmArchive"))) return;
      element.disabled = true;
      try {
        await api.post(`/gifts/gifts/mine/${encodeURIComponent(element.dataset.id)}/archive`, { archived });
        await refreshStudio('gifts');
      } finally { if (element.isConnected) element.disabled = false; }
      return;
    }],
    [["studio-receipt"], async (_action, element) => {
      if (element.disabled) return;
      element.disabled = true;
      try {
        const { receipt } = await api.get('/checkout/payments/orders/' + encodeURIComponent(element.dataset.id) + '/receipt');
        if (element.isConnected) openModal(`<h2>${text('payment.receipt.title', { receipt: receipt.receiptNo })}</h2>
          <p>${e(receipt.templateTitle)}</p><p>${text('payment.receipt.amount', { amount: { format: 'currency', value: receipt.amountVnd } })}</p>
          <p>${text('payment.receipt.reference', { reference: receipt.transactionReference })}</p>`);
      } finally { if (element.isConnected) element.disabled = false; }
    }],
    [["card-plan-addon"], async (_action, element) => {
      const { openCardPlanDialog } = await import('../features/card-plan/plan-dialog.js');
      const request = (path, body, options) => (body === undefined ? api.get(path, options) : api.post(path, body, options));
      const outcome = await openCardPlanDialog({ request, designId: element.dataset.designId, mode: 'addon' });
      if (outcome === 'paid') await refreshStudio('gifts');
    }],
    [["recipient-results"], async (action, element) => {
      openModal(`<div data-recipient-results-host data-gift-id="${e(giftId(element) || '')}"></div>`);
      const { mountRecipientResults } = await import("../features/gifts/recipient-results.js");
      await mountRecipientResults(modal.querySelector("[data-recipient-results-host]"), element.dataset.id);
      return;
    }],
    [["gift-inbox"], async (action, element) => {
      const endpoint = `/gifts/gifts/mine/${encodeURIComponent(element.dataset.id)}/replies`;
      const { replies } = await api.get(endpoint);
      if (!element.isConnected) return;
      openModal(`<h2>${text('gift.inbox.title')}</h2><label class="inbox-filter"><input type="checkbox"/> ${text('gift.inbox.unread')}</label>
        <p class="inbox-status" role="status"></p><div class="reply-list"></div>`);
      setDisposeInbox(mountInbox(modal.querySelector(".dialog"), {
        replies, renderReplies,
        markRead: ids => api.post(endpoint + "/read", { ids }),
        onUnreadCount: count => {
          if (element.isConnected) setText(element.querySelector("[data-unread-count]"), count ? message('studio.gifts.unread', { count }) : '');
        },
      }));
      return;
    }],
    [["duplicate-design"], async (action, element) => {
      element.disabled = true;
      try {
        const result = await api.post(
          `/designs/designs/${encodeURIComponent(element.dataset.id)}/duplicate`,
          { mutationId: crypto.randomUUID() },
        );
        navigate(`/design/${result.design.id}`);
      } finally {
        element.disabled = false;
      }
      return;
    }],
    [["copy-link"], async (action, element) => {
      return copyGiftLink(element);
    }],
    [["share-gift"], async (action, element) => {
      try {
        const id = giftId(element);
        if (id) trackGiftAction('share_opened', id);
        await navigator.share({ url: element.dataset.value });
        if (id) trackGiftAction('share_completed', id);
      } catch (error) {
        if (error.name !== "AbortError") await copyGiftLink(element);
      }
      return;
    }],
    [["qr"], async (action, element) => {
      const link = element.dataset.value;
      const generation=getRenderGeneration(),{giftQrDataUrl}=await import('../features/gifts/qr.js');
      if(generation!==getRenderGeneration()||!element.isConnected)return;
      const url = giftQrDataUrl(link);
      openModal(
        `<div class="qr-modal" data-copy-container data-gift-id="${e(giftId(element) || '')}"><h2>${text('gift.qr.title')}</h2><p>${text('gift.qr.hint')}</p><img class="qr-image" src="${e(url)}" ${attr('alt', 'gift.qr.alt')}/><a class="btn btn--dark btn--wide" href="${e(url)}" download="momevia-qr.gif">${text('gift.qr.download')}</a>
          ${buttonMarkup({ class: 'btn btn--outline btn--wide', 'data-action': 'copy-link', 'data-value': link }, icon("copy", 17) + ' ' + text('studio.gifts.copy'))}
          <label class="field" data-copy-fallback hidden><span>${text('gift.share.link')}</span>${inputMarkup({ 'data-copy-value': true, readonly: true, value: link })}</label>
        </div>`,
      );
      return;
    }],
  ];
}
