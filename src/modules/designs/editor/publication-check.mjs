import { requireNamingEnabled } from '../../gifts/recipients.mjs';
import { validateDocument, assetIds } from '../../../../web/js/shared/canvas/index.js';
import { messageBindingLimit } from '../../../../web/js/shared/canvas/schema.js';
import { PREDICTION_KIND } from '../../../../web/js/shared/canvas/scene/prediction.js';
import { invitationTimingIssue } from '../../../../web/js/shared/canvas/scene/invitation.js';
import { visibleBindingKeys } from '../../../../web/js/shared/canvas/scene/personalization.js';
import { canvasError } from '../errors.mjs';
import { serverText } from '../../../shared/locale.mjs';
import { designView } from '../design-views.mjs';
import { hash } from '../document-hash.mjs';

const preflightCopy = (path, code, messageKey, messageParams) => ({
  path, code, message: serverText('vi', messageKey, messageParams), messageKey, messageParams,
});

// Callback đọc dữ liệu có thể đến từ transaction xuất bản, không tự mở repository mới.
// Kho mẫu, Creator và quyền mẫu trả phí đã gỡ: mọi bản nháp Card Studio đều được phép gửi khi đủ nội dung.
export async function checkPublication(design, { getAsset, assetExists, config, delivery, existingPublication, anonymous = false }) {
  if (design.source?.kind === 'template')
    throw canvasError(410, 'LEGACY_DRAFT_RETIRED', 'Bản nháp từ kho mẫu cũ không còn gửi được. Hãy tạo thiết kế mới bằng Card Studio.');
  const blockers = []; const authorization = { status: 'allowed', reasonCodes: [] };
  const { document } = designView(design);
  if (!delivery && document.personalization?.mode !== 'manual' && document.personalization) {
    try { requireNamingEnabled(document.personalization, design.ownerId); } catch { blockers.push(preflightCopy('personalization', 'RECIPIENT_DISABLED', 'recipient.error.disabled')); }
    if (document.personalization.mode === 'list' && !document.personalization.names?.length) blockers.push(preflightCopy('personalization.names', 'RECIPIENT_LIST_REQUIRED', 'recipient.error.list'));
  }
  try { validateDocument(document, { mode: 'publish', requiredBindings: [] }); }
  catch (error) {
    for (const detail of error.details || [{ path: 'document', code: 'INVALID_DOCUMENT', message: error.message }]) {
      const index = /^elements\.(\d+)\.props\.(\w+)$/.exec(detail.path || '');
      if (index && document.elements[Number(index[1])]?.props.kind === PREDICTION_KIND &&
        (index[2] === 'prediction' || ['PREDICTION_CONTENT_REQUIRED', 'PREDICTION_DUPLICATE_CHOICES'].includes(detail.code))) {
        const field = index[2];
        blockers.push(preflightCopy(detail.path, detail.code, detail.code === 'PREDICTION_DUPLICATE_CHOICES' ? 'prediction.duplicate'
          : field === 'prediction' ? 'prediction.chooseRequired' : 'prediction.required',
        { field: { format: 'message', key: `prediction.${field}` } }));
      } else if (detail.code === 'INVALID_INVITATION') {
        blockers.push(preflightCopy(detail.path, detail.code, detail.message));
      } else blockers.push(detail);
    }
  }
  if (document.invitation && !existingPublication) {
    const now = Date.now();
    const eventIssue = invitationTimingIssue(document, now, now + config.giftTtlDays * 86400000);
    if (eventIssue) blockers.push(preflightCopy('invitation', 'INVITATION_TIME', `invitation.error.${eventIssue}`));
  }
  // Chỉ áp dụng cho lượt xuất bản mới; snapshot cũ dùng validation của reader.
  const { bindings, elements } = document;
  const hasContent = elements.some(element => {
    if (element.visible === false || element.opacity === 0) return false;
    if (element.type === 'text') {
      const text = element.props.textBinding ? bindings[element.props.textBinding]?.value : element.props.text;
      return Boolean(text?.trim());
    }
    return element.type !== 'image' || Boolean(element.props.assetId || element.props.caption?.trim());
  });
  if (!hasContent) blockers.push(preflightCopy('document.elements', 'EMPTY_DESIGN', 'editor.preflight.empty'));
  for (const id of assetIds(design.document)) {
    const a = await getAsset(id);
    if (!a || a.ownerId !== design.ownerId || a.status !== 'ready' || !assetExists(a))
      blockers.push(preflightCopy(`assets.${id}`, 'ASSET_NOT_READY', 'editor.preflight.asset'));
  }
  const values = design.document.bindings;
  const predictionStory = elements.some(e => e.type === 'interaction' && e.props.kind === PREDICTION_KIND && e.visible !== false && e.opacity !== 0);
  const visibleBindings = visibleBindingKeys(document);
  for (const [key, max] of [['recipientName', 60], ['senderName', 60], ['message', messageBindingLimit(document)]]) {
    if (key === 'recipientName' && (delivery || (document.personalization && document.personalization.mode !== 'manual'))) continue;
    // Gửi ẩn danh: máy chủ thay tên người gửi bằng bí danh nên không bắt buộc nhập tên.
    if (key === 'senderName' && anonymous) continue;
    // Tương tác dự đoán dùng hai kết thúc thay cho lời chúc chung không hiển thị.
    if (key === 'message' && predictionStory && !visibleBindings.has(key)) continue;
    const v = values[key]?.value;
    if (typeof v !== 'string' || !v.trim() || v.length > max)
      blockers.push(preflightCopy(`bindings.${key}`, 'BINDING_REQUIRED', 'editor.preflight.binding',
        { binding: { format: 'message', key: `catalog.personalization.${key}` }, max }));
  }
  return { designId: design.id, revision: design.revision, documentHash: hash(design.document), authorization, canPublish: blockers.length === 0,
    blockers, warnings: [], summary: { sceneCount: document.scenes.length, assetCount: assetIds(document).length } };
}
