import { html } from '../../render/paint.js';
import { selectControl } from '../../../../ui/select.js';
import { icon } from '../icons.js';

const sectionIcons = { card: 'content', 'card-item': 'card', 'card-paper': 'card', 'card-stickers': 'stickers', 'envelope-stickers': 'stickers',
  cover: 'envelope', music: 'music', 'loose-paper': 'card', 'card-utilities': 'utilities', seal: 'stamp' };

export const itemSections = Object.freeze({ card: 'card-item', paper: 'loose-paper', record: 'sound', photo: 'photos', video: 'video', sticker: 'stickers', gift: 'gift', countdown: 'countdown' });

// options: [id, tên, tên nhóm?]. Tên nhóm hiện thành tiêu đề nhỏ phía trên các nút cùng nhóm (và <optgroup> ở ô chọn).
// variant 'tabs': thanh gạt gọn không biểu tượng, bám đầu bảng khi cuộn (dùng cho nhóm Thiết kế).
export function sectionPicker({ label, options, current, onSelect, variant }) {
  const group = html('div', variant === 'tabs' ? 'cs-subnav cs-subnav--tabs' : 'cs-subnav');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  const select = selectControl({ label, options, value: current, onChange: onSelect });
  select.classList.add('cs-subnav__select');
  let heading = null;
  for (const [id, name, section] of options) {
    if (section && section !== heading) group.append(html('p', 'cs-subnav__heading', section));
    heading = section ?? null;
    const symbol = variant === 'tabs' ? null : icon(sectionIcons[id] ?? id, 18);
    const button = html('button', 'cs-subnav__button', symbol, html('span', '', name));
    button.type = 'button';
    button.dataset.subTab = id;
    button.setAttribute('aria-pressed', String(current === id));
    button.addEventListener('click', () => onSelect(id));
    group.append(button);
  }
  group.append(select);
  return group;
}
