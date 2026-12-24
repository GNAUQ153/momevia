import { message, setAttr, setText } from '../../../core/i18n.js';
import { CARD_LIMITS, CARD_SIZE, cardPages, pageViewCard } from '../../../shared/card-studio/model.js';
import { CardView } from '../render/card.js';
import { html } from '../render/paint.js';
import { ControlSet } from './controls.js';
import { icon } from './icons.js';
import { pageSettings } from './panels/page-panel.js';

// Ảnh thu nhỏ rộng 40px theo tỉ lệ thiệp 600 × 840 (khớp .cs-card-pages__page).
const THUMB_SCALE = 40 / CARD_SIZE.width;
// Vẽ lại ảnh thu nhỏ khi trang ngừng đổi một nhịp, để kéo, gõ chữ trên thiệp không bị chậm.
const REPAINT_MS = 400;

/**
 * Dải trang dưới canvas của thiệp chúc nhiều trang: ảnh thu nhỏ từng trang (bấm để chuyển trang), nút Thêm trang
 * và bảng Tùy chọn trang (tên, thứ tự, nhân bản, xoá, thêm theo mẫu, hiệu ứng chuyển trang).
 * Thay cho phần quản lý trang từng nằm trong bảng Nội dung.
 * @param {{ api: object, signal: AbortSignal, assetUrl: (id: string) => string, text: (element: object) => string,
 *   onSelect: (id: string) => void }} options
 */
export function pageStrip({ api, signal, assetUrl, text, onSelect }) {
  const list = html('div', 'cs-card-pages__list');
  list.setAttribute('role', 'group');
  setAttr(list, 'aria-label', message('cardStudio.pages.strip'));
  const addLabel = html('span', 'cs-card-pages__label');
  setText(addLabel, message('cardStudio.pages.add'));
  const add = html('button', 'cs-card-pages__add', icon('plus', 18), addLabel);
  add.type = 'button';
  add.dataset.pageAdd = '';
  setAttr(add, 'aria-label', message('cardStudio.pages.add'));
  add.addEventListener('click', () => void api.addPage('blank'), { signal });
  const moreLabel = html('span', 'cs-card-pages__label');
  setText(moreLabel, message('cardStudio.pages.settings'));
  const more = html('button', 'cs-card-pages__more', icon('sliders', 18), moreLabel);
  more.type = 'button';
  more.dataset.pageSettings = '';
  setAttr(more, 'aria-label', message('cardStudio.pages.settings'));
  more.setAttribute('aria-expanded', 'false');

  const set = new ControlSet();
  const heading = html('h3', 'cs-card-pages__heading');
  setText(heading, message('cardStudio.pages.settings'));
  const menu = html('div', 'cs-card-pages__menu', heading, pageSettings(api, set));
  menu.popover = 'auto';
  menu.id = 'cs-card-pages-menu';
  menu.setAttribute('role', 'dialog');
  setAttr(menu, 'aria-label', message('cardStudio.pages.settings'));
  more.popoverTargetElement = menu;
  more.setAttribute('aria-controls', menu.id);
  const element = html('div', 'cs-card-pages', list, add, more, menu);
  element.hidden = true;

  let latest = null;
  let shown = null;
  let shape = '';
  let timer = 0;
  const drawn = new Map();
  const place = () => {
    const anchor = more.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(anchor.right - width, innerWidth - width - 8)) + 'px';
    menu.style.top = Math.max(8, anchor.top - height - 8) + 'px';
  };
  menu.addEventListener('toggle', () => {
    const open = menu.matches(':popover-open');
    more.setAttribute('aria-expanded', String(open));
    if (!open || !latest) return;
    set.update(latest.design);
    place();
  }, { signal });
  globalThis.addEventListener('resize', () => menu.matches(':popover-open') && place(), { passive: true, signal });

  function chip(page, index) {
    const thumb = html('span', 'cs-card-pages__thumb');
    thumb.setAttribute('aria-hidden', 'true');
    const number = html('span', 'cs-card-pages__number', String(index + 1));
    number.setAttribute('aria-hidden', 'true');
    const button = html('button', 'cs-card-pages__page', thumb, number);
    button.type = 'button';
    button.dataset.page = page.id;
    const name = page.title?.trim();
    setAttr(button, 'aria-label', name ? message('cardStudio.pages.named', { number: index + 1, title: name })
      : message('cardStudio.tf.pageNumber', { number: index + 1 }));
    setAttr(button, 'title', name || message('cardStudio.tf.pageNumber', { number: index + 1 }));
    button.addEventListener('click', () => onSelect(page.id), { signal });
    return button;
  }

  // Ảnh thu nhỏ dùng đúng bộ vẽ thiệp (chế độ thumbnail); bỏ bản đồ nhúng, video, âm thanh.
  function paint() {
    timer = 0;
    if (!latest || element.hidden) return;
    const { design, document } = latest;
    const words = JSON.stringify([document.bindings, document.personalization, design.event]);
    for (const button of list.querySelectorAll('[data-page]')) {
      const id = button.dataset.page;
      const card = pageViewCard(design, id);
      const key = words + JSON.stringify(card);
      if (drawn.get(id) === key) continue;
      drawn.set(id, key);
      const node = new CardView({ assetUrl, thumbnail: true, text }).render({ ...design, card });
      for (const media of node.querySelectorAll('iframe, video, audio')) media.remove();
      node.style.transform = `scale(${THUMB_SCALE})`;
      node.style.transformOrigin = '0 0';
      const thumb = button.querySelector('.cs-card-pages__thumb');
      thumb.inert = true;
      thumb.replaceChildren(node);
    }
  }
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });

  return {
    element,
    /** design: thiết kế đầy đủ (có pages); visible: đang soạn thiệp chính của thiệp chúc. */
    sync({ design, document, current, visible }) {
      element.hidden = !visible;
      if (!visible) {
        if (menu.matches(':popover-open')) menu.hidePopover();
        return;
      }
      latest = { design, document };
      const pages = cardPages(design);
      const next = JSON.stringify(pages.map(page => [page.id, page.title ?? '']));
      if (next !== shape) {
        shape = next;
        list.replaceChildren(...pages.map(chip));
        for (const id of drawn.keys()) if (!pages.some(page => page.id === id)) drawn.delete(id);
        for (const id of pages.map(page => page.id)) drawn.delete(id);
      }
      for (const button of list.querySelectorAll('[data-page]')) {
        if (button.dataset.page === current) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
      add.disabled = pages.length >= CARD_LIMITS.pages;
      if (menu.matches(':popover-open')) set.update(design);
      clearTimeout(timer);
      timer = setTimeout(paint, drawn.size ? REPAINT_MS : 0);
      // Đổi trang: cuộn dải (chỉ dải, không cuộn trang web) để thấy trang đang mở.
      if (current !== shown) {
        shown = current;
        const chosen = list.querySelector('[aria-current="page"]');
        if (chosen && (chosen.offsetLeft < list.scrollLeft || chosen.offsetLeft + chosen.offsetWidth > list.scrollLeft + list.clientWidth))
          list.scrollLeft = chosen.offsetLeft - 8;
      }
    },
  };
}
