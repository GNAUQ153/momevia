import { trackRecipientOpen } from '../features/analytics/journey.js';
import { readRecipientSession, requestReader } from '../features/gifts/reader-request.js';
import { api } from '../core/api.js';
import { text } from '../core/i18n.js';
import { isModuleLoadError } from '../core/module-load.js';
import { icon } from '../ui/icons.js';

export async function mountReaderRoute({
  id, main, modal, isCurrent, showClosedGift, render, openModal, navigate, setController, setModalDisposer, isAdmin = async () => false,
}) {
  const lifetime = new AbortController();
  // Hỏi vai trò song song với tải thiệp để không làm chậm lúc mở.
  const adminCheck = isAdmin().catch(() => false);
  const giftEndpoint = `/gifts/gifts/${encodeURIComponent(id)}`;
  const search = new URLSearchParams(location.search);
  const invite = search.get("invite");
  let query = invite ? `?invite=${encodeURIComponent(invite)}` : "";
  const shareQuery = query;
  setController({ dispose: () => lifetime.abort() });
  const closed = error => {
    if (lifetime.signal.aborted || !isCurrent()) return;
    if (error.status === 410) showClosedGift(error);
    else if (error.code === 'GIFT_PASSWORD_REQUIRED') void render();
  };
  const hasInitialReceipt = search.has('r');
  const initialReceipt = search.get('r');
  const receiptQuery = token => {
    const params = new URLSearchParams(query);
    params.set('r', token);
    return '?' + params;
  };
  let receipt = hasInitialReceipt ? initialReceipt : readRecipientSession(id).token;
  let retryWithoutSavedReceipt = !hasInitialReceipt && Boolean(receipt);
  if (hasInitialReceipt || receipt) query = receiptQuery(receipt);
  const loadGift = async () => {
    try {
      const result = await requestReader(api, giftEndpoint, query, lifetime.signal);
      retryWithoutSavedReceipt = false;
      return result;
    }
    catch (error) {
      if (!retryWithoutSavedReceipt || error.messageKey !== 'recipient.error.receipt') throw error;
      // Discard a stale implicit receipt for this request. Explicit recipient links stay authoritative.
      receipt = '';
      retryWithoutSavedReceipt = false;
      query = shareQuery;
      return requestReader(api, giftEndpoint, query, lifetime.signal);
    }
  };
  let { gift } = await loadGift().catch(async error => {
    if (error.code !== 'GIFT_PASSWORD_REQUIRED') throw error;
    const { openGiftPasswordGate } = await import('../features/gifts/password-gate.js');
    return openGiftPasswordGate(main, {
      signal: lifetime.signal,
      unlock: async password => {
        await api.post(`${giftEndpoint}/unlock${query}`, { password }, { signal: lifetime.signal });
        return loadGift();
      },
    });
  });
  let gateTools;
  if (gift.recipientMode === 'self' || gift.deliveryMode === 'roster' || gift.deliveryMode === 'single') {
    gateTools = await import('../features/gifts/recipient-gate.js');
    if (gift.nameRequired) {
      const roster = gift.deliveryMode === 'roster' ? gift : null;
      receipt = await gateTools.openRecipientGate(main, { slug: id,
        endpoint: `${giftEndpoint}${roster ? '/roster/open' : '/recipient'}${shareQuery}`, api, signal: lifetime.signal, roster });
      query = receiptQuery(receipt);
      ({ gift } = await loadGift());
    }
  }
  if (!isCurrent()) return;
  let checking = false;
  const recheck = async () => {
    if (checking || document.visibilityState !== "visible" || lifetime.signal.aborted) return;
    checking = true;
    try {
      const status = await api.get(`${giftEndpoint}/status${query}`, { signal: lifetime.signal });
      if (!lifetime.signal.aborted && isCurrent() && (status.eventVersion || 0) !== (gift.eventVersion || 0)) await render();
    } catch (error) { closed(error); }
    finally { checking = false; }
  };
  const trackOpen = event => {
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    if (event.target.closest?.('.recipient-player-host, #recipient-card, [data-rsvp-host], [data-card-reply], .cs-reply-dialog')) trackRecipientOpen(event, giftEndpoint, query);
  };
  main.addEventListener('click', trackOpen, { signal: lifetime.signal, capture: true });
  main.addEventListener('keydown', trackOpen, { signal: lifetime.signal, capture: true });
  document.addEventListener("visibilitychange", recheck, { signal: lifetime.signal });
  const poll = setInterval(recheck, 15000);
  lifetime.signal.addEventListener("abort", () => clearInterval(poll), { once: true });
  if (!isCurrent() || lifetime.signal.aborted) return;
  const preloads = document.getElementById('reader-player-preloads');
  if (preloads instanceof HTMLTemplateElement) {
    document.head.append(preloads.content);
    preloads.remove();
  }
  const card = Boolean(gift.documentSnapshot?.cardStudio);
  const invitation = card && gift.documentSnapshot.cardStudio.mode === 'invitation';
  // Gửi qua hộp thoại quyền truy cập: lựa chọn lúc xuất bản quyết định có hiện biểu mẫu.
  // Thiệp cũ không dùng hộp thoại này giữ thiết lập trong bản thiết kế.
  const replyEnabled = card && !invitation &&
    (gift.deliveryMode || gift.recipientMode === 'self' || gift.documentSnapshot.cardStudio.event?.reply);
  // Tài khoản quản trị chỉ xem thiệp và đọc lời hồi đáp; máy chủ cũng chặn gửi từ phiên admin.
  const adminViewer = card && await adminCheck;
  if (!isCurrent() || lifetime.signal.aborted) return;
  const replyOpen = replyEnabled && gift.replyPermissions?.canSend;
  const rsvpOpen = invitation && gift.rsvp && gift.replyPermissions?.canSend && gift.documentSnapshot.cardStudio.replyCard?.enabled !== false;
  const canSend = replyOpen && !adminViewer;
  const canRead = replyEnabled && gift.replyPermissions?.canRead;
  const canRsvp = rsvpOpen && !adminViewer;
  const optionalModuleError = error => {
    if (!isModuleLoadError(error)) throw error;
    return null;
  };
  const [{ mountCardPlayer, mountRetiredPlayer }, rsvpModule, replyModule] = await Promise.all([
    import('../features/card-studio/player.js'),
    canRsvp ? import('../features/replies/rsvp.js').catch(optionalModuleError) : null,
    canSend || canRead ? import('../features/replies/card-reply.js').catch(optionalModuleError) : null,
  ]);
  if (!isCurrent() || lifetime.signal.aborted) return;
  document.body.classList.add("is-playing-gift");
  const correction = gift.eventVersion > 0 ? `<p role="status">${text('gift.correction.notice')}</p>` : '';
  // Thiệp Card Studio: lớp riêng để phông nền của thiệp phủ kín trang (CSS trong recipient-layout.css).
  main.innerHTML = `<section class="section recipient-section${card ? ' recipient-section--card' : ''}"><div class="container recipient-shell">${correction}<div id="canvas-public-player" class="recipient-player-host"></div></div></section>`;
  const host = document.getElementById("canvas-public-player");
  const mountUnavailableResponse = container => {
    const notice = document.createElement('p');
    notice.setAttribute('role', 'status');
    notice.innerHTML = text(invitation ? 'system.error.request' : 'gift.reply.loadFailed');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn--outline';
    retry.innerHTML = text('system.error.reload');
    retry.addEventListener('click', () => location.reload(), { signal: lifetime.signal });
    container.append(notice, retry);
    return true;
  };
  const mountAdminNotice = container => {
    const notice = document.createElement('p');
    notice.className = 'recipient-admin-notice';
    notice.setAttribute('role', 'status');
    notice.innerHTML = text('gift.reply.adminViewOnly');
    container.append(notice);
    return true;
  };
  const single = gift.deliveryMode === 'single';
  let responseToken = single ? new URLSearchParams(query).get('r') : null;
  const mountRsvpHere = rsvpModule ? container => {
    rsvpModule.mountRsvp(container, gift.rsvp, {
      config: gift.documentSnapshot.cardStudio.replyCard,
      recipientName: single ? gift.rsvpName : gift.recipientName, collectName: single,
      eventAt: gift.rsvpEventAt ?? gift.invitation?.eventAt,
      submit: async (status, note, name) => {
        const payload = { status, ...(note ? { note } : {}) };
        if (single) {
          responseToken ||= gateTools.recipientSession(id) || gateTools.newRecipientToken();
          gateTools.rememberRecipientToken(id, responseToken);
          Object.assign(payload, { token: responseToken, name });
        }
        const { rsvp } = await api.post(`${giftEndpoint}/rsvp${query}`, payload, { signal: lifetime.signal });
        if (single) query = receiptQuery(responseToken);
        return rsvp;
      },
      signal: lifetime.signal, onClosed: closed,
    });
    return true;
  } : canRsvp ? mountUnavailableResponse : rsvpOpen && adminViewer ? mountAdminNotice : undefined;
  // Giữ nguyên phạm vi link mời và mã từng người nhận khi đọc cũng như khi gửi.
  const replyEndpoint = giftEndpoint + '/replies' + (single ? shareQuery : query);
  let reloadReplies;
  const mountReplyHere = replyOpen && adminViewer ? mountAdminNotice : !canSend ? undefined : !replyModule ? mountUnavailableResponse : container => replyModule.mountCardReply(container, { gift, config: gift.documentSnapshot.cardStudio.replyCard, signal: lifetime.signal, closed,
    send: payload => api.post(replyEndpoint, payload, { signal: lifetime.signal }),
    onSent: () => reloadReplies?.(),
  });
  const mountReplyList = !canRead ? undefined : !replyModule ? (canSend ? undefined : mountUnavailableResponse) : container => {
    reloadReplies = replyModule.mountReaderReplies(container, { signal: lifetime.signal, closed,
      load: () => api.get(replyEndpoint, { signal: lifetime.signal, cache: 'no-store' }),
    });
  };
  // Người nhận chia sẻ thiệp lên story: chỉ với thiệp mở bằng link thường (server xác nhận qua cờ shareable).
  const shareable = card && gift.shareable && gift.url;
  // compact: bản gọn nằm cùng hàng nút chuyển trang trong khung đọc thiệp nhiều trang.
  const shareButton = compact => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn--outline recipient-share__button' + (compact ? ' recipient-share__button--compact' : '');
    button.innerHTML = `${icon('send', 18)}<span>${text(compact ? 'social.recipientShort' : 'social.recipientLaunch')}</span>`;
    if (compact) button.setAttribute('aria-label', text('social.recipientLaunch'));
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        const { openSocialShare } = await import('../features/gifts/social-share.js');
        if (!button.isConnected || lifetime.signal.aborted) return;
        const dispose = openSocialShare({ openModal, modal, api, slug: id, id: gift.id, url: gift.url,
          recipient: { document: gift.documentSnapshot, statusQuery: query } });
        setModalDisposer(dispose);
      } finally { button.disabled = false; }
    }, { signal: lifetime.signal });
    return button;
  };
  // Thiệp phong thư (Card Studio): cùng bộ render với Studio. Thiệp từ mẫu/Canvas cũ: trình phát cũ đã gỡ.
  const player = card
    ? mountCardPlayer(host, {
      document: gift.documentSnapshot, mode: "public",
      reply: invitation ? mountRsvpHere : mountReplyHere,
      replyList: mountReplyList,
      // Thiệp mời đặt nút chia sẻ ở cuối trang nên không cần gộp vào hàng chuyển trang.
      pageAction: shareable && !invitation ? () => shareButton(true) : undefined,
      assetUrl: assetId => `/api/gifts/gifts/${encodeURIComponent(id)}/assets/${encodeURIComponent(assetId)}${query}`,
    })
    : mountRetiredPlayer(host);
  setController({ dispose: () => { lifetime.abort(); player.dispose(); } });
  if (shareable) {
    const bar = document.createElement('div');
    // Thiệp mời cuộn để đọc chi tiết và RSVP: đặt nút ở cuối trang thay vì nổi đè lên nút RSVP.
    bar.className = 'recipient-share' + (invitation ? ' recipient-share--flow' : '');
    // Chỉ hiện sau lần chạm đầu vào thiệp, để lời nhắc mở phong thư vẫn là điểm chú ý đầu tiên.
    bar.hidden = true;
    const reveal = () => { bar.hidden = false; };
    host.addEventListener('click', reveal, { once: true, signal: lifetime.signal });
    host.addEventListener('keydown', event => { if (['Enter', ' '].includes(event.key)) reveal(); }, { signal: lifetime.signal });
    bar.append(shareButton(false));
    host.after(bar);
  }
  if (gift.recipientMode === 'self' || gift.deliveryMode === 'roster') {
    gateTools.addChangeRecipient(main, id, () => {
      if (!hasInitialReceipt) return void render();
      const url = new URL(location.href);
      url.searchParams.delete('r');
      navigate(url, { replace: true });
    }, { roster: gift.deliveryMode === 'roster' });
  }
  return true;
}
