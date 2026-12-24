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
  menu.popover = 'auto';
  menu.setAttribute('role', 'group');
  setAttr(menu, 'aria-label', label);
  trigger.popoverTargetElement = menu;

  const ids = () => selected().map(model => model.id);
  function action(key, symbol, run) {
    const caption = html('span');
    setText(caption, message(key));
    const button = html('button', '', icon(symbol, 18), caption);
    button.type = 'button';
    button.addEventListener('click', () => {
      const selection = ids();
      menu.hidePopover();
      if (selection.length) run(selection);
      editor.focus({ preventScroll: true });
    });
    return button;
  }
  function populate() {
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
    const remove = action('cardStudio.element.delete', 'trash', onDelete);
    remove.disabled = locked;
    const visibility = action(allHidden ? 'cardStudio.layer.show' : 'cardStudio.layer.hide', allHidden ? 'eye' : 'eye-off',
      selection => onLayerFlag(selection, 'hidden', !allHidden));
    const lock = action(allLocked ? 'cardStudio.selection.unlock' : 'cardStudio.element.lock', allLocked ? 'unlock' : 'lock',
      selection => onLayerFlag(selection, 'locked', !allLocked));
    menu.replaceChildren(action('cardStudio.element.duplicate', 'copy', onDuplicate),
      reorder(1, 'cardStudio.element.forward', 'up'), reorder(-1, 'cardStudio.element.backward', 'down'), visibility, lock);
    if (models.length > 1) {
      const grouped = models[0].group && models.every(model => model.group === models[0].group);
      menu.append(grouped ? action('cardStudio.selection.ungroup', 'ungroup', onUngroup)
        : action('cardStudio.selection.groupAction', 'group', onGroup));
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
  function position() {
    const canvas = editor.getBoundingClientRect();
    const scrollArea = editor.closest('.cs-canvas__view')?.getBoundingClientRect() ?? canvas;
    const left = Math.max(0, canvas.left, scrollArea.left), right = Math.min(innerWidth, canvas.right, scrollArea.right);
    const top = Math.max(0, canvas.top, scrollArea.top), bottom = Math.min(innerHeight, canvas.bottom, scrollArea.bottom);
    bar.hidden = outline.hidden || editor.classList.contains('is-transforming') || editor.classList.contains('is-text-editing')
      || right - left < 120 || bottom - top < 96;
    if (bar.hidden) {
      shape = '';
      if (menu.matches(':popover-open')) menu.hidePopover();
      return;
    }
    fill();
    const box = outline.getBoundingClientRect();
    const width = bar.offsetWidth;
    const height = bar.offsetHeight;
    // Mặc định nằm dưới vùng chọn (tay xoay ở phía trên); sát mép dưới thì lên trên, chừa chỗ tay xoay.
    const below = box.bottom + 12;
    const above = box.top - height - 44;
    const y = below + height <= bottom - 4 || above < top + 4 ? below : above;
    const x = clamp(box.left + box.width / 2 - width / 2, left + 4, right - width - 4);
    bar.style.left = (x - canvas.left + editor.scrollLeft) + 'px';
    bar.style.top = (clamp(y, top + 4, bottom - height - 4) - canvas.top + editor.scrollTop) + 'px';
    if (menu.matches(':popover-open')) {
      const anchor = trigger.getBoundingClientRect();
      menu.style.left = clamp(anchor.right - menu.offsetWidth, 6, innerWidth - menu.offsetWidth - 6) + 'px';
      menu.style.top = clamp(anchor.bottom + 6 + menu.offsetHeight <= innerHeight ? anchor.bottom + 6 : anchor.top - menu.offsetHeight - 6,
        6, innerHeight - menu.offsetHeight - 6) + 'px';
    }
  }
  let frame = 0;
  function refresh() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; position(); });
  }
  function dismiss() {
    if (menu.matches(':popover-open')) menu.hidePopover();
  }
  trigger.addEventListener('click', event => {
    event.preventDefault();
    if (menu.matches(':popover-open')) return dismiss();
    populate();
    menu.showPopover();
    position();
    if (!event.detail) menu.querySelector('button').focus();
  });
  menu.addEventListener('toggle', () => trigger.setAttribute('aria-expanded', String(menu.matches(':popover-open'))));
  function escape(event) {
    if (event.key !== 'Escape' || !menu.matches(':popover-open')) return;
    event.preventDefault();
    event.stopPropagation();
    dismiss();
    trigger.focus({ preventScroll: true });
  }
  trigger.addEventListener('keydown', escape);
  menu.addEventListener('keydown', event => { escape(event); event.stopPropagation(); });
  document.addEventListener('scroll', refresh, { capture: true, passive: true, signal });
  globalThis.addEventListener('resize', refresh, { passive: true, signal });
  signal.addEventListener('abort', () => { cancelAnimationFrame(frame); dismiss(); }, { once: true });
  return { refresh, dismiss };
}
