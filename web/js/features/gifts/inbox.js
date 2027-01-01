import { message, setText, text } from '../../core/i18n.js';

// Lời đáp dài hơn 4 dòng thu gọn lại, có nút Xem tiếp / Thu gọn; lời đáp ngắn giữ nguyên, không có nút.
export function collapseLongReplies(list) {
  for (const body of list.querySelectorAll('.reply-item p')) {
    body.dataset.collapsed = '';
    if (body.scrollHeight <= body.clientHeight + 1) {
      delete body.dataset.collapsed;
      continue;
    }
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'reply-item__more';
    const update = () => {
      const collapsed = Object.hasOwn(body.dataset, 'collapsed');
      toggle.setAttribute('aria-expanded', String(!collapsed));
      setText(toggle, message(collapsed ? 'gift.inbox.more' : 'gift.inbox.less'));
    };
    toggle.addEventListener('click', () => {
      body.toggleAttribute('data-collapsed');
      update();
    });
    update();
    body.after(toggle);
  }
}

export function mountInbox(dialog, { replies, renderReplies, markRead, onUnreadCount }) {
  const list = dialog.querySelector('.reply-list');
  const filter = dialog.querySelector('.inbox-filter input');
  const status = dialog.querySelector('.inbox-status');
  const seen = new Set();
  let saving = false;
  async function markVisible() {
    if (saving || !seen.size) return;
    saving = true;
    const ids = [...seen].slice(0, 100);
    ids.forEach(id => seen.delete(id));
    try {
      const { unreadCount } = await markRead(ids);
      for (const reply of replies) if (ids.includes(reply.id)) reply.unread = false;
      onUnreadCount(unreadCount);
      if (dialog.isConnected) setText(status, unreadCount ? message('gift.inbox.unreadCount', { count: unreadCount }) : '');
    } catch {
      if (dialog.isConnected) setText(status, message('gift.inbox.readFailed'));
    } finally {
      saving = false;
      if (dialog.isConnected && seen.size) void markVisible();
    }
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (document.hidden || !entry.isIntersecting || entry.intersectionRatio < .15) continue;
      observer.unobserve(entry.target);
      seen.add(entry.target.dataset.unreadReply);
    }
    void markVisible();
  }, { root: dialog, threshold: .15 });
  function show() {
    observer.disconnect();
    const visible = filter.checked ? replies.filter(reply => reply.unread) : replies;
    list.innerHTML = visible.length ? renderReplies(visible, true)
      : `<p>${text(filter.checked ? 'gift.inbox.emptyUnread' : 'gift.inbox.empty')}</p>`;
    list.querySelectorAll('[data-unread-reply]').forEach(item => observer.observe(item));
    collapseLongReplies(list);
  }
  filter.addEventListener('change', show);
  const onVisibility = () => { if (!document.hidden && dialog.isConnected) show(); };
  document.addEventListener('visibilitychange', onVisibility);
  show();
  return () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
