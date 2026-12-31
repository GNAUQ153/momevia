import { t } from '../../core/i18n.js';
import { setPreviewSample } from '../card-studio/preview.js';
import { cardInitials, cardText, playerLabels } from '../card-studio/player.js';
import { CardExperience } from '../card-studio/render/experience.js';

const newYearSetId = '60a4e904-6d3f-4e25-9e3b-0805407fe943';

export async function mountTetHeroProduct(host, sets, signal) {
  const template = sets?.find(set => set.id === newYearSetId && set.definition?.authored);
  if (!template) return;
  const stage = host.closest('[data-tet-hero-stage]');
  const button = stage.querySelector('[data-tet-open]');
  const { document, assetUrl } = setPreviewSample(template);
  const design = document.cardStudio;
  design.envelope.color = '#b51f2d';
  design.openEffect = { kind: 'none', intensity: 1, sound: false };
  delete design.music;
  delete design.backgroundEffect;
  if (signal.aborted) return;

  host.hidden = false;
  host.dataset.tetHeroSet = template.id;
  const experience = new CardExperience(host, {
    assetUrl, signal, labels: playerLabels(), text: cardText, initials: cardInitials,
    recipient: current => current.bindings.recipientName?.value ?? '',
    modalViewer: true, closeLabel: t('home.landing.closeEnvelope'), showHint: false, paintBackground: false,
  });
  experience.render(document);
  const envelope = host.querySelector('.cs-env');
  const syncOpenButton = () => { button.hidden = experience.opened; };
  const observer = new MutationObserver(syncOpenButton);
  observer.observe(envelope, { attributes: true, attributeFilter: ['class'] });
  button.addEventListener('click', () => void experience.open({ silent: true }), { signal });
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  void experience.open({ quiet: true, silent: true, focus: false });
}
