import { html } from '../../render/paint.js';
import { selectControl } from '../../../../ui/select.js';
import { icon } from '../icons.js';

const sectionIcons = { card: 'content', 'card-item': 'card', 'card-paper': 'card', 'card-stickers': 'stickers', 'envelope-stickers': 'stickers',
  cover: 'envelope', music: 'music', 'loose-paper': 'card', 'card-utilities': 'utilities', seal: 'stamp' };

export const itemSections = Object.freeze({ card: 'card-item', paper: 'loose-paper', record: 'sound', photo: 'photos', video: 'video', sticker: 'stickers', gift: 'gift', countdown: 'countdown' });

export function sectionPicker({ label, options, current, onSelect }) {
  const group = html('div', 'cs-subnav');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  const select = selectControl({ label, options, value: current, onChange: onSelect });
  select.classList.add('cs-subnav__select');
  for (const [id, name] of options) {
    const button = html('button', 'cs-subnav__button', icon(sectionIcons[id] ?? id, 18), html('span', '', name));
    button.type = 'button';
    button.dataset.subTab = id;
    button.setAttribute('aria-pressed', String(current === id));
    button.addEventListener('click', () => onSelect(id));
    group.append(button);
  }
  group.append(select);
  return group;
}
