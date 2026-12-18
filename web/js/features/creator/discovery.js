import { formatCurrency, t } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { creatorCopy as c } from './copy.js';
import { actionDialog, rememberExplore, exploreReturnY } from './community.js';

const fold = value => value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim();
const href = () => location.pathname + location.search;
const keys = ['q', 'source', 'price', 'kind', 'following', 'saved'];

function filterBar(user) {
  const row = document.createElement('div');
  row.className = 'creator-discovery';
  row.dataset.communityFilters = '';
  row.innerHTML = `<label class="creator-discovery-search">${icon('search',18)}
      <input type="search" name="q" maxlength="120" placeholder="${c('exploreSearch')}" aria-label="${c('communitySearch')}">
    </label>
    <select name="price" aria-label="${c('communityPrice')}">
      <option value="">${c('communityAllPrices')}</option><option value="free">${c('workFree')}</option>
      <option value="paid">${c('communityPaid')}</option>
    </select>
    <select name="kind" aria-label="${c('exploreKind')}">
      <option value="">${c('exploreAllKinds')}</option><option value="template">${c('exploreTemplates')}</option>
      <option value="bundle">${c('bundlesTitle')}</option>
    </select>
    ${user?.role === 'sender' ? `<div class="creator-discovery-social">
      <button type="button" data-toggle="following">${icon('user', 16)} ${c('communityFollowingFilter')}</button>
      <button type="button" data-toggle="saved">${icon('heart', 16)} ${c('communitySavedFilter')}</button>
    </div>` : ''}`;
  return row;
}

function fillCard(card, work, actions) {
  const title = e(work.title);
  const detail = '/community/works/' + encodeURIComponent(work.id);
  const author = '/authors/' + encodeURIComponent(work.author.handle);
  const policy = work.priceVnd ? e(formatCurrency(work.priceVnd)) : c('workFree');
  card.innerHTML = `<a class="design-set__art" data-link href="${detail}" aria-label="${title}">
      <img loading="lazy" alt="" src="/api/designs/community/works/${encodeURIComponent(work.id)}/cover?versionId=${encodeURIComponent(work.versionId)}">
    </a>
    ${actions ? `<button type="button" class="creator-discovery-save" data-community="save" aria-pressed="${work.saved}"
      aria-label="${c(work.saved ? 'communityUnsave' : 'communitySave')} · ${title}">${icon('heart', 18)}</button>` : ''}
    <div class="design-set__body">
      <p class="design-set__mode">${c(work.kind === 'bundle' ? 'bundlesTitle' : 'exploreCommunity')} · ${policy}</p>
      <a class="creator-community-card__link" data-link href="${detail}"><h3 class="design-set__name">${title}</h3></a>
      <p class="design-set__note"><a class="creator-byline" data-link href="${author}">${e(work.author.name)}</a>${[work.topic, work.style].filter(Boolean).map(value => ' · ' + e(value)).join('')}</p>
      <div class="design-set__actions">
        ${actions ? `<button type="button" class="btn btn--dark" data-community="${work.priceVnd ? 'purchase' : 'use'}">${work.priceVnd ? t('creator.simBuy') : c('communityUse')}</button>` : ''}
        <a class="btn btn--outline" data-link href="${detail}">${c('communityPreview')}</a>
      </div>
    </div>`;
  card.querySelector('img').addEventListener('error', event => {
    event.target.src = '/assets/stationery-kit/stickers/love-letter.webp';
  }, { once: true });
}


export function mountDiscovery(root, { signal, api, user, navigate, requireLogin, boxes, cards, filter, insert }) {
  const search = filterBar(user);
  const notice = document.createElement('div');
  notice.className = 'creator-discovery-notice';
  notice.setAttribute('role', 'status');
  const header = root.querySelector('.design-sets-page__header');
  header.querySelector('.design-sets-page__kicker').hidden = true;
  header.querySelector('h1').textContent = c('exploreTitle');
  header.querySelector('.design-sets-page__lead').textContent = c('exploreIntro');
  const filterForm = root.querySelector('[data-design-filters]');
  filterForm.querySelector('.design-sets-filters__header').after(search);
  header.after(notice);
  const params = new URLSearchParams(location.search);
  const input = search.querySelector('[name=q]');
  const price = search.querySelector('[name=price]');
  const kind = search.querySelector('[name=kind]');
  const filters = {
    source: '',
    saved: user?.role === 'sender' && params.get('saved') === '1',
    following: user?.role === 'sender' && params.get('following') === '1',
  };
  input.value = (params.get('q') || '').slice(0,120);
  price.value = ['free','paid'].includes(params.get('price')) ? params.get('price') : '';
  kind.value = ['template', 'bundle'].includes(params.get('kind')) ? params.get('kind') : '';
  const searches = new WeakMap();
  const records = new WeakMap();
  const themeNames = boxes.map(box => [box.value, fold(box.parentElement.querySelector('.design-filter__label').textContent)]);
  for (const card of cards) {
    const mode = card.querySelector('.design-set__mode');
    if (mode) mode.prepend('Momevia · ');
    searches.set(card, fold(card.querySelector('.design-set__body').textContent + ' ' + card.dataset.themes));
  }
  function sync() {
    for (const button of search.querySelectorAll('[data-source]'))
      button.setAttribute('aria-pressed', String(button.dataset.source === filters.source));
    for (const button of search.querySelectorAll('[data-toggle]'))
      button.setAttribute('aria-pressed', String(filters[button.dataset.toggle]));
  }
  sync();
  function matches(card) {
    const work = records.get(card);
    if (kind.value && (work?.kind === 'bundle' ? 'bundle' : 'template') !== kind.value) return false;
    if (filters.saved && !work?.saved || filters.following && !work?.following) return false;
    if (price.value === 'free' && work?.priceVnd || price.value === 'paid' && !work?.priceVnd) return false;
    return !input.value || searches.get(card)?.includes(fold(input.value).replace(/^@/, ''));
  }
  function write(next) {
    const values = { source: filters.source, price: price.value, kind: kind.value, q: input.value.trim(),
      saved: filters.saved && '1', following: filters.following && '1' };
    for (const key of keys) {
      if (values[key]) next.set(key, values[key]);
      else next.delete(key);
    }
  }
  function reset() {
    filters.source = input.value = price.value = kind.value = '';
    filters.following = filters.saved = false;
    sync();
  }
  let attempt = 0;
  async function load() {
    const current = ++attempt;
    notice.textContent = c('communityLoading');
    const seen = new Set();
    try {
      let offset = 0;
      do {
        const result = await api.get('/designs/community/works?limit=100&offset=' + offset, { signal });
        if (signal.aborted || current !== attempt) return;
        const items = [];
        for (const work of result.works) {
          if (seen.has(work.id)) continue;
          seen.add(work.id);
          const card = document.createElement('article');
          card.className = 'design-set creator-discovery-card';
          card.dataset.workId = work.id;
          card.dataset.mode = work.mode;
          records.set(card, work);
          searches.set(card, fold([work.title, work.topic, work.style, work.collection, work.author.handle, work.author.name].join(' ')));
          const tags = [work.topic, work.style].filter(Boolean).map(fold);
          const themes = new Set(themeNames.filter(([key, name]) => tags.includes(fold(key)) || tags.includes(name)).map(([key]) => key));
          items.push({ card, themes });
        }
        // Render page one immediately. Further batches add only filter metadata until their page is opened.
        insert(items, offset);
        offset += result.works.length;
        if (!result.works.length || offset >= result.total) break;
      } while (offset < 100000);
      notice.textContent = '';
      const y = exploreReturnY();
      if (y) {
        requestAnimationFrame(() => { if (!signal.aborted) window.scrollTo({ top: y, behavior: 'instant' }); });
      }
    } catch {
      if (signal.aborted || current !== attempt) return;
      notice.innerHTML = `${c('communityError')} <button class="btn btn--outline" type="button" data-community="retry">${c('retry')}</button>`;
      if (!seen.size) insert([], 0);
    }
  }
  const change = () => { sync(); filter(); };
  filterForm.addEventListener('submit', event => { event.preventDefault(); change(); }, { signal });
  input.addEventListener('input', change, { signal });
  price.addEventListener('change', change, { signal });
  kind.addEventListener('change', change, { signal });
  search.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.toggle) {
      const key = button.dataset.toggle;
      filters[key] = !filters[key];
    }
    change();
  }, { signal });
  notice.addEventListener('click', event => { if (event.target.closest('[data-community=retry]')) void load(); }, { signal });
  const mutations = new Map();
  const remember = () => {
    rememberExplore();
    history.replaceState({ ...history.state, exploreReturnY: window.scrollY }, '');
  };
  root.addEventListener('click', async event => {
    const card = event.target.closest('[data-work-id]');
    const work = records.get(card);
    if (!work) return;
    const link = event.target.closest('a[data-link]');
    if (link) {
      remember();
      const url = new URL(link.href);
      url.searchParams.set('from', href());
      link.href = url.pathname + url.search;
      return;
    }
    const button = event.target.closest('[data-community]');
    if (!button || button.disabled) return;
    if (!user) { remember(); requireLogin('/community/works/' + work.id); return; }
    const task = button.dataset.community;
    const save = async collection => {
      const result = await api.post('/designs/community/saves', { workId: work.id, enabled: !work.saved, collection }, { signal });
      if (signal.aborted) return;
      work.saved = result.saved;
      button.setAttribute('aria-pressed', String(work.saved));
      button.setAttribute('aria-label', c(work.saved ? 'communityUnsave' : 'communitySave') + ' · ' + work.title);
      if (filters.saved) filter();
    };
    try {
      if (task === 'save' && !work.saved) {
        actionDialog({ kind: 'save', work, signal, submit: save, restoreFocus: () => button.focus({ preventScroll: true }) });
      } else if (task === 'purchase') {
        const { openPurchase } = await import('./market.js');
        if (!signal.aborted) openPurchase(button, { api, signal, work, navigate });
      } else {
        button.disabled = true;
        if (task === 'save') await save('');
        else {
          if (!mutations.has(work.id)) mutations.set(work.id, crypto.randomUUID());
          const result = await api.post('/designs/community/works/' + work.id + '/use',
            { versionId: work.versionId, mutationId: mutations.get(work.id) }, { signal });
          if (!signal.aborted) { remember(); navigate('/design/' + result.designId); }
        }
      }
    } catch (error) {
      if (!signal.aborted) notice.textContent = c(error.status === 409 ? 'communityChanged' : 'communityActionError');
    } finally { button.disabled = false; }
  }, { signal });
  function reveal(card) {
    const work = records.get(card);
    if (work && !card.childElementCount) fillCard(card, work, !user || user.role === 'sender');
  }
  return { matches, write, reset, load, reveal, filtered: () => Boolean(input.value || price.value || kind.value || filters.following || filters.saved) };
}
