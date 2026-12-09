const labelMaxScale = 1.12;

function magnification(distance, reach, min, max) {
  return min + (max - min) / (1 + (distance / reach) ** 2);
}

function fitCards(side, pointerX, targets) {
  const cards = [...side.querySelectorAll('.occasion-card')];
  if (cards.length < 2) return;
  const { width: availableWidth } = side.getBoundingClientRect();
  const measured = cards.map(card => {
    const { left, width } = card.getBoundingClientRect();
    const baseWidth = card.offsetWidth;
    const distance = Math.abs(pointerX - left - width / 2);
    const scale = 1.3 * magnification(distance, baseWidth * 3.3, .615, 1.1);
    return { card, baseWidth, scale };
  });
  const desiredWidth = measured.reduce((total, card) => total + card.baseWidth * card.scale, 0);
  const gaps = measured.length - 1;
  // Khe mong muốn giữa hai thẻ; thẻ được co (hoặc to thêm tối đa 15% ở bên xa chuột) để khe gần mức này,
  // các thẻ vẫn trải kín từ mép này sang mép kia nên thẻ dưới chuột không bị chạy khỏi chuột.
  const targetGap = Math.max(5, measured[0].baseWidth * .12);
  if (!desiredWidth || availableWidth <= targetGap * gaps) return;
  const fit = Math.min(1.15, (availableWidth - targetGap * gaps) / desiredWidth);
  const gap = (availableWidth - desiredWidth * fit) / gaps;
  let left = 0;
  for (const { card, baseWidth, scale } of measured) {
    const fittedScale = scale * fit;
    const width = baseWidth * fittedScale;
    const shift = left + width / 2 - card.offsetLeft - baseWidth / 2;
    targets.set(card, { scale: fittedScale, shift });
    left += width + gap;
  }
}

export function mountOccasionMotion(list, compact, signal) {
  const view = list.ownerDocument.defaultView;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const rows = [...list.querySelectorAll(':scope > [data-occasion]')]
    .map(row => ({ row, label: row.querySelector('.landing-occasion > span') }));
  let frame = 0;
  let pointer;
  let enlarged = new Set();

  function apply(targets) {
    for (const element of enlarged) {
      if (targets.has(element)) continue;
      element.style.removeProperty('--occasion-pointer-scale');
      element.style.removeProperty('--occasion-pointer-shift');
    }
    for (const [element, { scale, shift }] of targets) {
      element.style.setProperty('--occasion-pointer-scale', scale.toFixed(3));
      if (shift !== undefined) element.style.setProperty('--occasion-pointer-shift', `${shift.toFixed(2)}px`);
    }
    enlarged = new Set(targets.keys());
  }

  function clear() {
    if (frame) view.cancelAnimationFrame(frame);
    frame = 0;
    pointer = undefined;
    apply(new Map());
  }

  function paint() {
    frame = 0;
    const { x, y } = pointer;
    const target = list.ownerDocument.elementFromPoint(x, y);
    if (!list.contains(target)) {
      clear();
      return;
    }
    const activeRow = list.querySelector('[data-occasion-focus]') ?? target.closest('[data-occasion]');
    const activeBounds = activeRow?.getBoundingClientRect();
    // Tall cards extend past their row. Keep their own occasion emphasized while they are hovered.
    const labelY = activeBounds ? Math.max(activeBounds.top, Math.min(y, activeBounds.bottom)) : y;
    const targets = new Map();
    for (const { row, label } of rows) {
      const { top, height } = row.getBoundingClientRect();
      if (height) {
        const scale = magnification(Math.abs(labelY - top - height / 2), height * 1.3, .6525, labelMaxScale);
        targets.set(label, { scale });
      }
    }
    for (const side of activeRow?.querySelectorAll('.landing-occasion__side') ?? []) {
      fitCards(side, x, targets);
    }
    apply(targets);
  }

  function refresh() {
    if (pointer && !frame && !compact.matches && !reduced.matches && !signal.aborted) {
      frame = view.requestAnimationFrame(paint);
    }
  }

  list.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || compact.matches || reduced.matches) return;
    pointer = { x: event.clientX, y: event.clientY };
    refresh();
  }, { signal });
  list.addEventListener('pointerleave', clear, { signal });
  list.addEventListener('keydown', clear, { signal });
  view.addEventListener('scroll', refresh, { passive: true, signal });
  view.addEventListener('resize', refresh, { signal });
  compact.addEventListener('change', clear, { signal });
  reduced.addEventListener('change', clear, { signal });
  signal.addEventListener('abort', clear, { once: true });
  if (view.ResizeObserver) {
    // Thẻ cao hơn một hàng nên chồng lên chữ của dịp liền trên/dưới: cột chữ lấy theo dịp có tên dài nhất,
    // không theo dịp đang chọn, để thẻ không che tên dịp bên cạnh.
    const widths = new Map();
    const labels = new view.ResizeObserver(entries => {
      for (const { target, contentRect } of entries) widths.set(target, contentRect.width);
      const widest = Math.max(0, ...widths.values());
      if (widest) list.style.setProperty('--occasion-preview-label-width', `${Math.ceil(widest * labelMaxScale)}px`);
      refresh();
    });
    for (const { label } of rows) labels.observe(label);
    signal.addEventListener('abort', () => labels.disconnect(), { once: true });
  }
  return refresh;
}
