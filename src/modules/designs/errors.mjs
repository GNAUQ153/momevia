import { canvasError } from '../../shared/canvas-errors.mjs';

export { canvasError, fields, revision, uuid } from '../../shared/canvas-errors.mjs';

export function owned(record) {
  if (!record || record.archivedAt) throw canvasError(404, 'DESIGN_NOT_FOUND', 'Không tìm thấy thiết kế.');
  return record;
}
