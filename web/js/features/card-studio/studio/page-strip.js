import { message, setAttr, setText, t } from '../../../core/i18n.js';
import { CARD_LIMITS, cardPages, pageViewCard } from '../../../shared/card-studio/model.js';
import { CardView } from '../render/card.js';
import { html } from '../render/paint.js';
import { ControlSet } from './controls.js';
import { icon } from './icons.js';
import { pageSettings } from './panels/page-panel.js';
import { bindListOrder } from './editing/list-order.js';

// Vẽ lại ảnh thu nhỏ khi trang ngừng đổi một nhịp, để kéo, gõ chữ trên thiệp không bị chậm.
const REPAINT_MS = 400;

function pagePreview(api, design, id) {
  const card = pageViewCard(design, id);
  const node = new CardView({ assetUrl: api.assetUrl, thumbnail: true, text: api.text }).render({ ...design, card });
  for (const media of node.querySelectorAll('iframe, video, audio')) media.remove();
  node.inert = true;
  return node;
}

export function bindDetailStrip(strip, api) {
  bindListOrder(strip, {
    selector: '.cs-page-chip.is-custom[data-page]',
    move: (row, target, delta) => {
      const id = row.dataset.page;
      api.moveDetailPage(id.slice('page:'.length), delta);
      [...strip.querySelectorAll('[data-page]')].find(chip => chip.dataset.page === id)?.focus();
    },
  });
}

// Danh sách mọi trang, kể cả trang đã cuộn khỏi dải thu nhỏ. Chỉ dựng khi mở.
export function pageOverview(api, onSelect) {
  const toggle = html('button', 'cs-pages-overview__toggle', icon('templates', 18));
  toggle.type = 'button';
  const label = message('cardStudio.pages.overview');
  setAttr(toggle, 'aria-label', label);
  setAttr(toggle, 'title', label);
  const grid = html('div', 'cs-pages-overview__grid');
  grid.popover = 'auto';
  grid.setAttribute('role', 'dialog');
  setAttr(grid, 'aria-label', label);
  toggle.popoverTargetElement = grid;
  toggle.setAttribute('aria-expanded', 'false');
  grid.addEventListener('toggle', () => {
    const open = grid.matches(':popover-open');
    toggle.setAttribute('aria-expanded', String(open));
    grid.replaceChildren();
    if (!open) return;
    const design = api.document().cardStudio;
    const pages = [...cardPages(design)];
    if (design.mode === 'invitation') pages.unshift(...pages.splice(pages.findIndex(page => page.id === 'main'), 1));
    for (const [index, page] of pages.entries()) {
      const art = html('span', 'cs-pages-overview__preview', pagePreview(api, design, page.id));
      art.setAttribute('aria-hidden', 'true');
      const name = page.title?.trim() || t('cardStudio.tf.pageNumber', { number: index + 1 });
      const item = html('button', 'cs-pages-overview__page', art, html('span', '', name));
      item.type = 'button';
      if (api.pageId() === page.id) item.setAttribute('aria-current', 'page');
      item.addEventListener('click', () => {
        grid.hidePopover();
        onSelect(page.id);
      });
      grid.append(item);
    }
    grid.querySelector('[aria-current="page"]')?.focus();
  });
  return html('div', 'cs-pages-overview', toggle, grid);
}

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
  bindListOrder(list, {
    selector: '.cs-card-pages__page',
    move: (row, target, delta) => {
      api.changePageOrder(row.dataset.page, delta);
      [...list.children].find(item => item.dataset.page === row.dataset.page)?.focus();
    },
  });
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
  const duplicate = html('button', 'cs-pages-duplicate', icon('copy', 18));
  duplicate.type = 'button';
  setAttr(duplicate, 'title', message('cardStudio.tf.duplicate'));
  setAttr(duplicate, 'aria-label', message('cardStudio.tf.duplicate'));
  duplicate.addEventListener('click', () => api.duplicatePage(api.pageId()), { signal });
  const element = html('div', 'cs-card-pages', list, add, duplicate, pageOverview(api, onSelect), more, menu);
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
    button.setAttribute('aria-keyshortcuts', 'Alt+ArrowLeft Alt+ArrowRight');
    setAttr(button, 'aria-description', message('cardStudio.pages.move'));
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
      const node = pagePreview({ assetUrl, text }, design, id);
      const thumb = button.querySelector('.cs-card-pages__thumb');
      thumb.inert = true;
      thumb.replaceChildren(node);
    }
  }
  // Mã trang không đổi khi người dùng đổi thứ tự bằng menu hoặc xoay điện thoại.
  // Cuộn riêng dải ảnh để trang hiện tại vẫn nằm trong vùng nhìn thấy.
  function revealCurrent() {
    const chosen = list.querySelector('[aria-current="page"]');
    if (!chosen || !list.clientWidth) return;
    const left = chosen.offsetLeft;
    const right = left + chosen.offsetWidth;
    if (left < list.scrollLeft) list.scrollLeft = left - 4;
    else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth + 4;
  }
  const resize = new ResizeObserver(revealCurrent);
  resize.observe(list);
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    resize.disconnect();
  }, { once: true });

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
      const changed = next !== shape;
      if (changed) {
        shape = next;
        list.replaceChildren(...pages.map(chip));
        for (const id of drawn.keys()) if (!pages.some(page => page.id === id)) drawn.delete(id);
        for (const id of pages.map(page => page.id)) drawn.delete(id);
      }
      for (const button of list.querySelectorAll('[data-page]')) {
        if (button.dataset.page === current) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
      add.disabled = duplicate.disabled = pages.length >= CARD_LIMITS.pages;
      if (menu.matches(':popover-open')) set.update(design);
      clearTimeout(timer);
      timer = setTimeout(paint, drawn.size ? REPAINT_MS : 0);
      if (changed || current !== shown) {
        shown = current;
        revealCurrent();
      }
    },
  };
}
