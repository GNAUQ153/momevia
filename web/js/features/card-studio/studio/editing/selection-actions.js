import { message, setAttr, setText } from '../../../../core/i18n.js';
import { html } from '../../render/paint.js';
import { icon } from '../icons.js';

// Keep the touch targets in screen pixels even when the paper is zoomed or rotated.
export function selectionActions(editor, outline, options, selected, layers) {
  const { signal, onDuplicate, onDelete, onReorder, onLayerFlag, onGroup, onUngroup } = options;
  const trigger = html('button', 'cs-selection-more', icon('more-vertical', 20));
  trigger.type = 'button';
  trigger.hidden = true;
  const label = message('cardStudio.selection.actions');
  setAttr(trigger, 'aria-label', label);
  setAttr(trigger, 'title', label);
  const menu = html('div', 'cs-selection-menu');
  menu.popover = 'auto';
  menu.setAttribute('role', 'group');
  setAttr(menu, 'aria-label', label);
  trigger.popoverTargetElement = menu;

  function action(key, symbol, run) {
    const caption = html('span');
    setText(caption, message(key));
    const button = html('button', '', icon(symbol, 18), caption);
    button.type = 'button';
    button.addEventListener('click', () => {
      const ids = selected().map(model => model.id);
      menu.hidePopover();
      if (ids.length) run(ids);
      editor.focus({ preventScroll: true });
    });
    return button;
  }
  function populate() {
    const models = selected();
    const ids = new Set(models.map(model => model.id));
    const locked = models.some(model => model.locked);
    const allLocked = models.every(model => model.locked);
    const allHidden = models.every(model => model.hidden);
    const stack = layers();
    function reorder(direction, key, symbol) {
      const button = action(key, symbol, selection => onReorder(selection, direction));
      button.disabled = locked || !stack.some((model, i) => ids.has(model.id) &&
        stack[i + direction] && !ids.has(stack[i + direction].id));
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
  editor.append(trigger, menu);

  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  function position() {
    const canvas = editor.getBoundingClientRect();
    const scrollArea = editor.closest('.cs-canvas__view')?.getBoundingClientRect() ?? canvas;
    const left = Math.max(0, canvas.left, scrollArea.left), right = Math.min(innerWidth, canvas.right, scrollArea.right);
    const top = Math.max(0, canvas.top, scrollArea.top), bottom = Math.min(innerHeight, canvas.bottom, scrollArea.bottom);
    trigger.hidden = outline.hidden || editor.classList.contains('is-transforming') || right - left < 48 || bottom - top < 48;
    if (trigger.hidden) {
      if (menu.matches(':popover-open')) menu.hidePopover();
      return;
    }
    const box = outline.getBoundingClientRect();
    const x = clamp(box.right + 44 <= right ? box.right : box.left - 44, left + 2, right - 46);
    const y = clamp(box.top + 10, top + 2, bottom - 46);
    trigger.style.left = (x - canvas.left + editor.scrollLeft) + 'px';
    trigger.style.top = (y - canvas.top + editor.scrollTop) + 'px';
    if (menu.matches(':popover-open')) {
      menu.style.left = clamp(x + 44 - menu.offsetWidth, 6, innerWidth - menu.offsetWidth - 6) + 'px';
      menu.style.top = clamp(y + 48 + menu.offsetHeight <= innerHeight ? y + 48 : y - menu.offsetHeight - 4,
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
