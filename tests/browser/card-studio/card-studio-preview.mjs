import assert from 'node:assert/strict';

async function checkViewerBackground(preview) {
  const page = preview.page();
  const viewer = preview.locator('.cs-viewer:not([hidden])');
  const ticket = viewer.locator('.cs-timer');
  await ticket.click();
  assert(await ticket.isVisible(), 'Nhấn vào bộ đếm vẫn xem được vật phẩm');
  const stage = await viewer.locator('.cs-viewer__stage').boundingBox();
  const x = stage.x + 20, y = stage.y + stage.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 4 });
  await page.mouse.up();
  assert(await ticket.isVisible(), 'Kéo trên nền không đóng vật phẩm');
  await page.mouse.click(x, y);
  await viewer.waitFor({ state: 'hidden' });
  const timer = preview.locator('.cs-env__items.is-risen [data-item="countdown"]');
  assert(await timer.isVisible(), 'Trở về phong thư đang mở');
  assert(await timer.evaluate(node => node === node.ownerDocument.activeElement));
  await clickExposed(timer, page);
  await ticket.click();
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'hidden' });
  assert(await timer.isVisible(), 'Esc chỉ đóng vật phẩm, vẫn giữ cửa sổ xem trước');
}

// Mỗi vật phẩm xếp lớp phải có vùng lộ ra đủ để nhấn thật.
async function exposedPoint(item) {
  const point = await item.evaluate(async node => {
    await Promise.all(node.getAnimations().map(animation => animation.finished));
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
    const hits = await stamp.evaluate(node => {
      const art = node.querySelector('.cs-sticker > g > path');
      const matrix = new globalThis.DOMMatrix().multiply(art.getScreenCTM());
      const box = art.getBBox();
      const results = new Set();
      for (const y of [.12, .3, .5, .7, .88]) for (const x of [.3, .5, .7]) {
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
  const widths = await items.evaluate(node => {
    const envelopeWidth = node.closest('.cs-env').offsetWidth;
    return Object.fromEntries([...node.querySelectorAll('[data-item]')].map(item =>
      [item.dataset.item, item.getBoundingClientRect().width > 0 ? item.offsetWidth / envelopeWidth : 0]));
  });
  assert(widths.card >= .50 && widths.record >= .46 && widths.photo >= .35,
    `Vật phẩm đủ lớn so với phong thư (${JSON.stringify(widths)})`);
}

async function checkEnvelopeRiseSpin(player) {
  const stage = player.locator('.cs-env-stage');
  const moving = stage.and(player.locator('[data-envelope-pose="moving"]'));
  await moving.waitFor();
  const { states: [start, risen, turning, turned, dropping, landed], impact } = await moving.locator('.cs-env').evaluate(node => {
    const animation = node.getAnimations().find(candidate => candidate.effect.getKeyframes().length === 5);
    const [shadow] = node.parentElement.querySelector('.cs-env__shadow').getAnimations();
    const wave = node.parentElement.querySelector('.cs-env__impact-wave');
    const [ripple] = wave.getAnimations();
    const impactAnimations = wave.parentElement.getAnimations({ subtree: true });
    const { duration } = animation.effect.getTiming();
    const [, rise, spin, contact] = animation.effect.getKeyframes();
    const box = node.closest('.cs-experience').getBoundingClientRect();
    animation.pause();
    impactAnimations.forEach(track => track.pause());
    const states = [0, rise.offset, rise.offset + (spin.offset - rise.offset) * .375, spin.offset,
      (spin.offset + contact.offset) / 2, 1].map(progress => {
      animation.currentTime = progress * duration;
      const transform = new globalThis.DOMMatrix(globalThis.getComputedStyle(node).transform);
      return { y: transform.m42, depth: transform.m43, face: transform.m11, tilt: transform.m22, top: node.getBoundingClientRect().top - box.bottom };
    });
    const timing = ripple.effect.getTiming();
    ripple.currentTime = timing.delay - 1;
    const beforeImpact = Number(globalThis.getComputedStyle(wave).opacity);
    ripple.currentTime = timing.delay + timing.duration / 5;
    const afterImpact = Number(globalThis.getComputedStyle(wave).opacity);
    ripple.currentTime = timing.delay + timing.duration * .55;
    const sustainedImpact = Number(globalThis.getComputedStyle(wave).opacity);
    animation.finish();
    shadow.finish();
    impactAnimations.forEach(track => track.finish());
    return { states, impact: { delay: timing.delay, contact: contact.offset * duration, beforeImpact, afterImpact, sustainedImpact } };
  });
  assert(start.top >= 0 && start.face < risen.face, 'Phong thư bắt đầu ngoài khung và lớn dần');
  assert(Math.abs(risen.y) < 1 && risen.face > .99 && risen.tilt > .99);
  assert(Math.abs(turning.y) < 1 && turning.face < -.95 && turning.tilt > .99);
  assert(Math.abs(turned.y) < 1 && turned.face > .99 && turned.tilt > .99 && turned.depth > 0);
  assert(dropping.depth > 0 && dropping.depth < turned.depth && dropping.tilt > .99);
  assert(Math.abs(landed.y) < 1 && Math.abs(landed.depth) < 1 && landed.face > .99 && landed.tilt > .99,
    `Phong thư chạm nền theo chiều sâu (${JSON.stringify(landed)})`);
  assert(Math.abs(impact.delay - impact.contact) < 1 && impact.beforeImpact === 0 && impact.afterImpact > .6 && impact.sustainedImpact > .4,
    'Gợn khí rõ sau khi phong thư chạm nền');
  await stage.and(player.locator('[data-envelope-pose="resting"]')).waitFor();
  assert.equal(await player.locator('.cs-env__impact').count(), 0);
  assert.equal(await player.locator('.cs-env.is-open, .cs-viewer:not([hidden])').count(), 0);
}

async function checkPocketPopup(player) {
  const art = player.locator('.cs-insert--card > [data-paper-opening="paper-popup"]');
  await art.waitFor();
  const frames = await art.evaluate(node => {
    const insert = node.parentElement;
    const [rise] = insert.getAnimations();
    const [unfold] = node.getAnimations();
    const foot = node.querySelector('.cs-popup-foot');
    const [hinge] = foot.getAnimations();
    const { delay, duration } = unfold.effect.getTiming();
    const bounds = node.closest('.cs-experience').getBoundingClientRect();
    const pocket = [...node.closest('.cs-env').querySelectorAll('.cs-env__pocket-paper')];
    rise.pause();
    unfold.pause();
    hinge.pause();
    const frames = [0, delay, delay + duration * .62, delay + duration].map(time => {
      rise.currentTime = time;
      unfold.currentTime = hinge.currentTime = time;
      const card = node.getBoundingClientRect();
      const style = globalThis.getComputedStyle(node);
      const covered = [card.left + 4, card.right - 4].some(x => pocket.some(path => {
        const inverse = new globalThis.DOMMatrix().multiply(path.getScreenCTM()).inverse();
        return path.isPointInFill(inverse.transformPoint(new globalThis.DOMPoint(x, card.bottom - 3)));
      }));
      return {
        y: new globalThis.DOMMatrix(globalThis.getComputedStyle(insert).transform).m42,
        face: new globalThis.DOMMatrix(style.transform).m22,
        foot: new globalThis.DOMMatrix(globalThis.getComputedStyle(foot).transform).m22,
        clip: globalThis.getComputedStyle(insert).clipPath,
        visible: !covered && card.top >= bounds.top - 2 && card.bottom <= bounds.bottom + 2,
      };
    });
    hinge.finish();
    unfold.finish();
    rise.finish();
    return frames;
  });
  const [start, lifted, standing, front] = frames;
  assert.match(start.clip, /100%/);
  assert(lifted.y < start.y && lifted.visible && lifted.face > 0 && lifted.face < .65);
  assert(standing.y === lifted.y && standing.visible && standing.face > .99 && standing.foot < 0);
  assert(front.y === lifted.y && front.visible && front.face > .99);
  await art.waitFor({ state: 'detached' });
  await player.locator('.cs-env__items.is-settled').waitFor();
}

async function openAndCheckPocket(player) {
  const layer = player.locator('.cs-env__items');
  const observed = layer.evaluate(items => new Promise(resolve => {
    const observer = new globalThis.MutationObserver(() => {
      if (!items.classList.contains('is-risen')) return;
      observer.disconnect();
      const envelope = items.closest('.cs-env');
      const env = envelope.getBoundingClientRect();
      const panels = [...envelope.querySelectorAll('.cs-env__pocket-paper')];
      const view = panels[0].ownerSVGElement.viewBox.baseVal;
      const behindPaper = (x, y) => panels.some(path => path.isPointInFill(new globalThis.DOMPoint(x * view.width, y * view.height)));
      const starts = [...items.children].map(item => {
        const animation = item.getAnimations()[0];
        if (animation) animation.currentTime = 0;
        const box = item.getBoundingClientRect();
        // Hidden paper can extend below the pocket in layout, but must never be painted there.
        const center = box.left + box.width / 2;
        const leaksBelow = item.contains(item.ownerDocument.elementFromPoint(center, env.bottom + 4));
        const x = (center - env.left) / env.width, y = (box.top - env.top) / env.height;
        return { kind: item.dataset.item, x, behindLip: behindPaper(x, y) && !behindPaper(x, y - .12), leaksBelow };
      });
      resolve(starts);
    });
    observer.observe(items, { attributes: true, attributeFilter: ['class'] });
  }));
  const [starts] = await Promise.all([observed, player.locator('.cs-env').click()]);
  assert(starts.length > 0);
  for (const { kind, x, behindLip, leaksBelow } of starts) {
    assert(Math.abs(x - .5) < .02 && behindLip && !leaksBelow, `${kind} must start behind the pocket mouth`);
  }
}

export { assertInsertScale, checkEnvelopeRiseSpin, checkPocketPopup, checkStampEdge, checkViewerBackground, exposedPoint, openAndCheckPocket };
