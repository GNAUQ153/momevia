import { api, escapeHtml } from '../../core/api.js';
import { attr, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { mountDraftThumbnails } from './draft-thumbnails.js';

function draftCard(draft) {
  const id = escapeHtml(draft.id);
  const time = { format: 'date', value: draft.updatedAt, options: {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  } };
  return `<article class="explore-draft">
    <a href="/design/${id}" data-link class="explore-draft__link">
      <span class="studio-row__thumb" aria-hidden="true" data-draft-thumb="${id}" data-revision="${Number(draft.revision)}">${icon('pencil', 20)}</span>
      <span class="explore-draft__detail">
        <strong>${escapeHtml(draft.title)}</strong>
        <time datetime="${escapeHtml(draft.updatedAt)}">${text('studio.explore.editedAt', { time })}</time>
        <span>${text('studio.drafts.continue')} ${icon('arrow', 15)}</span>
      </span>
    </a>
    <button type="button" data-action="archive-design" data-id="${id}"
      ${attr('aria-label', 'studio.drafts.deleteNamed', { title: draft.title })}>${icon('trash', 17)}</button>
  </article>`;
}

export async function mountExploreDrafts(layout, signal) {
  if (signal.aborted || !layout?.isConnected) return;
  const get = (path, options) => api.get(path, options);
  const { items } = await get('/studio/drafts?page=1', { signal, cache: 'no-store' });
  if (signal.aborted || !layout.isConnected || !items.length) return;
  const section = document.createElement('section');
  section.className = 'explore-drafts';
  section.setAttribute('aria-labelledby', 'explore-drafts-title');
  section.innerHTML = `<header>
    <h2 id="explore-drafts-title">${text('studio.explore.title')}</h2>
    <a href="/studio" data-link>${text('studio.explore.all')} ${icon('arrow', 16)}</a>
  </header>
  <div class="explore-drafts__list">${items.slice(0, 3).map(draftCard).join('')}</div>`;
  layout.before(section);
  mountDraftThumbnails({ get, signal })(section);
}
