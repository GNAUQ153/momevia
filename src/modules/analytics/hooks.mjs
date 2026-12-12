import { receiptFor } from '../gifts/recipients.mjs';
import { sourceCard, randomId } from './service.mjs';

export const sessionFrom = req => req.headers['sec-fetch-site'] === 'same-origin' && req.headers.origin
  ? req.headers['x-momevia-journey-session'] : undefined;
export function recordDraft(service, req, result, input) {
  const design = result.design;
  if (design?.purpose === 'creator') return;
  const sourceTrial = input?.trialId ?? input?.mutationId;
  const cardStudio = input?.editor === 'card';
  const trial = (input?.trialBindings || cardStudio) && randomId(sourceTrial) && req.headers['x-momevia-journey-trial'] === sourceTrial
    ? sourceTrial : null;
  const card = sourceCard(design);
  const options = { session: sessionFrom(req), at: design.createdAt };
  service.analytics?.record('draft_created', design.id, card, { ...options, related: trial });
  // Cùng mã với lượt khách bắt đầu trên trình duyệt. Khóa sự kiện không đổi khi tải lại,
  // đổi phiên hoặc đăng nhập. Ghi lại ở bước tạo nháp đề phòng mất lượt gửi ban đầu.
  if (cardStudio) service.analytics?.record('card_started', trial || design.id, card, options);
  // Chỉ luồng cũ lưu nội dung ngay khi tạo. Studio lưu sau khi đồng bộ tệp thành công.
  if (trial && input.trialBindings) service.analytics?.record('draft_saved', design.id, card, { at: design.createdAt });
}

export function recordGiftResponse(service, req, slug, type, { id, token, at } = {}) {
  const session = sessionFrom(req);
  if (!randomId(session)) return;
  service.analytics?.run(async () => {
    const gift = await service.validateSlug(slug);
    // The committed operation identifies a retry even if its browser session has changed.
    const operation = type === 'rsvp_sent' ? receiptFor(gift, token)?.id : id;
    if (typeof operation !== 'string' || !/^[a-f\d-]{36}$/i.test(operation) || !at) return;
    const committed = type === 'rsvp_sent' ? operation + ':' + at : operation;
    await service.analytics.write(type, gift.id, sourceCard(gift), { session, operation: committed, at });
  });
}
