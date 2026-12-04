import { t } from '../../core/i18n.js';

const templates = ['y2k-starlight', 'editorial-noir', 'christmas-classic', 'cherry-post', 'ivory-romance'];

export function mountOccasionCards(root, signal) {
  const section = root.querySelector('[data-occasions]');
  if (!section) return;
  let modules;
  async function render(row) {
    const art = row.querySelector('.landing-occasion__art');
    if (!art || art.dataset.cardPreview) return;
    art.dataset.cardPreview = 'loading';
    try {
      modules ??= Promise.all([
        import('../../shared/card-studio/index.js'),
        import('../card-studio/render/card.js'),
      ]);
      const [{ createCardDesign }, { CardView }] = await modules;
      if (signal.aborted) return;
      const index = [...row.parentElement.children].indexOf(row);
      const preferred = templates[index] ?? 'cherry-post';
      const selection = [preferred, ...templates.filter(id => id !== preferred)];
      const copy = {
        recipientName: t('cardStudio.sample.recipient'),
        senderName: t('cardStudio.sample.sender'),
        message: t('cardStudio.sample.message'),
      };
      const designs = selection.map(templateId => createCardDesign({ templateId, copy: t }));
      const groups = [[3, 1, 4, 0], [2, 4, 0, 3]].map(indices => {
        const group = document.createElement('span');
        group.className = 'landing-occasion__side';
        for (const index of indices) {
          const holder = document.createElement('span');
          holder.className = 'occasion-card';
          const design = designs[index];
          const view = new CardView({ assetUrl: () => '', text: element => copy[element.props.binding] ?? element.props.text });
          holder.append(view.render(design));
          group.append(holder);
        }
        return group;
      });
      art.replaceChildren(...groups);
      art.dataset.cardPreview = 'ready';
    } catch {
      delete art.dataset.cardPreview;
    }
  }
  const activate = event => {
    const row = event.target.closest('li');
    if (row && section.contains(row)) void render(row);
  };
  for (const type of ['pointerover', 'focusin', 'click']) section.addEventListener(type, activate, { signal });
  if (matchMedia('(max-width: 720px), (hover: none), (pointer: coarse)').matches) {
    const row = section.querySelector('li');
    if (row) void render(row);
  }
}
