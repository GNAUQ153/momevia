import { decodePhoto } from '../gifts/photo.mjs';
import { localizedError } from '../../shared/http.mjs';
import { sanitizeText } from '../../shared/security.mjs';
import { contextField, publicGiftPath } from '../../../web/js/shared/support-context.js';
import { withdrawalTopic } from '../../../web/js/shared/privacy-requests.js';

export async function supportContext(data, ticket, baseUrl) {
  const field = ticket.reportKind ? null : contextField(ticket.topic);
  const context = {};
  if (data.orderCode) {
    const code = sanitizeText(data.orderCode, 64);
    if (field !== 'orderCode' || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(code))
      throw localizedError(400, 'errors.support.order');
    context.orderCode = code;
  }
  if (data.giftPath) {
    const path = publicGiftPath(sanitizeText(data.giftPath, 2048), baseUrl);
    if (field !== 'giftPath' || !path) throw localizedError(400, 'errors.support.giftPath');
    context.giftPath = path;
  }
  if (data.photoDataUrl) {
    if (ticket.topic === withdrawalTopic) throw localizedError(400, 'errors.validation');
    try {
      const { bytes, ext } = await decodePhoto(data.photoDataUrl);
      context.photoType = ext === 'jpg' ? 'jpeg' : ext;
      context.photo = bytes.toString('base64');
    } catch (error) {
      if (error.status === 503) throw localizedError(503, 'errors.support.busy');
      throw localizedError(error.status === 413 ? 413 : 400, 'errors.support.photo');
    }
  }
  return Object.keys(context).length ? context : null;
}

export function contextView(context) {
  if (!context) return {};
  const { orderCode, giftPath, photoType, photo } = context;
  return {
    ...(orderCode && { orderCode }),
    ...(giftPath && { giftPath }),
    ...(photo && ['jpeg', 'png', 'webp'].includes(photoType) &&
      { photoDataUrl: 'data:image/' + photoType + ';base64,' + photo.toString('base64') }),
  };
}
