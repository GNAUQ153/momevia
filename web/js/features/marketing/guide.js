export function mountHomeGuide(root, signal) {
  const guide = root.querySelector('[data-guide-state]');
  if (!guide) return;
  const buttons = [...guide.querySelectorAll('[data-guide-step]')];
  guide.addEventListener('click', event => {
    const selected = event.target.closest('[data-guide-step]');
    if (!selected || selected.dataset.guideStep === guide.dataset.guideState) return;
    guide.dataset.guideState = selected.dataset.guideStep;
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button === selected));
    }
  }, { signal });
}
