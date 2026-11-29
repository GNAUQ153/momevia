const loadLimit = 1250;

function loadWithin(signal) {
  return new Promise(resolve => {
    const finish = result => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      resolve(result);
    };
    const cancel = () => finish(null);
    const timer = setTimeout(cancel, loadLimit);
    signal.addEventListener('abort', cancel, { once: true });
    import('./three-card.js').then(finish, cancel);
  });
}

export async function playThreeOpening(anchor, data, { motion, signal }) {
  const doc = anchor.ownerDocument;
  const view = doc.defaultView;
  if (!motion.enabled() || signal.aborted || doc.hidden || !view.WebGL2RenderingContext ||
    view.navigator.connection?.saveData || view.matchMedia('(prefers-reduced-data: reduce)').matches ||
    (data.kind === 'christmas' && doc.documentElement.dataset.festivalStill === 'true')) return false;

  const controller = new AbortController();
  const active = AbortSignal.any([signal, controller.signal]);
  const untrack = motion.track(() => controller.abort());
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) controller.abort();
  }, { signal: active });

  let overlay, model, limit;
  try {
    const renderer = await loadWithin(active);
    if (!renderer || active.aborted || !anchor.isConnected) return false;
    overlay = doc.createElement('div');
    overlay.className = 'gift-three-opening';
    overlay.dataset.kind = data.kind;
    if (data.wrap) overlay.dataset.backdrop = data.wrap.backdrop;
    if (data.settings) overlay.dataset.palette = data.settings.palette;
    overlay.setAttribute('aria-hidden', 'true');
    const stage = doc.createElement('div');
    stage.className = 'gift-three-opening__stage';
    overlay.append(stage);
    (anchor.closest('dialog[open]') || doc.body).append(overlay);
    model = renderer.mountThreeCard(stage, data, active);
    if (!model) return false;
    overlay.classList.add('is-ready');
    limit = setTimeout(() => controller.abort(), 1750);
    return await model.play(active);
  } catch {
    return false;
  } finally {
    clearTimeout(limit);
    untrack();
    controller.abort();
    model?.dispose();
    overlay?.remove();
  }
}
