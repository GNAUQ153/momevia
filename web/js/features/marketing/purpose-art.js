import { loadAuthoredSet, renderSetPreview } from '../card-studio/preview.js';

export async function renderPurposeArt(host, signal) {
  const scene = host.querySelector('.landing-purpose__scene');
  const set = await loadAuthoredSet(host.dataset.purposeArt, signal);
  if (!set || signal.aborted) return;

  const experience = renderSetPreview(scene, set, signal);
  experience.element.style.background = 'none';
  host.setAttribute('data-showcase-ready', '');
}
