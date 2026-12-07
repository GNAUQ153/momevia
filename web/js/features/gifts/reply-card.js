import { setText, message } from '../../core/i18n.js';
import { icon } from '../card-studio/studio/icons.js';

export function replyCopy(config, key, fallback) {
  return config?.[key]?.trim() || fallback;
}

export function decorateReplyCard(panel, config) {
  const document = panel.ownerDocument;
  panel.classList.add('reply-card');
  panel.dataset.replyPattern = config?.pattern ?? 'none';
  panel.dataset.replyBorder = config?.border ?? 'double';
  const divider = document.createElement('div');
  divider.className = 'reply-card__divider';
  divider.setAttribute('aria-hidden', 'true');
  const heading = panel.querySelector('h2');
  const intro = heading?.nextElementSibling;
  (intro?.matches('p:not([role])') ? intro : heading)?.after(divider);
  const symbol = config?.icon ?? 'envelope';
  if (symbol !== 'none') {
    const ornament = document.createElement('div');
    ornament.className = 'reply-card__ornament';
    ornament.setAttribute('aria-hidden', 'true');
    ornament.append(icon(symbol, 25));
    panel.prepend(ornament);
  }
  panel.querySelector('.reply-card__submit')?.prepend(icon('send', 18));
}

export function showReplySent(status) {
  status.classList.add('reply-card__sent');
  status.replaceChildren(icon('envelope', 25));
  const label = status.ownerDocument.createElement('span');
  setText(label, message('cardStudio.replyCard.sent'));
  status.append(label);
}
