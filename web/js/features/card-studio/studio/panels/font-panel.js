import { t } from '../../../../core/i18n.js';
import { letteringFonts, quickFontPresets } from '../../../../shared/card-studio/media/fonts.js';
import { keepsakeBlocks } from '../../../../shared/card-studio/details/keepsake-blocks.js';
import { fontParts } from '../../../../shared/card-studio/details/detail-style.js';
import { CARD_FONTS } from '../../render/card.js';
import { html } from '../../render/paint.js';
import { button, selectField } from '../controls.js';
import { icon } from '../icons.js';
import { searchable } from './panel-controls.js';

let fontPickerSequence = 0;

function partFontPanel(api, set, kind, settings, update) {
  const parts = fontParts(kind);
  const labels = Object.hasOwn(keepsakeBlocks, kind) ? t('cardStudio.keepsake.fields.' + kind).split('\n') : null;
  let target = 'all';
  const change = value => update(props => {
    if (target === 'all') {
      if (value) props.font = value;
      else delete props.font;
    } else if (value) {
      props.partFonts = { ...props.partFonts, [target]: value };
    } else if (props.partFonts) {
      delete props.partFonts[target];
      if (!Object.keys(props.partFonts).length) delete props.partFonts;
    }
  });
  const chosen = props => target === 'all' ? props?.font : props?.partFonts?.[target];
  const picker = fontControl(api, design => chosen(settings(design)) ?? settings(design)?.font ?? '', change);
  const reset = button(t('cardStudio.fontPart.reset'), () => change(null), { icon: icon('undo', 16) });
  const refresh = design => {
    picker.update(design);
    reset.hidden = !chosen(settings(design));
  };
  const selector = parts.length ? selectField({ label: t('cardStudio.fontPart.target'),
    options: [['all', t('cardStudio.fontPart.all')], ...parts.map((key, index) => [key, labels?.[index] ?? t('cardStudio.fontPart.' + key)])],
    onChange: value => { target = value; refresh(api.design()); } }).node : null;
  return set.add({ node: html('div', 'cs-part-fonts', selector, picker.node, reset), update: refresh });
}

// Font của đoạn chữ: nút thả xuống hiện tên font bằng chính font đó. Danh sách mở ngay bên dưới (không che bảng),
// có ô tìm tên (không phân biệt dấu, hoa thường), tên mỗi dòng viết bằng chính font đó và dấu ✓ ở font đang dùng.
// Bàn phím: ↑/↓ chọn dòng, Enter áp dụng, Esc đóng và trả focus về nút.
function fontPicker(api, model, read) {
  return fontControl(api, design => read(design, 'font'), value => api.updateElement(model.id, item => {
    if (item.type === 'text' && item.props.font === 'italic') item.props.italic = true;
    item.props.font = value;
  }, 'font', false));
}

function fontControl(api, readFont, writeFont) {
  const names = new Map(letteringFonts.map(([value, name]) => [value, quickFontPresets.includes(value) ? name : t('cardStudio.option.font.' + value)]));
  // Font bị quản trị viên tắt không hiện (font đang dùng trên thiệp vẫn giữ nguyên).
  const options = api.resourceOptions('font', letteringFonts.map(([value]) => [value, names.get(value)]));
  // Kiểu chữ cũ "Serif" và "Nghiêng" là Fraunces (nghiêng giữ bằng định dạng In nghiêng).
  const current = design => {
    const font = readFont(design);
    return font === 'italic' || font === 'serif' ? 'display' : font;
  };
  const base = `cs-font-${++fontPickerSequence}`;
  const label = html('span', 'cs-field__label', t('cardStudio.text.font'));
  label.id = base + '-label';
  const name = html('span', 'cs-font-sample cs-font-select__name');
  name.id = base + '-value';
  const trigger = html('button', 'cs-font-select__trigger', name, icon('collapse', 18));
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', base + '-pop');
  trigger.setAttribute('aria-labelledby', `${label.id} ${name.id}`);

  const search = html('input', 'cs-input cs-font-search');
  search.type = 'search';
  search.autocomplete = 'off';
  search.placeholder = t('cardStudio.fonts.search');
  search.setAttribute('aria-label', t('cardStudio.fonts.search'));
  search.setAttribute('aria-controls', base + '-list');
  search.setAttribute('aria-autocomplete', 'list');
  const list = html('ul', 'cs-font-select__list');
  list.id = base + '-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-labelledby', label.id);
  const items = options.map(([value, text]) => {
    const sample = html('span', 'cs-font-option__sample', t('cardStudio.fonts.sample'));
    sample.setAttribute('aria-hidden', 'true');
    const face = html('span', 'cs-font-sample cs-font-option__text', html('span', 'cs-font-option__name', text), sample);
    face.dataset.font = value;
    lazyFontSample(face);
    const item = html('li', 'cs-font-option', face, html('span', 'cs-font-option__check', icon('check', 18)));
    item.id = `${base}-option-${value}`;
    item.dataset.value = value;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', 'false');
    return item;
  });
  list.append(...items);
  const empty = html('p', 'cs-panel__note', t('cardStudio.fonts.noMatch'));
  empty.hidden = true;
  const pop = html('div', 'cs-font-select__pop', search, list, empty);
  pop.id = base + '-pop';
  pop.hidden = true;
  const node = html('div', 'cs-field cs-font-select', label, trigger, pop);

  let active = null;
  const visible = () => items.filter(item => !item.hidden);
  const setActive = (item, scroll = true) => {
    active?.classList.remove('is-active');
    active = item ?? null;
    if (!active) return search.removeAttribute('aria-activedescendant');
    active.classList.add('is-active');
    search.setAttribute('aria-activedescendant', active.id);
    if (scroll) active.scrollIntoView({ block: 'nearest' });
  };
  const filter = () => {
    const query = searchable(search.value.trim());
    // Tìm theo đúng tên đang hiện (quản trị viên có thể đặt tên riêng cho font).
    for (const item of items) item.hidden = Boolean(query) && !searchable(item.querySelector('.cs-font-option__name').textContent).includes(query);
    const shown = visible();
    empty.hidden = shown.length > 0;
    if (!shown.includes(active)) setActive(shown[0]);
  };
  const outside = event => {
    if (!node.isConnected) return globalThis.document.removeEventListener('pointerdown', outside, true);
    if (!node.contains(event.target)) close(false);
  };
  function open() {
    pop.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    search.value = '';
    filter();
    const selected = items.find(item => item.getAttribute('aria-selected') === 'true' && !item.hidden);
    setActive(selected ?? visible()[0], false);
    // Bảng trên điện thoại thấp: danh sách co theo chiều cao bảng (tối thiểu 3 dòng, tối đa 320px) để nằm gọn.
    const scroller = node.closest('.cs-panel__body');
    if (scroller) {
      list.style.removeProperty('max-height');
      const room = scroller.clientHeight - (pop.offsetHeight - list.offsetHeight) - 16;
      list.style.setProperty('max-height', Math.round(Math.max(140, Math.min(320, room))) + 'px');
    }
    // Đưa font đang dùng vào giữa danh sách (danh sách là position: relative nên offsetTop tính theo danh sách).
    if (selected) list.scrollTop = selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2;
    pop.scrollIntoView({ block: 'nearest' });
    search.focus({ preventScroll: true });
    globalThis.document.addEventListener('pointerdown', outside, true);
  }
  function close(focus = true) {
    if (pop.hidden) return;
    pop.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    globalThis.document.removeEventListener('pointerdown', outside, true);
    if (focus) trigger.focus();
  }
  const choose = value => {
    if (value !== current(api.design())) writeFont(value);
    close();
  };

  trigger.addEventListener('click', () => (pop.hidden ? open() : close()));
  trigger.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' || !pop.hidden) return;
    event.preventDefault();
    open();
  });
  search.addEventListener('input', filter);
  search.addEventListener('keydown', event => {
    const shown = visible();
    const index = shown.indexOf(active);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(shown[Math.min(shown.length - 1, Math.max(0, index + step))]);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (active) choose(active.dataset.value);
    } else if (event.key === 'Escape') {
      // Chặn Esc lan lên Studio (Esc ở đó rời ô nhập và bỏ chọn đoạn chữ).
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') close(false);
  });
  list.addEventListener('click', event => {
    const item = event.target.closest('.cs-font-option');
    if (item) choose(item.dataset.value);
  });
  list.addEventListener('pointermove', event => {
    const item = event.target.closest('.cs-font-option');
    if (item && item !== active) setActive(item, false);
  });

  let shownFont;
  return {
    node,
    update(design) {
      const value = current(design);
      for (const item of items) item.setAttribute('aria-selected', String(item.dataset.value === value));
      if (value === shownFont) return;
      shownFont = value;
      name.textContent = value ? names.get(value) ?? value : t('cardStudio.fontPart.default');
      name.classList.remove('is-ready');
      if (CARD_FONTS[value]) {
        name.dataset.font = value;
        showFontSample(name);
      } else {
        delete name.dataset.font;
        name.style.removeProperty('font-family');
      }
    },
  };
}

// Chữ mẫu chỉ gắn font khi dòng hiện ra trong bảng: mở tab Font chữ không tải cùng lúc cả 62 font (khoảng 2,8MB).
// Chữ mẫu ẩn tới khi font tải xong để không nháy từ font mặc định sang font thật.
function showFontSample(node) {
  const font = CARD_FONTS[node.dataset.font];
  node.style.fontFamily = font.family;
  node.style.fontStyle = font.style;
  const ready = () => node.classList.add('is-ready');
  const fonts = node.ownerDocument.fonts;
  if (!fonts) return ready();
  fonts.load(`${font.style} 22px ${font.family}`, node.textContent).then(ready, ready);
}
let fontSampleObserver = null;
function lazyFontSample(node) {
  if (typeof IntersectionObserver !== 'function') return showFontSample(node);
  fontSampleObserver ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      fontSampleObserver.unobserve(entry.target);
      showFontSample(entry.target);
    }
  }, { rootMargin: '120px 0px' });
  fontSampleObserver.observe(node);
}

export { partFontPanel, fontPicker, fontControl };
