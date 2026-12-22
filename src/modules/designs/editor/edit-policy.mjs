import { canonicalStringify } from '../../../../web/js/shared/canvas/index.js';
import { canvasError } from '../errors.mjs';

const copy = value => structuredClone(value);

// Chính sách khóa được kiểm tra lại trong callback lưu của repository.
// Vùng ngày/địa điểm sự kiện chỉ có ở mẫu thiệp mời cũ (đã gỡ); Card Studio quản lý sự kiện trong cardStudio.
export function enforceEditPolicy(current, document) {
  if (document.invitation) throw canvasError(403, 'INVITATION_SOURCE_UNSUPPORTED', 'invitation.error.source');
  // Khóa của server là bắt buộc; giao diện không được tự nới lỏng.
  for (const [id, rule] of Object.entries(current.policy?.lockedElements || {})) {
    const before = current.document.elements.find(e => e.id === id); const after = document.elements.find(e => e.id === id);
    const permitted = Array.isArray(rule.editableProps) ? rule.editableProps : [];
    if (!before || !after) throw canvasError(403, 'LOCKED_ELEMENT', 'Không được xóa vùng khóa của mẫu.');
    const beforeScene = current.document.scenes.find(scene => scene.elementIds.includes(id));
    const afterScene = document.scenes.find(scene => scene.elementIds.includes(id));
    if (beforeScene?.id !== afterScene?.id) throw canvasError(403, 'LOCKED_ELEMENT', 'Không được chuyển vùng khóa sang cảnh khác.');
    const a = copy(before); const b = copy(after);
    for (const key of permitted) { delete a.props[key]; delete b.props[key]; }
    if (canonicalStringify(a) !== canonicalStringify(b)) throw canvasError(403, 'LOCKED_ELEMENT', 'Vùng này không được phép chỉnh sửa.');
  }
}
