import { escapeHtml as e } from '../core/api.js';
import { text } from '../core/i18n.js';
import { CARD_TEMPLATES } from '../shared/card-studio/index.js';

// Trang Khám phá: chỉ còn các bộ thiết kế của Card Studio (Envelope Studio bản nâng cấp).
// Mỗi bộ được vẽ bằng đúng bộ render của Studio, bấm vào là mở Studio với bộ đó.

export const designSetUrl = id => `/design/new?selectedSet=${encodeURIComponent(id)}`;
export const cardPresetUrl = id => `/design/new?set=${encodeURIComponent(id)}`;

export function designSetsGrid() {
  return `<div class="design-sets">${CARD_TEMPLATES.map(template => `
    <article class="design-set">
      <div class="design-set__art" data-design-set-art="${e(template.id)}" aria-hidden="true"></div>
      <div class="design-set__body">
        <p class="design-set__mode">${text(`cardStudio.mode.${template.mode}`)}</p>
        <h3 class="design-set__name">${text(`cardStudio.template.${template.id}.name`)}</h3>
        <p class="design-set__note">${text(`cardStudio.template.${template.id}.note`)}</p>
        <a class="btn btn--dark design-set__use" href="${designSetUrl(template.id)}" data-link>${text('designSets.use')}</a>
      </div>
    </article>`).join('')}</div>`;
}

export function explorePage() {
  return `<section class="design-sets-page"><div class="container wrap">
    <header class="design-sets-page__header">
      <p class="design-sets-page__kicker">${text('designSets.kicker')}</p>
      <h1>${text('designSets.title')}</h1>
      <p class="design-sets-page__lead">${text('designSets.lead')}</p>
    </header>
    ${designSetsGrid()}
  </div></section>`;
}

/** Hero trang chủ: phong thư thật của Studio (bộ mặc định), bấm để mở với âm thanh và hiệu ứng. */
export async function mountHeroCard(host, signal) {
  if (!host) return;
  const { renderSetExperience } = await import('../features/card-studio/preview.js');
  if (!signal?.aborted) renderSetExperience(host, 'cherry-post', { signal });
}

/** Vẽ phong thư mở sẵn của từng bộ; tải lười bộ render để trang hiện ngay. */
export async function mountDesignSets(root, signal) {
  const slots = [...root.querySelectorAll('[data-design-set-art]')];
  if (!slots.length) return;
  const { renderSetPreview } = await import('../features/card-studio/preview.js');
  if (signal?.aborted) return;
  for (const slot of slots) renderSetPreview(slot, slot.dataset.designSetArt, signal);
}
