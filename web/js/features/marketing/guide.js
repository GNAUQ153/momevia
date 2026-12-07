export function mountHomeGuide(root, signal) {
  const guide = root.querySelector('[data-guide-state]');
  if (!guide) return;
  const buttons = [...guide.querySelectorAll('[data-guide-step]')];
  const preview = guide.querySelector('[data-guide-art="personalize"]');
  let loadingPreview;

  async function openPreview() {
    const { renderSetExperience } = await import('../card-studio/preview.js');
    if (signal.aborted) return;
    const experience = renderSetExperience(preview.querySelector('.landing-guide__scene'), 'cherry-post', {
      signal, cardPhoto: preview.dataset.cardPhoto,
    });
    experience.element.style.background = 'none';
    await experience.open({ quiet: true });
    if (!signal.aborted) preview.setAttribute('data-preview-ready', '');
  }

  guide.addEventListener('click', event => {
    const selected = event.target.closest('[data-guide-step]');
    if (!selected || selected.dataset.guideStep === guide.dataset.guideState) return;
    guide.dataset.guideState = selected.dataset.guideStep;
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button === selected));
    }
    if (selected.dataset.guideStep === 'personalize' && preview) {
      loadingPreview ??= openPreview().catch(() => { loadingPreview = undefined; });
    }
  }, { signal });
}
