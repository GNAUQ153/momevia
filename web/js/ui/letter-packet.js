import { message, setText } from '../core/i18n.js';

function make(tag, className) {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

export function createLetterPacket() {
  const desk = make('div', 'letter-desk');
  desk.setAttribute('aria-hidden', 'true');
  const packet = make('div', 'letter-packet');
  const insert = make('div', 'letter-packet__insert');
  const flap = make('div', 'letter-packet__flap');
  const pocket = make('div', 'letter-packet__pocket');
  const seal = make('div', 'letter-packet__seal');
  const initials = make('span', 'letter-packet__initials');
  seal.append(initials);
  packet.append(insert, pocket, flap, seal);
  const address = make('div', 'letter-address');
  const prefix = make('span', 'letter-address__label');
  const name = make('strong', 'letter-address__name');
  setText(prefix, message('sender.wrap.dedication'));
  address.append(prefix, name);
  desk.append(packet, address);
  return {
    desk, packet, flap, insert, seal,
    update(options, recipient) {
      for (const [key, value] of Object.entries(options)) desk.dataset[key] = value;
      setText(name, recipient || message('sender.wrap.unnamed'));
      const words = recipient.trim().split(/\s+/u).filter(Boolean);
      const letters = words.length > 1 ? [words[0], words.at(-1)] : words;
      initials.textContent = letters.map(word => [...word][0]?.toLocaleUpperCase() || '').join('') || 'M';
    },
  };
}
