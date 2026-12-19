import { t, currentLocale, formatCurrency, onLocaleChange } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { avatarKey, image } from './avatar.js';
import { creatorCopy as c } from './copy.js';
import { bundleItemType } from './bundles.js';

const apiPath = '/designs/community';
const pageSize = 12;
const modes = { greeting: 'communityGreeting', invitation: 'communityInvitation' };
const prices = { free: 'workFree', paid: 'communityPaid' };
const fields = { photo: 'workPhoto', message: 'workMessage', senderName: 'workSender', recipientName: 'workRecipient' };
const historyScroll = new Map();
const pathScroll = new Map();
let restorePath;

function locationPath() {
  return location.pathname + location.search;
}

function readQuery(params) {
  const get = key => params.get(key) || '';
  const offset = Number(get('offset'));
  return {
    q: get('q').slice(0, 120),
    mode: Object.hasOwn(modes, get('mode')) ? get('mode') : '',
    price: Object.hasOwn(prices, get('price')) ? get('price') : '',
    following: get('following') === '1',
    saved: get('saved') === '1',
    offset: Number.isSafeInteger(offset) && offset >= 0 && offset <= 100000 ? offset : 0,
  };
}

function filterPath(path, filters, from) {
  const params = new URLSearchParams();
  for (const key of ['q', 'mode', 'price', 'offset']) if (filters[key]) params.set(key, String(filters[key]));
  for (const key of ['following', 'saved']) if (filters[key]) params.set(key, '1');
  if (from) params.set('from', from);
  return path + (params.size ? `?${params}` : '');
}

function safeReturn(value) {
  if (!value || !/^\/(?:explore|community(?:\/works\/[a-z\d-]+)?|authors\/[a-z\d-]+)(?:\?|$)/i.test(value)) return '';
  const url = new URL(value, location.origin);
  if (url.origin !== location.origin || url.hash || url.pathname === '/explore' && url.search.length > 1000) return '';
  url.searchParams.delete('from');
  return url.pathname + url.search;
}

function contextualLink(path, from) {
  return filterPath(path, {}, safeReturn(from));
}

function withoutContext(path) {
  const url = new URL(path, location.origin);
  url.searchParams.delete('from');
  return url.pathname + url.search;
}

function rememberScroll(key, path) {
  // Keep a bounded history without storing account data or search terms on disk.
  for (const [map, index] of [[historyScroll, key], [pathScroll, safeReturn(path) || path]]) {
    map.delete(index);
    map.set(index, window.scrollY);
    if (map.size > 40) map.delete(map.keys().next().value);
  }
}

export function rememberExplore() {
  rememberScroll(history.state?.momeviaIndex, locationPath());
}
export function exploreReturnY() {
  const pos = history.state?.exploreReturnY ?? (restorePath === locationPath() ? pathScroll.get(restorePath) : undefined);
  restorePath = undefined;
  return pos;
}

function number(value) {
  return new Intl.NumberFormat(currentLocale()).format(value);
}

function options(items, value) {
  return Object.entries(items).map(([key, label]) => `<option value="${key}"${value === key ? ' selected' : ''}>${c(label)}</option>`).join('');
}

function browseFilters(filters, clear, accountActions) {
  return `<form class="creator-community-filters" data-community-filters aria-label="${c('communityFilters')}">
    <div class="creator-field"><label for="community-search">${c('communitySearch')}</label>
      <input type="search" id="community-search" name="q" maxlength="120" value="${e(filters.q)}" placeholder="${c('communityQueryHint')}">
    </div>
    <div class="creator-field"><label for="community-mode">${c('communityMode')}</label>
      <select id="community-mode" name="mode"><option value="">${c('communityAllModes')}</option>${options(modes, filters.mode)}</select>
    </div>
    <div class="creator-field"><label for="community-price">${c('communityPrice')}</label>
      <select id="community-price" name="price"><option value="">${c('communityAllPrices')}</option>${options(prices, filters.price)}</select>
    </div>
    <button type="submit" class="btn btn--dark">${icon('search', 17)} ${c('communityApply')}</button>
    <div class="creator-community-filters__extras">
      ${accountActions ? `<label><input type="checkbox" name="following"${filters.following ? ' checked' : ''}> ${c('communityFollowingFilter')}</label>
      <label><input type="checkbox" name="saved"${filters.saved ? ' checked' : ''}> ${c('communitySavedFilter')}</label>` : ''}
      ${filters.q || filters.mode || filters.price || filters.following || filters.saved ? `<a class="creator-back" href="${e(clear)}" data-link>${c('communityClear')}</a>` : ''}
    </div>
  </form>`;
}

function pageNav(path, filters, origin, total) {
  if (total <= pageSize && !filters.offset) return '';
  function href(offset) { return e(filterPath(path, { ...filters, offset }, origin)); }
  const index = Math.floor(filters.offset / pageSize) + 1;
  return `<nav class="creator-community-pagination" aria-label="${c('communityPagination')}">
    ${filters.offset > 0 ? `<a class="btn btn--outline" href="${href(Math.max(0, filters.offset - pageSize))}" data-link>${icon('arrow-left', 17)} ${c('communityPrevious')}</a>` : ''}
    <span aria-current="page">${c('communityPage')} ${number(index)}</span>
    ${filters.offset + pageSize < total ? `<a class="btn btn--outline" href="${href(filters.offset + pageSize)}" data-link>${c('communityNext')} ${icon('arrow', 17)}</a>` : ''}
  </nav>`;
}

function authorLink(author, from) {
  if (!author?.handle) return '';
  const href = contextualLink(`/authors/${encodeURIComponent(author.handle)}`, from);
  return `<a class="creator-byline" href="${e(href)}" data-link>${e(author.name)}</a>`;
}

function cover(work, detail = false) {
  const url = `/api${apiPath}/works/${encodeURIComponent(work.id)}/cover?versionId=${encodeURIComponent(work.versionId)}`;
  return `<div class="creator-community-cover${detail ? ' creator-community-cover--detail' : ''}">
    <img src="${e(url)}" alt="${detail ? e(`${c('communityCover')} ${work.title}`) : ''}" decoding="async"${detail ? '' : ' loading="lazy"'} data-community-cover>
  </div>`;
}

function price(work) {
  return work.priceVnd > 0 ? e(formatCurrency(work.priceVnd)) : c('workFree');
}

function workAction(work, action, label, symbol, { dark = false, busy = false } = {}) {
  return `<button type="button" class="btn btn--${dark ? 'dark' : 'outline'}" data-community="${action}" data-id="${e(work.id)}"${busy ? ' disabled' : ''}>${icon(symbol, 17)} ${action === 'purchase' ? t('creator.simBuy') : c(label)}</button>`;
}

function workCard(work, from, actions, busy) {
  const href = contextualLink(`/community/works/${encodeURIComponent(work.id)}`, from);
  return `<article class="creator-community-card">
    <a href="${e(href)}" class="creator-community-card__link" data-link aria-label="${e(`${c('communityPreview')} · ${work.title}`)}">
      ${cover(work)}
      <div class="creator-community-card__top">
        <h3>${e(work.title)}</h3><span class="creator-community-price">${price(work)}</span>
      </div>
    </a>
    <div class="creator-community-card__bottom">
      ${authorLink(work.author, from)}
      ${actions ? `<button type="button" class="creator-community-save" data-community="save" data-id="${e(work.id)}" aria-label="${e(`${c(work.saved ? 'communityUnsave' : 'communitySave')} · ${work.title}`)}" aria-pressed="${Boolean(work.saved)}"${busy ? ' disabled' : ''}>${icon('heart', 20)}</button>` : ''}
    </div>
  </article>`;
}

function metrics(items, className) {
  return `<dl class="${className}">${items.filter(([, count]) => Number.isFinite(count)).map(([key, count]) =>
    `<div><dt>${c(key)}</dt><dd>${number(count)}</dd></div>`).join('')}</dl>`;
}

function authorHero(author, actions, busy) {
  const avatar = avatarKey(author.avatar);
  return `<header class="creator-community-author">
    <div class="creator-cover" aria-hidden="true">${icon('sparkles', 48)}${icon('sparkles', 27)}</div>
    <div class="creator-community-author__body">
      <div class="creator-avatar" data-avatar="${avatar}" role="img" aria-label="${c(avatar)}">${image(author.avatar)}</div>
      <div><h1>${e(author.name)}</h1><p class="creator-handle">@${e(author.handle)}</p>${author.bio ? `<p class="creator-bio">${e(author.bio)}</p>` : ''}</div>
      ${actions ? `<button type="button" class="btn btn--${author.following ? 'outline' : 'dark'}" data-community="follow" aria-pressed="${Boolean(author.following)}"${busy ? ' disabled' : ''}>${icon('user', 18)} ${c(author.following ? 'communityUnfollow' : 'communityFollow')}</button>` : ''}
      ${metrics([['communityFollowers', author.followers], ['communityUses', author.uses]], 'creator-community-metrics')}
    </div>
  </header>`;
}

function workDetail(work, from, actions, busy) {
  const madePersonal = (work.fields || []).filter(key => Object.hasOwn(fields, key));
  const labels = [Object.hasOwn(modes, work.mode) ? c(modes[work.mode]) : '', work.topic, work.style, work.collection].filter(Boolean);
  return `<article class="creator-community-detail">
    ${cover(work, true)}
    <section class="creator-panel creator-community-detail__body">
      <p>${authorLink(work.author, from)}</p>
      <h1>${e(work.title)}</h1>
      <p><span class="creator-community-price">${price(work)}</span></p>
      ${work.kind === 'bundle' ? `<p>${e(work.description || '')}</p>
        <h2>${c('bundleIncluded')}</h2>
        <ol>${work.items.map(item => `<li>${e([bundleItemType(item.kind), item.title].filter(Boolean).join(' · '))}</li>`).join('')}</ol>
        <p class="creator-help">${c('bundleScope')}</p>` : ''}
      ${labels.length ? `<ul class="creator-community-tags">${labels.map(label => `<li>${e(label)}</li>`).join('')}</ul>` : ''}
      ${madePersonal.length ? `<div><h2>${c('workFields')}</h2>
        <ul class="creator-community-tags">${madePersonal.map(key => `<li>${icon('check', 16)} ${c(fields[key])}</li>`).join('')}</ul>
      </div>` : ''}
      ${metrics([['communityUses', work.uses], ['communitySaves', work.saves]], 'creator-community-metrics')}
      ${actions ? `<div class="creator-actions">
        ${work.priceVnd > 0 ? workAction(work, 'purchase', null, 'receipt', { dark: true, busy }) : workAction(work, 'use', busy === 'use' ? 'communityUsing' : 'communityUse', 'pencil', { dark: true, busy })}
        ${workAction(work, 'save', work.saved ? 'communityUnsave' : 'communitySave', 'heart', { busy })}
        ${workAction(work, 'report', 'communityReport', 'flag', { busy })}
      </div>` : ''}
    </section>
  </article>`;
}

export function actionDialog({ kind, work, signal, submit, restoreFocus }) {
  const report = kind === 'report';
  const dialog = document.createElement('dialog');
  dialog.className = 'creator-page creator-community-dialog confirm-dialog';
  dialog.setAttribute('aria-labelledby', 'community-dialog-title');
  dialog.innerHTML = `<form class="confirm-dialog__body">
    <h2 id="community-dialog-title">${c(report ? 'communityReport' : 'communitySave')}</h2>
    <p class="confirm-dialog__lead">${e(work.title)}</p>
    <div class="creator-field"><label for="community-action-text">${c(report ? 'reason' : 'workCollection')}</label>
      ${report ? `<textarea name="text" id="community-action-text" rows="4" maxlength="300" aria-describedby="community-report-help" required></textarea>
        <span id="community-report-help" class="creator-help">${c('communityReportHelp')}</span>`
        : '<input id="community-action-text" name="text" maxlength="50">'}
    </div>
    <p class="creator-feedback" role="alert" hidden data-dialog-feedback></p>
    <div class="confirm-dialog__actions">
      <button type="button" class="btn btn--outline" data-dialog-dismiss>${c('cancel')}</button>
      <button type="submit" class="btn btn--dark">${c(report ? 'communityReportSend' : 'save')}</button>
    </div>
  </form>`;
  const form = dialog.querySelector('form');
  const input = form.elements.text;
  const feedback = dialog.querySelector('[data-dialog-feedback]');
  let busy = false;
  function close() { if (dialog.open) dialog.close(); }
  function showError(key) { feedback.hidden = false; feedback.textContent = c(key); }
  input.addEventListener('input', () => { feedback.hidden = true; });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('click', event => {
    if (!busy && (event.target === dialog || event.target.closest('[data-dialog-dismiss]'))) close();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const value = input.value.trim();
    if (report && !value) { showError('communityReportHelp'); input.focus(); return; }
    busy = true;
    form.setAttribute('aria-busy', 'true');
    form.querySelectorAll('button').forEach(button => { button.disabled = true; });
    input.readOnly = true;
    try {
      await submit(value);
      close();
    } catch (error) {
      if (dialog.open) showError(error.status === 401 ? 'signIn' : 'communityActionError');
    } finally {
      busy = false;
      form.removeAttribute('aria-busy');
      form.querySelectorAll('button').forEach(button => { button.disabled = false; });
      input.readOnly = false;
    }
  });
  dialog.addEventListener('close', () => {
    signal?.removeEventListener('abort', close);
    dialog.remove();
    if (!signal?.aborted) restoreFocus();
  }, { once: true });
  signal?.addEventListener('abort', close, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  input.focus();
}

export async function mountCommunity(host, { api, user, navigate, signal, handle, id, requireLogin }) {
  if (signal?.aborted) return;
  const root = document.createElement('div');
  root.className = 'creator-page';
  host.replaceChildren(root);
  const path = location.pathname;
  const href = locationPath();
  const entry = `${history.state?.momeviaIndex ?? ''}:${href}`;
  const restoredScroll = historyScroll.get(entry) ?? (restorePath === href ? pathScroll.get(href) : undefined);
  restorePath = undefined;
  const params = new URLSearchParams(location.search);
  const origin = safeReturn(params.get('from'));
  const filters = readQuery(params);
  const draftFilters = { ...filters };
  const accountActions = !user || user.role === 'sender';
  const loginFilter = !user && (filters.saved || filters.following);
  const signIn = target => requireLogin(withoutContext(target));
  const current = () => host.contains(root) && locationPath() === href && !signal?.aborted;
  const mutations = new Map();
  let busy = '';
  let loading = false;
  let error = false;
  let status = '';
  let success = false;
  let data;

  function render() {
    if (!current()) return;
    const active = root.contains(document.activeElement) ? document.activeElement : null;
    const author = data?.author;
    const detail = id ? data?.works?.[0] : undefined;
    const back = origin || '/explore';
    const backLabel = back.startsWith('/explore') ? 'communityExplore' : 'communityBack';
    root.innerHTML = `<div class="creator-wrap creator-community">
      <a class="creator-back" href="${e(back)}" data-link data-community-back>${icon('arrow-left', 17)} ${c(backLabel)}</a>
      ${detail ? '' : author && handle ? authorHero(author, accountActions, busy) : ''}
      ${!id && (!handle || author) ? browseFilters(draftFilters, filterPath(path, {}, origin), accountActions) : ''}
      ${status ? `<div class="creator-feedback" data-tone="${success ? 'success' : 'error'}" role="${success ? 'status' : 'alert'}">
        <p>${c(status)}</p>${status === 'communityChanged' ? `<button type="button" class="btn btn--outline" data-community="retry">${c('retry')}</button>` : ''}
      </div>` : ''}
      ${loginFilter ? `<div class="creator-panel"><p>${c('communityRequireLogin')}</p><button type="button" class="btn btn--dark" data-community="login">${c('communityLogin')}</button></div>` : ''}
      ${loading ? `<p class="creator-panel" role="status">${c('communityLoading')}</p>` : ''}
      ${error ? `<div class="creator-panel" role="alert"><p>${c('communityError')}</p><button class="btn btn--outline" type="button" data-community="retry">${c('retry')}</button></div>` : ''}
      ${!data ? '' : detail ? workDetail(detail, href, accountActions, busy)
        : id || (handle && !author) ? `<p class="creator-panel">${c(id ? 'communityWorkMissing' : 'communityAuthorMissing')}</p>`
          : `<section class="creator-community-results" aria-labelledby="community-results-title">
              <h2 id="community-results-title">${c(handle ? 'communityAuthorWorks' : 'communityResults')}</h2>
              ${data.works.length ? `<div class="creator-community-grid">${data.works.map(work => workCard(work, href, accountActions, busy)).join('')}</div>`
                : `<p class="creator-panel">${c('communityEmpty')}</p>`}
              ${pageNav(path, filters, origin, data.total)}
            </section>`}
    </div>`;
    if (active?.id) root.querySelector(`#${active.id}`)?.focus({ preventScroll: true });
  }

  async function load() {
    if (loading || loginFilter || !current()) return;
    loading = true;
    error = false;
    status = '';
    render();
    const query = new URLSearchParams({ limit: String(id ? 1 : pageSize), offset: String(id ? 0 : filters.offset) });
    if (id) query.set('id', id);
    else {
      if (handle) query.set('handle', handle);
      for (const key of ['q', 'mode', 'price']) if (filters[key]) query.set(key, filters[key]);
      for (const key of ['following', 'saved']) if (filters[key]) query.set(key, '1');
    }
    try {
      const result = await api.get(`${apiPath}/works?${query}`, { signal });
      if (current()) data = result;
    } catch (cause) {
      if (current()) {
        if (cause.status === 404 && (id || handle)) data = { works: [], author: null, total: 0 };
        else error = true;
      }
    } finally {
      loading = false;
      render();
    }
  }

  function updateSaved(work, saved) {
    if (work.saved !== saved && Number.isFinite(work.saves)) work.saves = Math.max(0, work.saves + (saved ? 1 : -1));
    work.saved = saved;
    if (filters.saved && !saved) {
      data.works = data.works.filter(item => item.id !== work.id);
      data.total = Math.max(0, data.total - 1);
    }
    status = saved ? 'communitySaved' : 'communityUnsaved';
    success = true;
  }

  function restoreControl(action, workId) {
    const control = Array.from(root.querySelectorAll(`[data-community="${action}"]`)).find(button => button.dataset.id === workId);
    control?.focus({ preventScroll: true });
  }

  async function mutate(action, task, workId) {
    busy = action;
    status = '';
    render();
    try { await task(); }
    catch (cause) {
      if (current()) {
        status = cause.status === 401 ? 'signIn' : cause.status === 409 && action === 'use' ? 'communityChanged'
          : action === 'use' ? 'communityUseError' : 'communityActionError';
        success = false;
      }
    } finally {
      busy = '';
      render();
      if (current()) restoreControl(action, workId);
    }
  }

  async function save(work, enabled, collection = '') {
    const result = await api.post(`${apiPath}/saves`, { workId: work.id, enabled, collection }, { signal });
    if (!current()) return;
    updateSaved(work, result.saved);
    render();
  }

  root.addEventListener('input', event => {
    const input = event.target;
    if (!input.form?.matches('[data-community-filters]')) return;
    draftFilters[input.name] = input.type === 'checkbox' ? input.checked : input.value;
  }, { signal });
  root.addEventListener('submit', event => {
    if (!event.target.matches('[data-community-filters]')) return;
    event.preventDefault();
    const target = filterPath(path, { ...draftFilters, q: draftFilters.q.trim(), offset: 0 }, origin);
    rememberScroll(entry, href);
    if (!user && (draftFilters.saved || draftFilters.following)) signIn(target);
    else if (target === href) void load();
    else navigate(target);
  }, { signal });
  root.addEventListener('click', event => {
    const link = event.target.closest('a[data-link]');
    if (link && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      rememberScroll(entry, href);
      if (link.hasAttribute('data-community-back')) restorePath = link.pathname + link.search;
    }
    const button = event.target.closest('[data-community]');
    const action = button?.dataset.community;
    if (!action || busy) return;
    if (action === 'retry') { void load(); return; }
    if (action === 'login') { signIn(href); return; }
    if (!accountActions || !signIn(href)) return;
    if (action === 'follow' && data.author) void mutate(action, async () => {
      const author = data.author;
      const result = await api.post(`${apiPath}/follows`, { handle: author.handle, enabled: !author.following }, { signal });
      if (!current()) return;
      if (result.following !== author.following && Number.isFinite(author.followers))
        author.followers = Math.max(0, author.followers + (result.following ? 1 : -1));
      author.following = result.following;
    });
    const work = data?.works.find(item => item.id === button.dataset.id);
    if (!work) return;
    if (action === 'purchase' && work.priceVnd > 0) {
      void import('./market.js').then(({ openPurchase }) => {
        if (current()) openPurchase(button, { api, signal, work, navigate });
      }).catch(() => { if (current()) { error = true; render(); } });
      return;
    }
    if (action === 'use' && !work.priceVnd) void mutate(action, async () => {
      const key = `${work.id}:${work.versionId}`;
      if (!mutations.has(key)) mutations.set(key, crypto.randomUUID());
      const result = await api.post(`${apiPath}/works/${encodeURIComponent(work.id)}/use`,
        { versionId: work.versionId, mutationId: mutations.get(key) }, { signal });
      if (!current()) return;
      mutations.delete(key);
      rememberScroll(entry, href);
      navigate(`/design/${encodeURIComponent(result.designId)}`);
    }, work.id);
    if (action === 'save' && work.saved) void mutate(action, () => save(work, false), work.id);
    if ((action === 'save' && !work.saved) || action === 'report') actionDialog({
      kind: action, work, signal, restoreFocus: () => restoreControl(action, work.id),
      submit: async value => {
        if (action === 'save') { await save(work, true, value); return; }
        await api.post(`${apiPath}/reports`, { workId: work.id, versionId: work.versionId, reason: value }, { signal });
        if (!current()) return;
        status = 'communityReported';
        success = true;
        render();
      },
    });
  }, { signal });
  root.addEventListener('error', event => {
    if (event.target.matches('[data-community-cover]')) {
      event.target.removeAttribute('data-community-cover');
      event.target.src = '/assets/stationery-kit/stickers/love-letter.webp';
    }
  }, { capture: true, signal });
  window.addEventListener('scroll', () => {
    if (current() && !loading) rememberScroll(entry, href);
  }, { passive: true, signal });
  const unlocalize = onLocaleChange(() => current() ? render() : unlocalize());
  signal?.addEventListener('abort', unlocalize, { once: true });
  render();
  await load();
  if (restoredScroll) requestAnimationFrame(() => { if (current()) window.scrollTo({ top: restoredScroll, behavior: 'instant' }); });
}
