import { t } from '../../../core/i18n.js';
import { elementId } from '../../../shared/card-studio/index.js';
import { elementBounds, unionBounds } from './editing/selection-geometry.js';

export function createLayerActions({ update, find, page, selectMany }) {
  // Phần tử đang chọn (không khoá) trên trang đang mở, theo mã.
  const movable = (design, ids) => page(design).elements.filter(item => ids.includes(item.id) && !item.locked);
  return {
    // Kéo hoặc nhích nhiều phần tử: một bước hoàn tác cho cả vùng chọn.
    moveElements(changes, mode) {
      update(design => {
        for (const { id, x, y } of changes) {
          const item = find(design, id);
          if (item && !item.locked) Object.assign(item, { x, y });
        }
      }, t('cardStudio.history.element'), mode === 'nudge' ? { merge: `elements.${changes.map(change => change.id).join(',')}.nudge` } : undefined);
    },
    groupElements(ids) {
      if (ids.length < 2) return;
      const group = elementId();
      update(design => {
        if (movable(design, ids).length !== ids.length) return;
        for (const item of page(design).elements) if (ids.includes(item.id)) item.group = group;
      }, t('cardStudio.history.group'));
      selectMany(ids);
    },
    ungroupElements(ids) {
      update(design => {
        if (movable(design, ids).length !== ids.length) return;
        for (const item of page(design).elements) if (ids.includes(item.id)) delete item.group;
      }, t('cardStudio.history.ungroup'));
      selectMany(ids);
    },
    // Căn theo mép/tâm của cả vùng chọn (hộp bao đã tính góc xoay).
    alignElements(ids, edge) {
      update(design => {
        const items = movable(design, ids);
        if (items.length < 2) return;
        const area = unionBounds(items);
        for (const item of items) {
          const box = elementBounds(item);
          if (edge === 'left') item.x += area.x - box.x;
          else if (edge === 'center') item.x += area.x + area.width / 2 - (box.x + box.width / 2);
          else if (edge === 'right') item.x += area.x + area.width - (box.x + box.width);
          else if (edge === 'top') item.y += area.y - box.y;
          else if (edge === 'middle') item.y += area.y + area.height / 2 - (box.y + box.height / 2);
          else if (edge === 'bottom') item.y += area.y + area.height - (box.y + box.height);
          item.x = Math.round(item.x * 10) / 10;
          item.y = Math.round(item.y * 10) / 10;
        }
      }, t('cardStudio.history.align'));
    },
    // Dàn đều khoảng cách giữa các phần tử theo chiều ngang hoặc dọc (từ 3 phần tử).
    distributeElements(ids, axis) {
      update(design => {
        const items = movable(design, ids);
        if (items.length < 3) return;
        const [start, size] = axis === 'x' ? ['x', 'width'] : ['y', 'height'];
        const boxes = items.map(item => ({ item, box: elementBounds(item) })).sort((a, b) => a.box[start] - b.box[start]);
        const area = unionBounds(items);
        const gap = (area[size] - boxes.reduce((sum, entry) => sum + entry.box[size], 0)) / (boxes.length - 1);
        let cursor = area[start];
        for (const { item, box } of boxes) {
          item[start] = Math.round((item[start] + cursor - box[start]) * 10) / 10;
          cursor += box[size] + gap;
        }
      }, t('cardStudio.history.align'));
    },
    reorder(id, direction) {
      this.reorderLayers([id], direction);
    },
    moveLayerTo(id, targetId) {
      update(design => {
        const list = page(design).elements;
        const from = list.findIndex(item => item.id === id);
        const to = list.findIndex(item => item.id === targetId);
        if (from < 0 || to < 0 || from === to || list[from].locked) return;
        list.splice(to, 0, ...list.splice(from, 1));
      }, t('cardStudio.history.order'));
    },
    reorderLayers(ids, direction) {
      update(design => {
        if (movable(design, ids).length !== ids.length) return;
        const list = page(design).elements;
        const selected = new Set(ids);
        const start = direction > 0 ? list.length - 2 : 1;
        for (let i = start; i >= 0 && i < list.length; i -= direction) {
          const next = i + direction;
          if (selected.has(list[i].id) && !selected.has(list[next].id)) {
            [list[i], list[next]] = [list[next], list[i]];
          }
        }
      }, t('cardStudio.history.order'));
    },
    setLayerFlag(ids, key, value) {
      update(design => {
        for (const item of page(design).elements) if (ids.includes(item.id)) item[key] = value;
      }, t('cardStudio.history.element'));
    },
  };
}
