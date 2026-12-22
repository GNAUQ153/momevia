import { publicDocument } from '../../../../web/js/shared/canvas/index.js';
import { publicInvitation } from '../../../../web/js/shared/canvas/scene/invitation.js';
import { giftStatus } from '../access.mjs';
import { effectiveSnapshot, eventVersion } from '../event-corrections.mjs';

export function giftSummary(gift) {
  return { id: gift.id, slug: gift.slug, title: gift.title || gift.templateTitle, templateId: gift.templateId, templateTitle: gift.title || gift.templateTitle,
    theme: gift.theme, recipientMode: gift.recipientMode || 'manual', recipientCount: gift.recipients?.length || 0, recipientName: gift.recipientName, senderName: gift.senderName, replyCount: gift.replyCount,
    ...(gift.deliveryMode ? { deliveryMode: gift.deliveryMode } : {}),
    createdAt: gift.createdAt, expiresAt: gift.expiresAt, status: giftStatus(gift) };
}
export function publicGiftView(gift) {
  const base = { ...giftSummary(gift), message: gift.message, photoUrl: gift.imageFile ? `/api/gifts/gifts/${gift.slug}/photo` : null };
  if (gift.documentSnapshot) {
    base.runtimeVersion = gift.runtimeVersion; base.schemaVersion = gift.documentSnapshot.schemaVersion;
    base.documentSnapshot = publicDocument(effectiveSnapshot(gift));
    // Reader cũ vẫn đọc được Canvas: dữ liệu sự kiện có contract riêng ở API.
    const invitation = publicInvitation(base.documentSnapshot);
    if (invitation) {
      base.invitation = invitation;
      base.eventVersion = eventVersion(gift);
    }
    delete base.documentSnapshot.invitation;
  }
  return base;
}
