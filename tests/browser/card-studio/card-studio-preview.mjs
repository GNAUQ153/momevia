import assert from 'node:assert/strict';

async function checkViewerBackground(preview) {
  const page = preview.page();
  const viewer = preview.locator('.cs-viewer:not([hidden])');
  const ticket = viewer.locator('.cs-timer');
  await ticket.click();
  assert(await ticket.isVisible(), 'Nhấn vào bộ đếm vẫn xem được vật phẩm');
  const stage = await viewer.locator('.cs-viewer__stage').boundingBox();
  const x = stage.x + 20,
    y = stage.y + stage.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 4 });
  await page.mouse.up();
  assert(await ticket.isVisible(), 'Kéo trên nền không đóng vật phẩm');
  await page.mouse.click(x, y);
  await viewer.waitFor({ state: 'hidden' });
  const timer = preview.locator('.cs-env__items.is-risen [data-item="countdown"]');
  assert(await timer.isVisible(), 'Trở về phong thư đang mở');
  assert(await timer.evaluate((node) => node === node.ownerDocument.activeElement));
  await clickExposed(timer, page);
  await ticket.click();
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'hidden' });
  assert(await timer.isVisible(), 'Esc chỉ đóng vật phẩm, vẫn giữ cửa sổ xem trước');
}

// Mỗi vật phẩm xếp lớp phải có vùng lộ ra đủ để nhấn thật.
async function exposedPoint(item) {
  const point = await item.evaluate(async (node) => {
    // Chờ cả chuyển động của khung chứa: kéo vật phẩm làm cảnh phong thư đổi đệm trên (transition 520ms),
    // đo giữa chừng thì điểm bấm đã trượt sang phong thư và cú kéo xoay phong thư thay vì kéo vật phẩm.
    const settling = node.ownerDocument
      .getAnimations()
      .filter(
        (animation) =>
          animation.effect?.target?.contains?.(node) && Number.isFinite(animation.effect.getComputedTiming().endTime),
      );
    await Promise.all(settling.map((animation) => animation.finished.catch(() => {})));
    const box = node.getBoundingClientRect();
    for (const y of [0.4, 0.25, 0.15, 0.55, 0.65]) {
      for (const x of [0.5, 0.35, 0.65, 0.25, 0.75]) {
        const at = { x: box.x + box.width * x, y: box.y + box.height * y };
        if (node.contains(node.ownerDocument.elementFromPoint(at.x, at.y))) return at;
      }
    }
    return null;
  });
  assert(point, `Vật phẩm ${await item.getAttribute('data-item')} bấm được`);
  return point;
}

export async function clickExposed(item, page, { touch = false } = {}) {
  const point = await exposedPoint(item);
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}

async function checkStampEdge(studio, side) {
  const stamp = studio.locator('.cs-env__items.is-risen [data-item="sticker"]');
  if (side === 'bottom') {
    const hits = await stamp.evaluate((node) => {
      const art = node.querySelector('.cs-sticker > g > path');
      const matrix = new globalThis.DOMMatrix().multiply(art.getScreenCTM());
      const box = art.getBBox();
      const results = new Set();
      for (const y of [0.12, 0.3, 0.5, 0.7, 0.88])
        for (const x of [0.3, 0.5, 0.7]) {
          const point = matrix.transformPoint({ x: box.x + x * box.width, y: box.y + y * box.height });
          const hit = node.ownerDocument.elementFromPoint(point.x, point.y);
          if (node.contains(hit)) results.add('stamp');
          if (hit?.closest('.cs-env__pocket')) results.add('paper');
        }
      return [...results].sort();
    });
    assert.deepEqual(hits, ['paper', 'stamp'], 'Miệng túi che một phần tem và phần lộ ra vẫn nhận thao tác');
    return;
  }
  const gap = await stamp.evaluate((node, edge) => {
    const paper = node.querySelector('.cs-sticker > g > path');
    const shape = paper.getBoundingClientRect();
    const scale = paper.getScreenCTM();
    const strokeRadius = Number(paper.getAttribute('stroke-width')) / 2;
    const envelope = node.closest('.cs-env').getBoundingClientRect();
    const rim = strokeRadius * Math.hypot(scale.a, scale.c);
    return edge === 'right' ? envelope.right - shape.right - rim : shape.left - rim - envelope.left;
  }, side);
  assert(Math.abs(gap) < 2.5, `Stamped paper must meet the ${side} edge (gap ${gap}px)`);
}

async function assertInsertScale(items) {
  const widths = await items.evaluate((node) => {
    const envelopeWidth = node.closest('.cs-env').offsetWidth;
    return Object.fromEntries(
      [...node.querySelectorAll('[data-item]')].map((item) => [
        item.dataset.item,
        item.getBoundingClientRect().width > 0 ? item.offsetWidth / envelopeWidth : 0,
      ]),
    );
  });
  assert(
    widths.card >= 0.5 && widths.record >= 0.46 && widths.photo >= 0.35,
    `Vật phẩm đủ lớn so với phong thư (${JSON.stringify(widths)})`,
  );
}

async function checkEnvelopeRiseSpin(player) {
  const stage = player.locator('.cs-env-stage');
  const moving = stage.and(player.locator('[data-envelope-pose="moving"]'));
  await moving.waitFor();
  const {
    states: [start, risen, turning, turned, dropping, landed],
    impact,
  } = await moving.locator('.cs-env').evaluate((node) => {
    const animation = node.getAnimations().find((candidate) => candidate.effect.getKeyframes().length === 5);
    const [shadow] = node.parentElement.querySelector('.cs-env__shadow').getAnimations();
    const wave = node.parentElement.querySelector('.cs-env__impact-wave');
    const [ripple] = wave.getAnimations();
    const impactAnimations = wave.parentElement.getAnimations({ subtree: true });
    const { duration } = animation.effect.getTiming();
    const [, rise, spin, contact] = animation.effect.getKeyframes();
    const box = node.closest('.cs-experience').getBoundingClientRect();
    animation.pause();
    impactAnimations.forEach((track) => track.pause());
    const states = [
      0,
      rise.offset,
      rise.offset + (spin.offset - rise.offset) * 0.375,
      spin.offset,
      (spin.offset + contact.offset) / 2,
      1,
    ].map((progress) => {
      animation.currentTime = progress * duration;
      const transform = new globalThis.DOMMatrix(globalThis.getComputedStyle(node).transform);
      return {
        y: transform.m42,
        depth: transform.m43,
        face: transform.m11,
        tilt: transform.m22,
        top: node.getBoundingClientRect().top - box.bottom,
      };
    });
    const timing = ripple.effect.getTiming();
    ripple.currentTime = timing.delay - 1;
    const beforeImpact = Number(globalThis.getComputedStyle(wave).opacity);
    ripple.currentTime = timing.delay + timing.duration / 5;
    const afterImpact = Number(globalThis.getComputedStyle(wave).opacity);
    ripple.currentTime = timing.delay + timing.duration * 0.55;
    const sustainedImpact = Number(globalThis.getComputedStyle(wave).opacity);
    animation.finish();
    shadow.finish();
    impactAnimations.forEach((track) => track.finish());
    return {
      states,
      impact: { delay: timing.delay, contact: contact.offset * duration, beforeImpact, afterImpact, sustainedImpact },
    };
  });
  assert(start.top >= 0 && start.face < risen.face, 'Phong thư bắt đầu ngoài khung và lớn dần');
  assert(Math.abs(risen.y) < 1 && risen.face > 0.99 && risen.tilt > 0.99);
  assert(Math.abs(turning.y) < 1 && turning.face < -0.95 && turning.tilt > 0.99);
  assert(Math.abs(turned.y) < 1 && turned.face > 0.99 && turned.tilt > 0.99 && turned.depth > 0);
  assert(dropping.depth > 0 && dropping.depth < turned.depth && dropping.tilt > 0.99);
  assert(
    Math.abs(landed.y) < 1 && Math.abs(landed.depth) < 1 && landed.face > 0.99 && landed.tilt > 0.99,
    `Phong thư chạm nền theo chiều sâu (${JSON.stringify(landed)})`,
  );
  assert(
    Math.abs(impact.delay - impact.contact) < 1 &&
      impact.beforeImpact === 0 &&
      impact.afterImpact > 0.6 &&
      impact.sustainedImpact > 0.4,
    'Gợn khí rõ sau khi phong thư chạm nền',
  );
  await stage.and(player.locator('[data-envelope-pose="resting"]')).waitFor();
  assert.equal(await player.locator('.cs-env__impact').count(), 0);
  assert.equal(await player.locator('.cs-env.is-open, .cs-viewer:not([hidden])').count(), 0);
}

async function checkPocketPopup(player) {
  const art = player.locator('.cs-insert--card > [data-paper-opening="paper-popup"]');
  await art.waitFor();
  const frames = await art.evaluate((node) => {
    const insert = node.parentElement;
    const [rise] = insert.getAnimations();
    const [unfold] = node.getAnimations();
    const { duration } = unfold.effect.getTiming();
    const bounds = node.closest('.cs-experience').getBoundingClientRect();
    const pocket = node.closest('.cs-env').getBoundingClientRect();
    rise.pause();
    unfold.pause();
    const frames = [0, 0.25, 0.5, 0.75, 1].map((progress) => {
      rise.currentTime = unfold.currentTime = duration * progress;
      const card = node.getBoundingClientRect();
      const style = globalThis.getComputedStyle(node);
      return {
        top: card.top,
        bottom: card.bottom,
        height: card.height,
        face: new globalThis.DOMMatrix(style.transform).m22,
        inPocket: card.bottom > pocket.top && card.top >= bounds.top - 2,
      };
    });
    unfold.finish();
    rise.finish();
    return frames;
  });
  const [start, rising, middle, peak, rest] = frames;
  assert(start.top > rising.top && rising.top > middle.top && middle.top > peak.top);
  assert(start.face > 0 && start.face < 0.65 && middle.face > start.face && rest.face > 0.99);
  assert(
    frames.every((frame) => frame.inPocket),
    'Card stays seated in the pocket while unfolding',
  );
  assert(Math.abs(peak.top - rest.top) < rest.height * 0.05, 'Card settles without dropping back into the envelope');
  assert.equal(await art.locator('.cs-popup-foot').count(), 0);
  await art.waitFor({ state: 'detached' });
  await player.locator('.cs-env__items.is-settled').waitFor();
}

async function openAndCheckPocket(player) {
  const layer = player.locator('.cs-env__items');
  const observed = layer.evaluate(
    (items) =>
      new Promise((resolve) => {
        const observer = new globalThis.MutationObserver(() => {
          if (!items.classList.contains('is-risen')) return;
          observer.disconnect();
          const envelope = items.closest('.cs-env');
          const env = envelope.getBoundingClientRect();
          const panels = [...envelope.querySelectorAll('.cs-env__pocket-paper')];
          const view = panels[0].ownerSVGElement.viewBox.baseVal;
          const behindPaper = (x, y) =>
            panels.some((path) => path.isPointInFill(new globalThis.DOMPoint(x * view.width, y * view.height)));
          const starts = [...items.children].map((item) => {
            const animation = item.getAnimations()[0];
            if (animation) animation.currentTime = 0;
            const box = item.getBoundingClientRect();
            // Hidden paper can extend below the pocket in layout, but must never be painted there.
            const center = box.left + box.width / 2;
            const leaksBelow = item.contains(item.ownerDocument.elementFromPoint(center, env.bottom + 4));
            const x = (center - env.left) / env.width,
              y = (box.top - env.top) / env.height;
            return {
              kind: item.dataset.item,
              x,
              behindLip: behindPaper(x, y) && !behindPaper(x, y - 0.12),
              leaksBelow,
            };
          });
          resolve(starts);
        });
        observer.observe(items, { attributes: true, attributeFilter: ['class'] });
      }),
  );
  const [starts] = await Promise.all([observed, player.locator('.cs-env').click()]);
  assert(starts.length > 0);
  for (const { kind, x, behindLip, leaksBelow } of starts) {
    assert(Math.abs(x - 0.5) < 0.02 && behindLip && !leaksBelow, `${kind} must start behind the pocket mouth`);
  }
}

export {
  assertInsertScale,
  checkEnvelopeRiseSpin,
  checkPocketPopup,
  checkStampEdge,
  checkViewerBackground,
  exposedPoint,
  openAndCheckPocket,
};
