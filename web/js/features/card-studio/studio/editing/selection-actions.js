import { message, setAttr, setText } from '../../../../core/i18n.js';
import { html } from '../../render/paint.js';
import { icon } from '../icons.js';
import { TEXT_LIMITS, TEXT_MARKS } from './text-toolbar.js';

const SIZE_STEP = 2;
const clampSize = value => Math.max(TEXT_LIMITS.size[0], Math.min(TEXT_LIMITS.size[1], value));

/**
 * Thanh công cụ nổi theo vùng chọn: thao tác hay dùng của đúng loại phần tử (chữ: sửa chữ, đậm, nghiêng, cỡ;
 * khung ảnh: đổi ảnh), cùng Nhân bản, Xoá và nút ⋮ mở các thao tác còn lại (lớp, ẩn, khoá, nhóm).
 * Nút giữ cỡ theo điểm ảnh màn hình kể cả khi thiệp đang phóng to hoặc xoay.
 */
export function selectionActions(editor, outline, options, selected, layers, isFrame) {
  const { signal, onDuplicate, onDelete, onReorder, onLayerFlag, onGroup, onUngroup, onEditText, onPickFrame, onFormat } = options;
  const trigger = html('button', 'cs-selection-more', icon('more-vertical', 20));
  trigger.type = 'button';
  const label = message('cardStudio.selection.actions');
  setAttr(trigger, 'aria-label', label);
  setAttr(trigger, 'title', label);
  const quick = html('div', 'cs-selection-bar__quick');
  const bar = html('div', 'cs-selection-bar', quick, trigger);
  bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  setAttr(bar, 'aria-label', message('cardStudio.selection.toolbar'));
  const menu = html('div', 'cs-selection-menu');
  let contextPoint;
  menu.popover = 'auto';
  menu.setAttribute('role', 'group');
  setAttr(menu, 'aria-label', label);
  trigger.popoverTargetElement = menu;

  // Khi chọn một lớp, thanh nổi có thể xuất hiện ngay dưới ngón tay trước
  // khi trình duyệt gửi click. Chỉ nhận cú chạm bắt đầu trên chính nút đó.
  let pressedButton = null;
  editor.addEventListener('pointerdown', event => {
    pressedButton = event.target.closest('button');
  }, { capture: true, signal });
  editor.addEventListener('pointercancel', () => { pressedButton = null; }, { signal });
  // Moveable bắt touchstart để kéo lớp và có thể hủy click hợp lệ trên nút.
  for (const controls of [bar, menu]) {
    controls.addEventListener('touchstart', event => event.stopPropagation(), { passive: true, signal });
  }
  editor.addEventListener('click', event => {
    const pressed = pressedButton;
    pressedButton = null;
    if (!event.detail || (!bar.contains(event.target) && !menu.contains(event.target))) return;
    const button = event.target.closest('button');
    if (button && button !== pressed) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, { capture: true, signal });

  const ids = () => selected().map(model => model.id);
  function action(key, symbol, run, { disabled = false, compact = false } = {}) {
    const caption = html('span');
    setText(caption, message(key));
    const button = html('button', '', icon(symbol, 18), caption);
    button.type = 'button';
    button.disabled = disabled;
    if (compact) {
      setAttr(button, 'aria-label', message(key));
      setAttr(button, 'title', message(key));
      caption.hidden = true;
    }
    button.addEventListener('click', () => {
      const selection = ids();
      dismiss();
      run(selection);
      editor.focus({ preventScroll: true });
    });
    return button;
  }
  function populate(point) {
    const models = selected();
    const chosen = new Set(models.map(model => model.id));
    const locked = models.some(model => model.locked);
    const allLocked = models.every(model => model.locked);
    const allHidden = models.every(model => model.hidden);
    const stack = layers();
    function reorder(direction, key, symbol) {
      const button = action(key, symbol, selection => onReorder(selection, direction));
      button.disabled = locked || !stack.some((model, i) => chosen.has(model.id) &&
        stack[i + direction] && !chosen.has(stack[i + direction].id));
      return button;
    }
    const paste = action('cardStudio.selection.paste', 'plus', options.onPasteLayers, { disabled: !options.canPaste() });
    if (!models.length) {
      menu.replaceChildren(paste);
      return;
    }
    const remove = action('cardStudio.element.delete', 'trash', onDelete, { disabled: locked });
    remove.classList.add('is-danger');
    const copy = action('cardStudio.selection.copy', 'copy', options.onCopy);
    const visibility = action(allHidden ? 'cardStudio.layer.show' : 'cardStudio.layer.hide', allHidden ? 'eye' : 'eye-off',
      selection => onLayerFlag(selection, 'hidden', !allHidden));
    const lock = action(allLocked ? 'cardStudio.selection.unlock' : 'cardStudio.element.lock', allLocked ? 'unlock' : 'lock',
      selection => onLayerFlag(selection, 'locked', !allLocked));
    const cycle = options.cycleAt(point);
    menu.replaceChildren(copy, paste, action('cardStudio.element.duplicate', 'copy', onDuplicate),
      reorder(1, 'cardStudio.element.forward', 'up'), reorder(-1, 'cardStudio.element.backward', 'down'), visibility, lock);
    if (cycle) menu.prepend(action('cardStudio.selection.cycle', 'layers', cycle));
    const align = html('div', 'cs-menu-align');
    align.setAttribute('role', 'group');
    setAttr(align, 'aria-label', message('cardStudio.selection.align'));
    for (const edge of ['left', 'center', 'right', 'top', 'middle', 'bottom']) {
      align.append(action('cardStudio.selection.alignTo.' + edge, 'obj-' + edge,
        selection => options.onAlign(selection, edge), { disabled: locked, compact: true }));
    }
    if (models.length >= 3) {
      for (const axis of ['x', 'y']) {
        align.append(action('cardStudio.selection.distribute' + axis.toUpperCase(), 'distribute-' + axis,
          selection => options.onDistribute(selection, axis), { disabled: locked, compact: true }));
      }
    }
    menu.append(align);
    if (models.length > 1) {
      const grouped = models[0].group && models.every(model => model.group === models[0].group);
      const group = grouped ? action('cardStudio.selection.ungroup', 'ungroup', onUngroup)
        : action('cardStudio.selection.groupAction', 'group', onGroup);
      group.disabled = locked;
      menu.append(group);
    }
    menu.append(remove);
  }

  // Nút nhanh: chỉ biểu tượng (hoặc chữ B/I), tên đầy đủ ở aria-label và tooltip.
  function tool(key, content, run, { pressed, disabled, keepFocus = true, className = '' } = {}) {
    const button = html('button', 'cs-selection-bar__tool' + (className ? ' ' + className : ''), content);
    button.type = 'button';
    button.dataset.selectionTool = key;
    setAttr(button, 'aria-label', message('cardStudio.selection.tool.' + key));
    setAttr(button, 'title', message('cardStudio.selection.tool.' + key));
    if (pressed != null) button.setAttribute('aria-pressed', String(pressed));
    button.disabled = Boolean(disabled);
    button.addEventListener('click', () => {
      dismiss();
      run();
      if (keepFocus) editor.focus({ preventScroll: true });
    });
    return button;
  }
  let shape = '';
  function fill() {
    const models = selected();
    const single = models.length === 1 ? models[0] : null;
    const locked = models.some(model => model.locked);
    const text = single?.type === 'text' ? single.props : null;
    const frame = single && !locked && isFrame(single.id);
    const next = JSON.stringify([models.map(model => model.id), single?.type, locked, frame,
      text && [text.weight, text.italic, text.size]]);
    if (next === shape) return;
    shape = next;
    const tools = [];
    if (text) {
      tools.push(tool('editText', icon('pencil', 18), () => onEditText(single.id), { disabled: locked, keepFocus: false }));
      for (const mark of TEXT_MARKS.filter(entry => entry.key === 'bold' || entry.key === 'italic')) {
        const on = mark.active(text);
        tools.push(tool(mark.key, mark.glyph, () => onFormat?.(single.id, mark.patch(!on), mark.key),
          { pressed: on, disabled: locked, className: 'cs-selection-bar__mark cs-selection-bar__mark--' + mark.key }));
      }
      const size = Math.round(text.size);
      tools.push(tool('sizeDown', icon('minus', 18), () => onFormat?.(single.id, { size: clampSize(size - SIZE_STEP) }, 'size'),
        { disabled: locked || size <= TEXT_LIMITS.size[0] }));
      tools.push(tool('sizeUp', icon('plus', 18), () => onFormat?.(single.id, { size: clampSize(size + SIZE_STEP) }, 'size'),
        { disabled: locked || size >= TEXT_LIMITS.size[1] }));
    }
    if (frame && onPickFrame) tools.push(tool('replacePhoto', icon('photos', 18), () => onPickFrame(single.id), { keepFocus: false }));
    tools.push(tool('duplicate', icon('copy', 18), () => onDuplicate(ids())));
    tools.push(tool('delete', icon('trash', 18), () => onDelete(ids()), { disabled: locked, className: 'is-danger' }));
    quick.replaceChildren(...tools);
  }
  editor.append(bar, menu);

  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  function positionMenu() {
    const anchor = trigger.getBoundingClientRect();
    const x = contextPoint?.clientX ?? anchor.right - menu.offsetWidth;
    const y = contextPoint?.clientY ?? (anchor.bottom + 6 + menu.offsetHeight <= innerHeight
      ? anchor.bottom + 6 : anchor.top - menu.offsetHeight - 6);
    menu.style.left = clamp(x, 6, innerWidth - menu.offsetWidth - 6) + 'px';
    menu.style.top = clamp(y, 6, innerHeight - menu.offsetHeight - 6) + 'px';
  }
  function position() {
    const canvas = editor.getBoundingClientRect();
    const scrollArea = editor.closest('.cs-canvas__view')?.getBoundingClientRect() ?? canvas;
    let left = Math.max(0, canvas.left, scrollArea.left), right = Math.min(innerWidth, canvas.right, scrollArea.right);
    const top = Math.max(0, canvas.top, scrollArea.top), bottom = Math.min(innerHeight, canvas.bottom, scrollArea.bottom);
    bar.hidden = outline.hidden || editor.classList.contains('is-transforming') || editor.classList.contains('is-text-editing')
      || right - left < 120 || bottom - top < 96;
    if (bar.hidden) {
      shape = '';
      if (menu.matches(':popover-open')) {
        if (contextPoint && !selected().length) positionMenu();
        else dismiss();
      }
      return;
    }
    fill();
    const box = outline.getBoundingClientRect();
    const height = bar.offsetHeight;
    // Mặc định nằm dưới vùng chọn (tay xoay ở phía trên); sát mép dưới thì lên trên, chừa chỗ tay xoay.
    const models = selected();
    const text = models.length === 1 && models[0].type === 'text'
      ? editor.querySelector('.cs-el.is-selected .cs-el__text[data-extended] > span')?.getBoundingClientRect()
      : null;
    const lower = text ? Math.max(box.bottom, text.bottom) : box.bottom;
    const upper = text ? Math.min(box.top, text.top) : box.top;
    const below = lower + 12;
    const above = Math.min(upper - 12, box.top - (models.some(model => model.locked) ? 12 : 44)) - height;
    // Trên màn hình thấp, ưu tiên phía có nhiều chỗ hơn nếu cả hai phía đều thiếu.
    const preferred = below + height <= bottom - 4 || (above < top + 4 && bottom - lower >= upper - top)
      ? below : above;
    const y = clamp(preferred, top + 4, bottom - height - 4);
    // Chừa hai góc cho nút chọn nhiều và thu phóng khi thanh nổi nằm cùng hàng.
    const stage = editor.closest('.cs-canvas');
    const overlaps = rect => rect?.height && y < rect.bottom && y + height > rect.top;
    const multi = stage?.querySelector('.cs-tool--multi')?.getBoundingClientRect();
    const zoom = stage?.querySelector('.cs-zoom')?.getBoundingClientRect();
    if (overlaps(multi)) left = Math.max(left, multi.right);
    if (overlaps(zoom)) right = Math.min(right, zoom.left);
    // Khi thiếu chỗ, Nhân bản và Xoá vẫn có trong menu thao tác.
    bar.toggleAttribute('data-compact', right - left < 352);
    bar.style.maxWidth = Math.max(0, right - left - 8) + 'px';
    const width = bar.offsetWidth;
    const x = clamp(box.left + box.width / 2 - width / 2, left + 4, right - width - 4);
    bar.style.left = (x - canvas.left + editor.scrollLeft) + 'px';
    bar.style.top = (y - canvas.top + editor.scrollTop) + 'px';
    if (menu.matches(':popover-open')) positionMenu();
  }
  let frame = 0;
  function refresh() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; position(); });
  }
  function dismiss() {
    contextPoint = null;
    if (menu.matches(':popover-open')) menu.hidePopover();
  }
  function openAt({ clientX, clientY }) {
    dismiss();
    contextPoint = { clientX, clientY };
    populate(contextPoint);
    menu.showPopover();
    positionMenu();
    menu.querySelector('button:enabled')?.focus({ preventScroll: true });
  }
  trigger.addEventListener('click', event => {
    event.preventDefault();
    if (menu.matches(':popover-open')) return dismiss();
    contextPoint = null;
    const rect = outline.getBoundingClientRect();
    populate({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 });
    menu.showPopover();
    position();
    if (!event.detail) menu.querySelector('button:enabled')?.focus();
  });
  menu.addEventListener('toggle', () => trigger.setAttribute('aria-expanded', String(menu.matches(':popover-open'))));
  function escape(event) {
    if (event.key !== 'Escape' || !menu.matches(':popover-open')) return;
    event.preventDefault();
    event.stopPropagation();
    const target = contextPoint ? editor : trigger;
    dismiss();
    target.focus({ preventScroll: true });
  }
  trigger.addEventListener('keydown', escape);
  menu.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') return escape(event);
    const buttons = [...menu.querySelectorAll('button:enabled')];
    const index = buttons.indexOf(event.target);
    const next = { ArrowUp: index - 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowRight: index + 1,
      Home: 0, End: buttons.length - 1 }[event.key];
    if (next === undefined || !buttons.length) return;
    event.preventDefault();
    buttons[(next + buttons.length) % buttons.length].focus();
  });
  document.addEventListener('scroll', refresh, { capture: true, passive: true, signal });
  globalThis.addEventListener('resize', refresh, { passive: true, signal });
  signal.addEventListener('abort', () => { cancelAnimationFrame(frame); dismiss(); }, { once: true });
  return { refresh, dismiss, openAt };
}
