import { createReplyAuthorStore, forgetUnusedSelfReplyContext, rememberSelfReplyContext, replyScope } from './reply-author-store.js';
import { mountReplyAuthorDialog } from './reply-author-dialog.js';
import { submitReplyIntent } from './reply-intent.js';

export { readSelfReplyContext } from './reply-author-store.js';

export function createRecipientReplies({ api, endpoint, query, slug, giftId, receiptId, selfReceipt, onClosed }) {
  const repliesEndpoint = endpoint + '/replies';
  const store = createReplyAuthorStore(replyScope(giftId, receiptId));
  const changes = new Set();
  const availability = new Set();
  let lastSendUnavailable = false;
  async function post(path, body, signal) {
    try { return await api.post(repliesEndpoint + path + query, body, { signal }); }
    catch (error) {
      if (['GIFT_EXPIRED', 'GIFT_REVOKED'].includes(error.code)) onClosed?.(error);
      throw error;
    }
  }
  const own = {
    hasProof: () => store.proofs().length > 0,
    async list(signal) {
      const replies = [];
      for (const proof of store.proofs()) {
        try {
          const result = await post('/author', proof, signal);
          if (!signal?.aborted && result?.reply?.id && result.author) {
            store.confirm(proof.intentId);
            replies.push({ ...result, intentId: proof.intentId });
          }
        } catch (error) {
          if (![404, 405].includes(error.status)) throw error;
        }
      }
      return replies.sort((a, b) => b.reply.createdAt.localeCompare(a.reply.createdAt));
    },
    async edit(item, message, signal) {
      const editKey = store.editKeyFor(item.intentId);
      if (!editKey) throw Object.assign(new Error('Missing reply key'), { status: 404 });
      const result = await post('/' + encodeURIComponent(item.reply.id) + '/edit',
        { editKey, message, expectedRevision: item.author.revision }, signal);
      if (result?.reply?.id !== item.reply.id || !result.author) throw new Error('Unexpected reply update');
      for (const change of changes) change(result.reply);
      return { ...result, intentId: item.intentId };
    },
  };
  return {
    async send(input, signal) {
      const result = await submitReplyIntent(replyScope(slug, receiptId), input, body => post('', body, signal), {
        authorStore: store,
        onRemember: selfReceipt ? () => rememberSelfReplyContext(slug, { giftId, receiptId, receiptToken: selfReceipt }) : undefined,
      });
      lastSendUnavailable = !result.author;
      if (lastSendUnavailable && selfReceipt) forgetUnusedSelfReplyContext(slug, giftId, receiptId);
      for (const show of availability) show(lastSendUnavailable);
      return result;
    },
    author: {
      hasProof: own.hasProof,
      mount(host, options) {
        const show = mountReplyAuthorDialog(host, { ...options, own });
        if (!show) return;
        show(lastSendUnavailable);
        availability.add(show);
        options.signal.addEventListener('abort', () => availability.delete(show), { once: true });
      },
    },
    onEdit(listener, signal) {
      changes.add(listener);
      signal.addEventListener('abort', () => changes.delete(listener), { once: true });
    },
  };
}
