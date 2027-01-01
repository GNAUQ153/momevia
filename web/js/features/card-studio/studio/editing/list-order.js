// Chỉ ghi lịch sử khi thả. Thứ tự hiển thị của lớp ngược với thứ tự vẽ.
export function bindListOrder(list, { selector, move, vertical = false }) {
  const axis = vertical ? 'clientY' : 'clientX';
  const scroll = vertical ? 'scrollTop' : 'scrollLeft';
  const rows = () => [...list.querySelectorAll(selector)];
  let drag;
  let suppressClick = false;
  list.addEventListener('pointerdown', event => {
    suppressClick = false;
    const row = event.target.closest(selector);
    if (!row || !event.isPrimary || event.button !== 0 || row.hasAttribute('data-fixed')) return;
    if (vertical && !event.target.closest('.cs-layer-grip, .cs-layer__name')) return;
    if (vertical && event.pointerType === 'touch' && !event.target.closest('.cs-layer-grip')) return;
    const viewport = vertical ? list.closest('.cs-panel__body') : list;
    drag = { row, pointer: event.pointerId, start: event[axis], target: null, viewport, frame: 0 };
    event.target.setPointerCapture(event.pointerId);
  });
  // Giữ sát mép dải trang hoặc bảng lớp để kéo tới mục đang ở ngoài khung.
  function updateTarget() {
    if (!drag || !list.isConnected || !list.contains(drag.row)) return;
    drag.frame = 0;
    const { viewport, point } = drag;
    const box = viewport.getBoundingClientRect();
    const start = vertical ? box.top : box.left;
    const end = vertical ? box.bottom : box.right;
    const edge = Math.min(28, (end - start) / 4);
    const direction = point < start + edge ? -1 : point > end - edge ? 1 : 0;
    if (direction && (point - drag.start) * direction > 0) {
      const before = viewport[scroll];
      viewport[scroll] += direction * 10;
      if (viewport[scroll] !== before) drag.frame = requestAnimationFrame(updateTarget);
    }
    const items = rows();
    const target = items.find(item => {
      const rect = item.getBoundingClientRect();
      return point < (vertical ? rect.bottom : rect.right);
    }) ?? items.at(-1);
    if (!target || target === drag.target) return;
    drag.target?.removeAttribute('data-drop');
    drag.target = target;
    if (target !== drag.row) target.dataset.drop = items.indexOf(target) < items.indexOf(drag.row) ? 'before' : 'after';
  }
  list.addEventListener('pointermove', event => {
    if (drag?.pointer !== event.pointerId || (!drag.target && Math.abs(event[axis] - drag.start) < 6)) return;
    drag.row.classList.add('is-moving');
    drag.point = event[axis];
    if (!drag.frame) updateTarget();
  });
  const finish = event => {
    if (drag?.pointer !== event.pointerId) return;
    const { row, target } = drag;
    cancelAnimationFrame(drag.frame);
    drag = null;
    row.classList.remove('is-moving');
    target?.removeAttribute('data-drop');
    suppressClick = Boolean(target);
    if (event.type !== 'pointerup' || !list.contains(row)) return;
    // Chạm sau khi kéo trang: một số trình duyệt bỏ sự kiện click kế tiếp.
    if (!target && !vertical && event.pointerType === 'touch' && row.contains(list.ownerDocument.elementFromPoint(event.clientX, event.clientY))) {
      suppressClick = true;
      row.click();
      return;
    }
    if (!target || target === row || !list.contains(target)) return;
    const items = rows();
    move(row, target, items.indexOf(target) - items.indexOf(row));
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) list.addEventListener(type, finish);
  list.addEventListener('click', event => {
    if (!suppressClick || !event.detail) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  list.addEventListener('keydown', event => {
    const row = event.target.closest(selector);
    if (!row || row.hasAttribute('data-fixed') || event.target.closest('input')) return;
    const keys = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    if (!keys.includes(event.key) || (!vertical && !event.altKey)) return;
    event.preventDefault();
    event.stopPropagation();
    const delta = event.key === keys[0] ? -1 : 1;
    const items = rows();
    const target = items[items.indexOf(row) + delta];
    if (target) move(row, target, delta);
  });
}
