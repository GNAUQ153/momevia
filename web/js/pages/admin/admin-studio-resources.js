import { selectMarkup } from '../../ui/select.js';
import { buttonMarkup, fieldMarkup as field, inputMarkup, textareaMarkup } from '../../ui/controls.js';
import { escapeHtml as e } from '../../core/api.js';
import { attr, currentLocale, message, priceText, t, text } from '../../core/i18n.js';
import { createCardDesign, CARD_CHOICES } from '../../shared/card-studio/index.js';
import { CARD_FONTS, CardView } from '../../features/card-studio/render/card.js';
import { applyBackground, CardExperience } from '../../features/card-studio/render/experience.js';
import { effectIcon } from '../../features/card-studio/render/ambience.js';
import { patternPaint, svg } from '../../features/card-studio/render/paint.js';
import { cardInitials, cardText, playerLabels } from '../../features/card-studio/player.js';
import { icon } from '../../ui/icons.js';
import { mountAdminResourceUpload, resourceMediaRights } from './admin-resource-upload.js';
import { catalogPricingVisible as pricing } from '../admin-pricing.js';

const catalogPath = '/designs/admin/studio-catalog';
const resourcePath = '/designs/admin/studio-resources';
const resourceTypes = ['background', 'pattern', 'frame', 'font', 'music', 'sfx', 'effect'];
const copy = (key, values) => text('admin.studioResources.' + key, values);
const catalogCopy = key => text('admin.studioCatalog.' + key);
const local = record => e(record?.[currentLocale()] ?? '');
const date = value => text('common.values.date', { date: { format: 'date', value, options: { dateStyle: 'medium', timeStyle: 'short' } } });
const maxPrice = 999999999;
const samplePhoto = '/assets/envelope-studio/original-seven/liquid-chrome/chrome-heart-photo.png';
const audioSrc = /^(?:\/assets\/music\/(?:[a-z0-9_-]+\/)*[a-z0-9._-]+\.(?:mp3|wav|ogg)|\/api\/designs\/sfx\/[a-z0-9_-]+\/[a-z0-9_-]+)$/i;

const formInput = (name, value = '', attributes) => inputMarkup({ name, value, ...attributes });
const formArea = (name, value) => textareaMarkup({ name, maxlength: 1000, rows: 2 }, value);
const selections = (values, label) => values.map(value => `<option value="${e(value)}">${label(value)}</option>`).join('');
const button = (label, props = '', style = 'outline') => `<button class="btn btn--${style}" ${props}>${label}</button>`;
const requestError = error => `<p role="alert">${error.messageKey ? text(error.messageKey) : e(error.message)}</p>`;
const price = value => Number.isInteger(value) && value >= 0 ? priceText(value) : copy('commerce.unset');
const pricingDiffers = item => item.publishedRevision != null &&
  (item.draft.priceVnd ?? null) !== (item.published?.priceVnd ?? null);
const catalogActions = item => [
  item.status === 'published' ? 'hide' : item.status === 'hidden' ? 'restore' : null,
  item.draft.definition ? 'publish' : null,
].filter(Boolean);

function commandForm(actions, reasons, inline = false) {
  return `<form class="admin-studio-resources__actions${inline ? ' admin-resource-inline-form' : ''}" data-resource-action${inline ? '="inline"' : ''}>
    ${field(catalogCopy('reason'), selectMarkup({ required: true, name: 'reason' }, `<option value="">${copy('commerce.chooseReason')}</option>
      ${selections(reasons, value => text('admin.audit.reason.' + value))}`))}
    ${actions.map(action => button(catalogCopy('action.' + action), `type="submit" value="${action}"`)).join('')}
    ${inline ? button(text('common.actions.close'), 'type="button" data-resource-inline-close') : ''}
  </form>`;
}

function paged(pagination, attribute) {
  if (pagination.totalPages <= 1) return '';
  const { page, totalPages } = pagination;
  return `<nav class="pagination" ${attr('aria-label', 'designSets.pagination.label')}>
    ${button(text('catalog.pagination.prev'), `type="button" ${attribute}="${page - 1}"${page === 1 ? ' disabled' : ''}`)}
    <span>${page} / ${totalPages}</span>
    ${button(text('catalog.pagination.next'), `type="button" ${attribute}="${page + 1}"${page >= totalPages ? ' disabled' : ''}`)}
  </nav>`;
}

function rowPrice(item, writable) {
  const amount = item.draft.priceVnd ?? null;
  const published = pricingDiffers(item)
    ? `<small>${copy('commerce.publishedPrice')} · ${price(item.published?.priceVnd)}</small>` : '';
  if (!writable) return price(amount) + published;
  return `<form class="resource-price-editor" data-row-price="${e(item.id)}" data-revision="${item.revision}">
    <label><span class="visually-hidden">${copy('commerce.priceField')} · ${local(item.draft.name)}</span>
      ${inputMarkup({ type: 'number', inputmode: 'numeric', name: 'priceVnd', min: 0, max: maxPrice, step: 1,
        value: amount ?? '', placeholder: message('admin.studioResources.commerce.unset'), 'aria-describedby': 'resource-price-note' })}
    </label>
    ${buttonMarkup({ type: 'submit', class: 'admin-resource-compare__command', disabled: true }, copy('savePrice'))}
    ${amount === 0 ? `<small>${price(0)}</small>` : ''}${published}
    <div data-price-error role="alert"></div>
  </form>`;
}

function resourceList({ items, pagination }, selectedId, writable, canCommand) {
  return `${items.length ? `${pricing ? `<p class="resource-price-note" id="resource-price-note">${copy('inlinePriceHelp')}</p>` : ''}
    <table class="admin-resource-compare resource-settings-table">
    <caption>${copy('comparison.caption')}</caption>
    <colgroup><col class="col-preview"><col class="col-name"><col class="col-type">${pricing ? '<col class="col-price">' : ''}<col class="col-status"><col class="col-actions"></colgroup>
    <thead><tr><th scope="col">${copy('comparison.sample')}</th><th scope="col">${copy('nameColumn')}</th>
      <th scope="col">${catalogCopy('resourceType')}</th>${pricing ? `<th scope="col">${copy('commerce.priceField')}</th>` : ''}
      <th scope="col">${text('admin.accounts.status')}</th><th scope="col">${text('admin.accounts.action')}</th></tr></thead>
    <tbody>${items.map(item => {
      const actions = canCommand ? catalogActions(item) : [];
      const publishChanged = actions[0] !== 'publish' && actions.includes('publish') &&
        JSON.stringify(item.draft) !== JSON.stringify(item.published);
      return `<tr class="admin-resource-compare__row">
        <td class="resource-preview-cell"><div class="admin-resource-compare__sample" data-resource-sample="${e(item.id)}"></div></td>
        <th scope="row" class="resource-name-cell"><strong>${local(item.draft.name)}</strong><small>${e(item.id)}</small></th>
        <td class="resource-type-cell"><span class="resource-mobile-label">${catalogCopy('resourceType')}</span>${catalogCopy('resource.' + item.draft.resourceType)}</td>
        ${pricing ? `<td class="resource-price-cell"><span class="resource-mobile-label">${copy('commerce.priceField')}</span>${rowPrice(item,writable)}</td>` : ''}
        <td class="resource-state-cell"><span data-status="${e(item.status)}">${catalogCopy('status.' + item.status)}</span>
          <small>${catalogCopy('revision')} ${item.revision}</small></td>
        <td class="resource-action-cell"><div>
          <button class="admin-resource-compare__command resource-settings-link" type="button" data-resource-id="${e(item.id)}"
            ${attr('aria-label', 'admin.studioResources.settingsFor', { name: item.draft.name[currentLocale()] })}
            aria-controls="admin-resource-detail"${item.id === selectedId ? ' aria-current="true"' : ''}>${copy('settings')}</button>
          ${publishChanged ? `<button class="admin-resource-compare__command" type="button" data-resource-publish="${e(item.id)}"
            aria-expanded="false" aria-controls="resource-command-${e(item.id)}">${catalogCopy('action.publish')}</button>` : ''}
          ${actions.length ? `<button class="admin-resource-compare__command" type="button" data-resource-inline="${e(item.id)}" data-choice="${actions[0]}"
            aria-expanded="false" aria-controls="resource-command-${e(item.id)}">${catalogCopy('action.' + actions[0])}</button>` : ''}
        </div></td>
      </tr>${actions.length ? `<tr id="resource-command-${e(item.id)}" data-resource-command-row="${e(item.id)}" hidden><td colspan="6"></td></tr>` : ''}`;
    }).join('')}</tbody></table>` : `<p>${text('adminLibrary.empty')}</p>`}
    ${paged(pagination, 'data-resource-page')}`;
}

function detailMarkup(item, writable, reasons) {
  const draft = item.draft, rights = draft.rights ?? {};
  const audio = ['music', 'sfx'].includes(draft.resourceType);
  const actions = catalogActions(item);
  const uploaded = draft.cover ? `<section><h3>${copy('comparison.uploadedPreview')}</h3>
    <img class="admin-resource-upload__image" loading="lazy" data-resource-uploaded-preview alt=""
      src="/api${catalogPath}/resource/${encodeURIComponent(item.id)}/preview?revision=${item.revision}">
    <div data-resource-uploaded-state></div>${resourceMediaRights(draft.cover.rights)}</section>` : '';
  const audioSample = audio && draft.audioSample ? `<section><h3>${copy('comparison.uploadedAudio')}</h3>
    <p>${copy('comparison.audioDuration', { seconds: { format: 'number', value: draft.audioSample.durationMs / 1000 } })}</p>
    <audio controls preload="none" data-resource-uploaded-audio ${attr('aria-label', 'admin.studioResources.comparison.uploadedAudio')}
      src="/api${catalogPath}/resource/${encodeURIComponent(item.id)}/audio?revision=${item.revision}"></audio>
    <div data-resource-uploaded-audio-state></div>${resourceMediaRights(draft.audioSample.rights)}</section>` : '';
  return `<section aria-labelledby="admin-resource-name" class="admin-resource-detail">
    <header class="admin-resource-detail__heading">
      <h2 id="admin-resource-name" tabindex="-1">${local(draft.name)}</h2>
      ${button(copy('commerce.backToList'), 'type="button" data-resource-close')}
    </header>
    <dl class="admin-studio-resources__identity">
      <div><dt>${catalogCopy('resourceType')}</dt><dd>${catalogCopy('resource.' + draft.resourceType)}</dd></div>
      <div><dt>${catalogCopy('id')}</dt><dd>${e(item.id)}</dd></div>
      <div><dt>${text('admin.accounts.status')}</dt><dd>${catalogCopy('status.' + item.status)}</dd></div>
      <div><dt>${catalogCopy('revision')}</dt><dd>${item.revision}</dd></div>
      <div><dt>${copy('publishedVersion')}</dt><dd>${item.publishedRevision ?? text('common.values.noData')}</dd></div>
      ${item.revision > 1 && item.updatedAt ? `<div><dt>${copy('lastChanged')}</dt><dd>${date(item.updatedAt)}</dd></div>` : ''}
      ${pricing ? `<div><dt>${copy(pricingDiffers(item) ? 'commerce.draftPrice' : 'commerce.price')}</dt><dd>${price(draft.priceVnd)}</dd></div>` : ''}
      ${pricing && pricingDiffers(item) ? `<div><dt>${copy('commerce.publishedPrice')}</dt><dd>${price(item.published?.priceVnd)}</dd></div>` : ''}
      ${draft.definition?.version ? `<div><dt>${copy('assetVersion')}</dt><dd>${e(draft.definition.version)}</dd></div>` : ''}
    </dl>
    <nav class="resource-detail-links" ${attr('aria-label', 'admin.studioResources.settings')}>
      <a href="#resource-edit-fields">${copy('settings')}</a>
      <a href="#resource-asset-files">${copy('mediaFiles')}</a>
      <a href="#resource-usage-info">${copy('usage')}</a>
      <a href="#resource-revisions">${catalogCopy('history')}</a>
    </nav>
    <h3 id="resource-edit-fields">${copy('settings')}</h3>
    <form data-resource-edit>
      <fieldset${writable ? '' : ' disabled'}>
        ${field(text('adminLibrary.nameVi'), formInput('nameVi', draft.name.vi, { maxlength: 160, required: true }))}
        ${field(text('adminLibrary.nameEn'), formInput('nameEn', draft.name.en, { maxlength: 160, required: true }))}
        ${field(catalogCopy('descriptionVi'), formArea('descriptionVi', draft.description.vi))}
        ${field(catalogCopy('descriptionEn'), formArea('descriptionEn', draft.description.en))}
        ${field(catalogCopy('order'), formInput('order', draft.order, { type: 'number', min: 0, max: 100000, required: true }))}
        ${pricing ? `${field(copy('commerce.priceField'), formInput('priceVnd', draft.priceVnd ?? '',
          { type: 'number', inputmode: 'numeric', min: 0, max: maxPrice, step: 1, 'aria-describedby': 'resource-price-description' }))}
        <small id="resource-price-description">${copy('commerce.priceHint')}</small>` : ''}
        ${field(catalogCopy('rightsAuthor'), formInput('author', rights.author, { maxlength: 160 }))}
        ${field(catalogCopy('rightsLicense'), formInput('license', rights.license, { maxlength: 160 }))}
        ${field(catalogCopy('rightsSource'), formInput('sourceUrl', rights.sourceUrl, { type: 'url', maxlength: 600 }))}
      </fieldset>
      ${writable ? button(text('adminLibrary.save'), 'type="submit"', 'dark') : ''}
    </form>
    ${writable && reasons.length && actions.length ? commandForm(actions, reasons) : ''}
    <div role="status" data-resource-notice></div>
    <section><h3 id="resource-asset-files">${copy(audio ? 'comparison.sourceAudio' : 'preview')}</h3><div class="admin-studio-resources__preview" data-resource-preview></div></section>
    ${uploaded}${audioSample}
    ${writable ? `<div class="admin-studio-resources__actions">
      ${button(copy('upload.previewAction'), 'type="button" data-resource-upload="image" aria-controls="admin-resource-upload"')}
      ${audio ? button(copy('upload.audioTitle'), 'type="button" data-resource-upload="audio" aria-controls="admin-resource-upload"') : ''}
    </div>` : ''}
    <section><h3 id="resource-usage-info">${copy('usage')}</h3><div aria-live="polite" data-resource-usage></div></section>
    <section><h3 id="resource-revisions">${catalogCopy('history')}</h3><div aria-live="polite" data-resource-history></div></section>
  </section>`;
}

function compactAudio(host, content, src, signal, playAudio, isReference = false) {
  const label = { name: content.name?.[currentLocale()] ?? content.definition?.token };
  host.insertAdjacentHTML('beforeend', `<button class="admin-resource-compare__audio" type="button" aria-pressed="false"
    ${isReference ? 'data-resource-reference-audio' : ''}
    ${attr('aria-label', 'admin.studioResources.comparison.play', label)}>${icon('play', 19)}</button>`);
  const control = host.querySelector('button');
  control.addEventListener('click', () => playAudio(src, control), { signal });
}

function showPreview(host, content, signal, playAudio) {
  const { resourceType, definition } = content;
  const token = definition?.token;
  function container(className) {
    const node = document.createElement('div');
    node.className = className;
    host.append(node);
    return node;
  }
  if (resourceType === 'background' && CARD_CHOICES.background.includes(token)) {
    applyBackground(container('admin-studio-resources__swatch'), { kind: token, color: '#f9edea', accent: '#ad81ab' });
  } else if (resourceType === 'pattern' && CARD_CHOICES.pattern.includes(token)) {
    const defs = svg('defs');
    const paint = patternPaint(defs, token, '#95668f', { bounds: { width: 240, height: 120 } });
    container('admin-studio-resources__swatch').append(svg('svg', { viewBox: '0 0 240 120', 'aria-hidden': 'true' },
      defs, svg('rect', { width: 240, height: 120, fill: '#f9edea' }), paint && svg('rect', { width: 240, height: 120, fill: paint })));
  } else if (resourceType === 'frame' && CARD_CHOICES.frame.includes(token)) {
    const frame = container('admin-studio-resources__frame');
    const card = new CardView({ assetUrl: () => samplePhoto });
    frame.append(card.renderElement({ id: 'preview', type: 'image', x: 0, y: 0, rotation: 0, width: playAudio ? 44 : 132, height: playAudio ? 35 : 104,
      props: { frame: token, assetId: 'sample' } }, 0));
  } else if (resourceType === 'font' && Object.hasOwn(CARD_FONTS, token)) {
    const sample = document.createElement('p');
    if (playAudio) sample.textContent = 'Aa';
    else sample.innerHTML = copy('fontSample');
    sample.style.fontFamily = CARD_FONTS[token].family;
    sample.className = 'admin-studio-resources__font';
    host.append(sample);
  } else if (['music', 'sfx'].includes(resourceType) && audioSrc.test(definition?.src)) {
    if (playAudio) {
      compactAudio(host, content, definition.src, signal, playAudio);
      return;
    }
    const player = document.createElement('audio');
    player.controls = true;
    player.preload = 'none';
    player.src = definition.src;
    player.addEventListener('error', () => {
      if (!signal.aborted) host.innerHTML = `<p role="alert">${copy('previewUnavailable')}</p>`;
    }, { signal, once: true });
    signal.addEventListener('abort', () => { player.pause(); player.removeAttribute('src'); player.load(); }, { once: true });
    host.append(player);
  } else if (resourceType === 'effect' && CARD_CHOICES.openEffect.includes(token)) {
    host.append(effectIcon(token));
    if (playAudio || token === 'none') return;
    const action = container('admin-studio-resources__effect-actions');
    action.innerHTML = button(copy('playEffect'), 'type="button"');
    const stage = container('cs-player admin-studio-resources__experience');
    let playback;
    action.addEventListener('click', () => {
      playback?.abort();
      playback = new AbortController();
      const design = createCardDesign({ copy: t });
      design.openEffect = { kind: token, intensity: 1, sound: false };
      const recipientName = t('cardStudio.sample.recipient');
      const bindings = { recipientName: { value: recipientName },
        senderName: { value: t('cardStudio.sample.sender') }, message: { value: t('cardStudio.sample.message') } };
      const experience = new CardExperience(stage, { signal: AbortSignal.any([signal, playback.signal]), labels: playerLabels(),
        showHint: false, assetUrl: () => '', text: cardText, initials: cardInitials, recipient: () => recipientName });
      experience.render({ cardStudio: design, bindings });
      void experience.open();
    }, { signal });
  } else host.innerHTML = playAudio ? `<span ${attr('aria-label', 'admin.studioResources.previewUnavailable')}>${icon('image', 18)}</span>`
    : `<p>${copy('previewUnavailable')}</p>`;
}

function comparePreviews(list, items, signal, audioError) {
  const contents = new Map(items.map(item => [item.id, item]));
  const samples = list.querySelectorAll('[data-resource-sample]');
  let current;
  function stopAudio() {
    if (!current) return;
    const { player, button } = current;
    current = null;
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = icon('play', 19);
    player.pause();
    player.removeAttribute('src');
    player.load();
  }
  function playAudio(src, button) {
    const same = current?.button === button;
    stopAudio();
    audioError.replaceChildren();
    if (same || signal.aborted) return;
    const player = new Audio(src);
    current = { player, button };
    button.setAttribute('aria-pressed', 'true');
    button.innerHTML = icon('pause', 19);
    player.addEventListener('ended', stopAudio, { signal, once: true });
    void player.play().catch(() => {
      if (current?.player !== player || signal.aborted) return;
      stopAudio();
      audioError.innerHTML = copy('comparison.audioError');
    });
  }
  const render = sample => {
    const item = contents.get(sample.dataset.resourceSample);
    const content = item.draft;
    const hasAudio = Boolean(content.audioSample) && ['music', 'sfx'].includes(content.resourceType);
    const samplePath = '/api' + catalogPath + '/resource/' + encodeURIComponent(item.id);
    if (content.cover) {
      sample.insertAdjacentHTML('beforeend', `<img loading="lazy" decoding="async" alt="" src="${samplePath}/preview?revision=${item.revision}">`);
      const uploadedImage = sample.querySelector('img');
      uploadedImage.addEventListener('error', () => {
        uploadedImage.remove();
        if (!hasAudio) showPreview(sample, content, signal, playAudio);
      }, { signal, once: true });
    }
    if (hasAudio) compactAudio(sample, content, samplePath + '/audio?revision=' + item.revision, signal, playAudio, true);
    else if (!content.cover) showPreview(sample, content, signal, playAudio);
  };
  if (samples.length > 1 && typeof IntersectionObserver === 'function') {
    const observer = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) if (isIntersecting && !signal.aborted) {
        observer.unobserve(target);
        render(target);
      }
    }, { rootMargin: '160px' });
    for (const sample of samples) observer.observe(sample);
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  } else for (const sample of samples) render(sample);
  signal.addEventListener('abort', stopAudio, { once: true });
  return stopAudio;
}

function usageMarkup(data) {
  if (data.capability !== 'studio') return `<p>${copy(data.capability === 'library' ? 'libraryOnly' : 'unsupported')}</p>`;
  const measure = (name, sample) => `<div><dt>${copy(name)}</dt><dd>${copy('matches', sample)}
    ${sample.limited ? `<small>${copy('usageLimit', sample)}</small>` : ''}</dd></div>`;
  const statusCopy = data.status === 'size_limited' ? 'usageSizeLimit' : 'usageStorageUnavailable';
  return `${data.status === 'available' ? `<dl>${measure('drafts', data.drafts)}${measure('publications', data.publications)}</dl>`
    : `<p>${copy(statusCopy)}</p>`}
    <h4>${copy('sets')}</h4>
    ${data.sets.length ? `<ul>${data.sets.map(set => `<li>${local(set.name)}
      ${set.draft ? `<span>${copy('setDraft')}</span>` : ''}${set.published ? `<span>${copy('setPublished')}</span>` : ''}
    </li>`).join('')}</ul>` : `<p>${copy('noSets')}</p>`}
    ${data.setsLimited ? `<p>${copy('setsLimited')}</p>` : ''}`;
}

export function mountAdminStudioResources(main, { api }) {
  const life = new AbortController();
  const { signal } = life;
  let listing, activeDetail, selected, reasons = [], saving = false, uploadTrigger, listPage = 1;
  let view = 'browse', previousView = 'browse', inlineSelection, inlineSaving = false, stopAudio;
  let listed = new Map();
  main.innerHTML = `<section class="admin-studio-resources">
    <header class="admin-resource-toolbar"><h1 tabindex="-1">${copy('title')}</h1>
      ${button(copy('upload.menuEntry'), 'type="button" data-resource-upload aria-controls="admin-resource-upload" disabled', 'dark')}
    </header>
    <div data-resource-upload-panel hidden></div>
    <div data-resource-browse>
      <form class="admin-studio-resources__filters" data-resource-filter>
        ${field(catalogCopy('resourceType'), selectMarkup({ name: 'resourceType' }, `<option value="">${copy('comparison.allTypes')}</option>
          ${selections(resourceTypes, value => catalogCopy('resource.' + value))}`))}
        ${field(text('adminLibrary.filterStatus'), selectMarkup({ name: 'status' }, `<option value="">${text('admin.accounts.all')}</option>
          ${selections(['published', 'draft', 'hidden'], value => catalogCopy('status.' + value))}`))}
        ${pricing ? field(copy('commerce.price'), selectMarkup({ name: 'pricing' }, `<option value="">${text('admin.accounts.all')}</option>
          ${selections(['unset', 'free', 'priced'], value => copy('commerce.pricing.' + value))}`)) : ''}
        ${field(text('adminLibrary.search'), formInput('q', '', { type: 'search', maxlength: 120, placeholder: message('adminLibrary.searchHint') }))}
        <div class="admin-resource-filters__actions">
          ${button(catalogCopy('search'), 'type="submit"', 'dark')}
          ${button(copy('commerce.reset'), 'type="reset"')}
        </div>
      </form>
      <div role="status" data-resource-storage></div>
      <p role="status" data-resource-audio-error></p>
      <p role="status" data-resource-command-status></p>
      <div data-resource-list aria-live="polite"></div>
    </div>
    <div id="admin-resource-detail" data-resource-detail hidden></div>
  </section>`;
  const filters = main.querySelector('[data-resource-filter]');
  const detail = main.querySelector('[data-resource-detail]');
  const list = main.querySelector('[data-resource-list]');
  const storage = main.querySelector('[data-resource-storage]');
  const audioError = main.querySelector('[data-resource-audio-error]');
  const commandStatus = main.querySelector('[data-resource-command-status]');
  const browse = main.querySelector('[data-resource-browse]');
  const uploadHost = main.querySelector('[data-resource-upload-panel]');
  const uploadButton = main.querySelector('.admin-resource-toolbar [data-resource-upload]');
  const path = id => catalogPath + '/resource/' + encodeURIComponent(id);
  const retry = attributes => button(text('common.actions.retry'), 'type="button" ' + attributes);
  const upload = mountAdminResourceUpload(uploadHost, {
    api, signal, getReasons: () => reasons,
    onDismiss() {
      switchView(previousView);
      const focus = uploadTrigger?.isConnected ? uploadTrigger : detail.querySelector('h2') ?? uploadButton;
      focus.focus();
    },
    onSaved(item) {
      if (item.kind !== 'resource') return;
      void load(listPage);
      if (selected?.id === item.id) void show(item.id, false, false);
    },
  });

  function switchView(next) {
    if (next !== 'browse') stopAudio?.();
    if (next !== 'detail') for (const player of detail.querySelectorAll('audio')) player.pause();
    view = next;
    browse.hidden = view !== 'browse';
    detail.hidden = view !== 'detail';
    uploadHost.hidden = view !== 'upload';
    uploadButton.hidden = view !== 'browse';
  }

  function markSelection() {
    for (const button of list.querySelectorAll('[data-resource-id]')) {
      if (button.dataset.resourceId === selected?.id) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
  }

  async function load(page = 1, pendingPrices = new Map()) {
    listing?.abort();
    inlineSelection = null;
    const request = listing = new AbortController();
    audioError.replaceChildren();
    const query = new URLSearchParams(new FormData(filters));
    query.set('kind', 'resource');
    query.set('page', page);
    list.inert = true;
    list.setAttribute('aria-busy', 'true');
    try {
      const result = await api.get(catalogPath + '?' + query, { signal: request.signal });
      if (request.signal.aborted) return;
      listPage = result.pagination.page;
      storage.innerHTML = result.storage.available ? '' : catalogCopy('unavailable');
      upload.setAvailable(result.storage.available);
      uploadButton.disabled = !result.storage.available;
      listed = new Map(result.items.map(item => [item.id, item]));
      list.innerHTML = resourceList(result, selected?.id, result.storage.available, result.storage.available && reasons.length > 0);
      for (const form of list.querySelectorAll('[data-row-price]')) {
        const pending = pendingPrices.get(form.dataset.rowPrice);
        if (pending && pending.revision === form.dataset.revision) {
          form.elements.priceVnd.value = pending.value;
          form.querySelector('button').disabled = false;
        }
      }
      stopAudio = comparePreviews(list, result.items, request.signal, audioError);
    } catch (error) {
      if (!request.signal.aborted) list.innerHTML = requestError(error) + retry(`data-resource-page="${page}"`);
    } finally {
      if (!request.signal.aborted) {
        list.inert = false;
        list.removeAttribute('aria-busy');
      }
    }
  }

  async function show(id, changed = false, focus = true) {
    activeDetail?.abort();
    const request = activeDetail = new AbortController();
    if (focus) {
      selected = null;
      switchView('detail');
      detail.innerHTML = button(copy('commerce.backToList'), 'type="button" data-resource-close') +
        `<p role="status">${copy('commerce.loading')}</p>`;
      detail.querySelector('button').focus();
    }
    detail.setAttribute('aria-busy', 'true');
    try {
      const { item, storage } = await api.get(path(id), { signal: request.signal });
      if (request.signal.aborted) return;
      selected = item;
      markSelection();
      detail.innerHTML = detailMarkup(item, storage.available, reasons);
      showPreview(detail.querySelector('[data-resource-preview]'), item.draft, request.signal);
      detail.querySelector('[data-resource-uploaded-preview]')?.addEventListener('error', () => {
        detail.querySelector('[data-resource-uploaded-state]').innerHTML = copy('previewUnavailable');
      }, { signal: request.signal, once: true });
      const audioSample = detail.querySelector('[data-resource-uploaded-audio]');
      if (audioSample) {
        audioSample.addEventListener('error', () => {
          detail.querySelector('[data-resource-uploaded-audio-state]').innerHTML = copy('comparison.audioError');
        }, { signal: request.signal, once: true });
        request.signal.addEventListener('abort', () => audioSample.pause(), { once: true });
      }
      if (changed) detail.querySelector('[data-resource-notice]').innerHTML = text('adminLibrary.saved');
      if (focus && view === 'detail') detail.querySelector('h2').focus();
      const usage = detail.querySelector('[data-resource-usage]');
      const history = detail.querySelector('[data-resource-history]');
      async function loadUsage() {
        usage.innerHTML = `<p role="status">${copy('usageLoading')}</p>`;
        try {
          const data = await api.get(resourcePath + '/' + encodeURIComponent(id) + '/usage', { signal: request.signal });
          if (!request.signal.aborted) usage.innerHTML = usageMarkup(data);
        } catch {
          if (!request.signal.aborted) usage.innerHTML = `<p role="alert">${copy('usageError')}</p>` + retry('data-resource-usage-retry');
        }
      }
      async function loadHistory(page = 1) {
        history.setAttribute('aria-busy', 'true');
        try {
          const { items, pagination } = await api.get(path(id) + '/history?page=' + page, { signal: request.signal });
          if (!request.signal.aborted) history.innerHTML = `<ol>${items.map(version => `<li>
            ${catalogCopy('revision')} ${version.revision} · ${catalogCopy('event.' + version.action)}
            · ${version.action === 'seed' ? catalogCopy('builtIn') : date(version.at)}
            ${pricing && version.content ? ` · ${copy('commerce.price')} · ${price(version.content.priceVnd)}` : ''}
          </li>`).join('')}</ol>${paged(pagination, 'data-resource-history-page')}`;
        } catch (error) {
          if (!request.signal.aborted) history.innerHTML = requestError(error) + retry(`data-resource-history-page="${page}"`);
        } finally {
          if (!request.signal.aborted) history.removeAttribute('aria-busy');
        }
      }
      usage.addEventListener('click', event => {
        if (event.target.closest('[data-resource-usage-retry]')) void loadUsage();
      }, { signal: request.signal });
      history.addEventListener('click', event => {
        const control = event.target.closest('[data-resource-history-page]');
        if (control) void loadHistory(Number(control.dataset.resourceHistoryPage));
      }, { signal: request.signal });
      await Promise.all([loadUsage(), loadHistory()]);
    } catch (error) {
      if (!request.signal.aborted) detail.innerHTML = requestError(error) + retry(`data-resource-id="${e(id)}"`) +
        button(copy('commerce.backToList'), 'type="button" data-resource-close');
    } finally {
      if (!request.signal.aborted) detail.removeAttribute('aria-busy');
    }
  }

  function closeInline(restoreFocus = false) {
    if (!inlineSelection) return;
    const { row, trigger } = inlineSelection;
    inlineSelection = null;
    row.hidden = true;
    row.cells[0].replaceChildren();
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus();
  }

  function openInline(trigger) {
    if (inlineSaving) return;
    const id = trigger.dataset.resourceInline || trigger.dataset.resourcePublish;
    const action = trigger.dataset.resourcePublish ? 'publish' : trigger.dataset.choice;
    const alreadyOpen = inlineSelection?.trigger === trigger;
    closeInline(alreadyOpen);
    if (alreadyOpen) return;
    const item = listed.get(id);
    const row = trigger.ownerDocument.getElementById(trigger.getAttribute('aria-controls'));
    if (!item || !row || !reasons.length || !catalogActions(item).includes(action)) return;
    inlineSelection = { item, row, trigger };
    row.hidden = false;
    row.cells[0].innerHTML = commandForm([action], reasons, true) + '<div data-inline-error></div>';
    trigger.setAttribute('aria-expanded', 'true');
    row.querySelector('select').focus();
  }

  function postCommand(item, action, reason, options) {
    return api.post(path(item.id) + '/' + action, { expectedRevision: item.revision, reason }, options);
  }

  async function inlineSubmit(event) {
    const form = event.target;
    if (!form.matches('[data-resource-action="inline"]')) return;
    event.preventDefault();
    if (!inlineSelection || inlineSaving) return;
    const { item, row } = inlineSelection;
    const action = event.submitter?.value;
    const reason = form.elements.reason.value;
    if (!catalogActions(item).includes(action) || !reasons.includes(reason)) return;
    const feedback = row.querySelector('[data-inline-error]');
    inlineSaving = true;
    event.submitter.disabled = true;
    feedback.replaceChildren();
    commandStatus.replaceChildren();
    try {
      await postCommand(item, action, reason, { signal });
      if (signal.aborted) return;
      commandStatus.innerHTML = text('adminLibrary.saved');
      await load(listPage);
      if (view === 'browse' && !signal.aborted) {
        const opener = [...list.querySelectorAll('[data-resource-inline]')].find(control => control.dataset.resourceInline === item.id);
        (opener ?? filters.elements.q).focus();
      }
    } catch (error) {
      if (!signal.aborted && feedback.isConnected) {
        feedback.innerHTML = requestError(error) + (error?.status === 409
          ? button(copy('commerce.reload'), `type="button" data-resource-page="${listPage}"`) : '');
      }
    } finally {
      inlineSaving = false;
      event.submitter.disabled = false;
    }
  }

  function click(event) {
    const control = event.target.closest('button');
    if (control?.dataset.resourcePage) return load(Number(control.dataset.resourcePage));
    if (control?.dataset.resourceId) return show(control.dataset.resourceId);
    if (control?.dataset.resourceInline || control?.dataset.resourcePublish) return openInline(control);
    if (control?.hasAttribute('data-resource-inline-close') && !inlineSaving) return closeInline(true);
    if (control?.hasAttribute('data-resource-close')) {
      const opener = [...list.querySelectorAll('[data-resource-id]')].find(button => button.dataset.resourceId === selected?.id);
      closeDetail();
      switchView('browse');
      (opener ?? filters.elements.q).focus();
    }
    if (control?.hasAttribute('data-resource-upload')) {
      uploadTrigger = control;
      previousView = view;
      switchView('upload');
      upload.open(control === uploadButton ? null : selected, control.dataset.resourceUpload);
    }
  }
  function closeDetail() {
    activeDetail?.abort();
    selected = null;
    detail.replaceChildren();
    detail.removeAttribute('aria-busy');
    markSelection();
  }
  uploadButton.addEventListener('click', click, { signal });
  list.addEventListener('click', click, { signal });
  list.addEventListener('submit', inlineSubmit, { signal });
  list.addEventListener('input', event => {
    const form = event.target.closest('[data-row-price]');
    if (form) form.querySelector('button').disabled = form.elements.priceVnd.value === form.elements.priceVnd.defaultValue
      && !form.elements.priceVnd.validity.badInput;
  }, { signal });
  list.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('[data-row-price]')) return;
    event.preventDefault();
    const item = listed.get(form.dataset.rowPrice);
    if (!item || list.inert || !form.reportValidity()) return;
    const value = form.elements.priceVnd.value;
    const priceVnd = value === '' ? null : Number(value);
    if (priceVnd === (item.draft.priceVnd ?? null)) return;
    const pending = new Map();
    for (const other of list.querySelectorAll('[data-row-price]')) {
      if (other !== form && other.elements.priceVnd.value !== other.elements.priceVnd.defaultValue)
        pending.set(other.dataset.rowPrice, { revision: other.dataset.revision, value: other.elements.priceVnd.value });
    }
    const feedback = form.querySelector('[data-price-error]');
    const active = listing;
    feedback.replaceChildren();
    list.inert = true;
    try {
      await api.post(path(item.id), { expectedRevision: Number(form.dataset.revision), priceVnd }, { signal });
      if (signal.aborted || active.signal.aborted) return;
      commandStatus.innerHTML = copy('priceSaved', { name: item.draft.name[currentLocale()] });
      await load(listPage, pending);
      if (view === 'browse' && !signal.aborted) {
        const updated = list.querySelector('[data-row-price="' + CSS.escape(item.id) + '"] input');
        (updated ?? filters.elements.q).focus({ preventScroll: true });
      }
    } catch (error) {
      if (!signal.aborted && !active.signal.aborted) {
        feedback.innerHTML = requestError(error) + (error.status === 409
          ? button(copy('commerce.reload'), `type="button" data-resource-page="${listPage}"`) : '');
        list.inert = false;
        form.elements.priceVnd.focus();
      }
    } finally { if (!active.signal.aborted) list.inert = false; }
  }, { signal });
  detail.addEventListener('click', click, { signal });
  function applyFilters() {
    closeDetail();
    commandStatus.replaceChildren();
    void load();
  }
  filters.addEventListener('submit', event => {
    event.preventDefault();
    applyFilters();
  }, { signal });
  filters.addEventListener('reset', () => {
    queueMicrotask(() => { if (!signal.aborted) applyFilters(); });
  }, { signal });
  detail.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('[data-resource-edit], [data-resource-action]')) return;
    event.preventDefault();
    if (!selected || saving) return;
    const command = form.matches('[data-resource-action]');
    const action = command ? event.submitter?.value : '';
    const item = selected;
    const { id, revision } = item;
    const values = Object.fromEntries(new FormData(form));
    if (command && (!catalogActions(item).includes(action) || !reasons.includes(values.reason))) return;
    const priceVnd = command || !pricing || values.priceVnd === '' ? null : Number(values.priceVnd);
    if (priceVnd !== null && (!Number.isInteger(priceVnd) || priceVnd < 0 || priceVnd > maxPrice)) {
      detail.querySelector('[data-resource-notice]').innerHTML = `<p role="alert">${copy('commerce.invalidPrice')}</p>`;
      return;
    }
    const rights = { author: values.author, license: values.license, sourceUrl: values.sourceUrl };
    const input = {
      expectedRevision: revision, name: { vi: values.nameVi, en: values.nameEn },
      description: { vi: values.descriptionVi, en: values.descriptionEn }, order: Number(values.order),
      // Ô Giá đang ẩn: không gửi trường giá để máy chủ giữ nguyên giá đã lưu.
      ...(pricing ? { priceVnd } : {}),
      rights: Object.values(rights).some(Boolean) ? rights : null,
    };
    const request = activeDetail;
    saving = true;
    if (event.submitter) event.submitter.disabled = true;
    try {
      if (command) await postCommand(item, action, values.reason, { signal: request.signal });
      else await api.post(path(id), input, { signal: request.signal });
      if (!request.signal.aborted) await Promise.all([show(id, true), load(listPage)]);
    } catch (error) {
      if (!request.signal.aborted) detail.querySelector('[data-resource-notice]').innerHTML = requestError(error);
    } finally {
      saving = false;
      if (event.submitter) event.submitter.disabled = false;
    }
  }, { signal });

  const ready = api.get('/auth/admin/capabilities', { signal }).then(response => {
    reasons = Array.isArray(response.auditReasonCodes) ? response.auditReasonCodes : [];
  })
    .catch(error => { if (!signal.aborted) storage.innerHTML = requestError(error); })
    .then(() => { if (!signal.aborted) return load(); });
  return { ready, dispose() { life.abort(); listing?.abort(); activeDetail?.abort(); } };
}
