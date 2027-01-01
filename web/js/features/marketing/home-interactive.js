import { message, onLocaleChange, setText } from '../../core/i18n.js';

export function mountHomeInteractive(root, signal, catalog) {
  const section = root.querySelector('[data-home-interactive]');
  if (!section || signal.aborted) return;
  const host = section.querySelector('[data-interactive-player]');
  const loader = section.querySelector('[data-interactive-loader]');
  const loadButton = section.querySelector('[data-interactive-load]');
  const status = section.querySelector('[data-interactive-status]');
  const reset = section.querySelector('[data-interactive-reset]');
  let player;
  let pending;

  const load = () => {
    if (signal.aborted || player) return Promise.resolve(player);
    if (pending) return pending;
    setText(status, message('home.interactive.loading'));
    pending = Promise.all([
      import('../card-studio/preview.js'),
      import('../card-studio/player.js'),
      catalog,
    ]).then(([{ setPreviewSample }, { mountCardPlayer }, result]) => {
      if (signal.aborted) return;
      const template = result?.sets?.find(set => set.id === 'cherry-post') ?? 'cherry-post';
      const sample = () => {
        const { document, assetUrl } = setPreviewSample(template, 'greeting');
        const design = document.cardStudio;
        design.items.card.rotation = 6;
        design.background = { kind: 'solid', color: '#f0e1d6' };
        design.music = { trackId: 'music-happy' };
        design.openEffect = { ...design.openEffect, sound: false };
        delete design.items.photo;
        design.items.record = { kind: 'record', trackId: 'music-happy' };
        return { document, assetUrl };
      };

      const hadFocus = loader.contains(section.ownerDocument.activeElement);
      const fixture = sample();
      host.hidden = false;
      player = mountCardPlayer(host, fixture);
      loader.hidden = true;
      reset.disabled = false;
      const disposeLocale = onLocaleChange(() => player.updatePreviewCopy(sample().document));
      signal.addEventListener('abort', () => {
        disposeLocale();
        player.dispose();
      }, { once: true });
      if (hadFocus) host.querySelector('.cs-env__seal')?.focus({ preventScroll: true });
      return player;
    }).catch(() => {
      if (signal.aborted) return;
      host.hidden = true;
      setText(status, message('home.interactive.unavailable'));
    }).finally(() => {
      pending = undefined;
    });
    return pending;
  };

  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    void load();
  }) : null;
  observer?.observe(section.querySelector('.landing-interactive__stage'));
  signal.addEventListener('abort', () => observer?.disconnect(), { once: true });

  loadButton.addEventListener('click', async () => {
    observer?.disconnect();
    const active = await load();
    if (active && !signal.aborted) await active.experience.open();
  }, { signal });
  reset.addEventListener('click', () => {
    player?.reset();
    host.querySelector('.cs-env__seal')?.focus({ preventScroll: true });
  }, { signal });
}
