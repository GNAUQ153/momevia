import { displayRecipient } from '../../shared/delivery/recipient-naming.js';

// Nội dung chữ của element: chữ gắn binding lấy từ document.bindings (cá nhân hoá), còn lại lấy chữ của element.
export function cardText(document, element) {
  const binding = element.props.binding;
  if (!binding || binding === 'none') return element.props.text;
  const event = document.cardStudio?.event ?? {};
  let value;
  switch (binding) {
    case 'recipientName': value = displayRecipient(document); break;
    case 'eventDate': value = event.date?.split('-').reverse().join('/'); break;
    case 'eventDay': value = event.date && String(Number(event.date.slice(-2))); break;
    case 'eventMonth': {
      const date = new Date(event.date + 'T12:00:00Z');
      if (Number.isFinite(date.getTime())) value = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(date);
      break;
    }
    case 'eventTime': value = event.time; break;
    case 'eventAddress': value = event.mapQuery?.trim() || event.place; break;
    default: value = document.bindings?.[binding]?.value;
  }
  return value ? value + (element.props.suffix ?? '') : '';
}
