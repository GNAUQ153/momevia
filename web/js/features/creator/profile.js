import { onLocaleChange } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { creatorCopy as c } from './copy.js';
import { openMembership } from './membership.js';

import { avatarImages, avatarKey, image, previewAvatar } from './avatar.js';

const statusSymbols = { pending: 'clock', changes: 'edit', active: 'check-circle', suspended: 'ban' };
const statusDescriptions = { pending: 'statusPending', changes: 'statusChanges', active: 'statusActive', suspended: 'statusSuspended' };
const reviewLabels = { approve: 'approve', changes: 'requestChanges', suspend: 'suspend', restore: 'restore' };
const reviewChoices = { pending: ['approve', 'changes', 'suspend'], active: ['suspend'], changes: ['suspend'], suspended: ['restore'] };
const profileErrors = {
  CREATOR_AVATAR_INVALID: 'avatarInvalid',
  CREATOR_AVATAR_TOO_LARGE: 'avatarTooLarge',
  CREATOR_AVATAR_BUSY: 'avatarBusy',
  CREATOR_VERIFY_EMAIL: 'verifyError',
  CREATOR_HANDLE_TAKEN: 'handleTaken',
  CREATOR_INVALID_PROFILE: 'invalidProfile',
  CREATOR_SUSPENDED: 'suspendedError',
};
const handlePattern = /^[a-z0-9][a-z0-9-]*[a-z0-9]$/;

function profileStatus(profile) {
  const { status } = profile;
  if (!Object.hasOwn(statusSymbols, status)) return '';
  return `<span class="creator-status" data-status="${status}">${icon(statusSymbols[status], 17)} ${c(status)}</span>`;
}

function profileValues(profile) {
  return { name: profile?.name ?? '', handle: profile?.handle ?? '', bio: profile?.bio ?? '', avatar: profile?.avatar ?? 'cat', accepted: Boolean(profile) };
}

function profilePreview(values, { editable = false } = {}) {
  const avatar = avatarKey(values.avatar);
  return `<div class="creator-preview-card">
    <div class="creator-cover" aria-hidden="true">${icon('sparkles', 48)}${icon('sparkles', 27)}</div>
    <div class="creator-preview-card__body">
      <div class="creator-avatar" data-avatar="${avatar}"${editable ? ' data-preview="avatar"' : ''} role="img" aria-label="${c(avatar)}">${image(values.avatar)}</div>
      <h3${editable ? ' data-preview="name"' : ''}>${e(values.name || c('previewName'))}</h3>
      <p class="creator-handle"${editable ? ' data-preview="handle"' : ''}>@${e(values.handle || c('previewHandle'))}</p>
      <p class="creator-bio"${editable ? ' data-preview="bio"' : ''}${!editable && !values.bio ? ' hidden' : ''}>${e(values.bio || c('previewBio'))}</p>
    </div>
  </div>`;
}

function artwork() {
  return `<div class="creator-hero-art" aria-hidden="true">
    <div class="creator-art-card creator-art-card--letter"><img src="/assets/stationery-kit/stickers/love-letter.webp" alt=""></div>
    <div class="creator-art-card creator-art-card--flower">${image('bloom')}</div>
    <div class="creator-art-heart">${image('heart')}</div>
    ${icon('sparkles', 46, 'creator-art-glint')}
  </div>`;
}

function profileHero(record, returnOrderId) {
  const launch = record?.flags?.accepting === false || record?.flags?.profileIntake === false ? '' : record?.canCreate
    ? `<a class="btn btn--dark" href="/design/new" data-link>${icon('pencil', 18)} ${c('create')} ${icon('arrow-up-right', 16)}</a>`
    : record?.flags?.profiles && !record.profile
      ? `<button class="btn btn--dark" type="button" data-creator="start">${icon('pencil', 18)} ${c('start')} ${icon('arrow', 16)}</button>` : '';
  return `<a class="creator-back" href="/studio" data-link>${icon('arrow-left', 17)} ${c('back')}</a>
    <header class="creator-hero">
      <div class="creator-hero__copy">
        <h1>${c('title')}</h1>
        <p>${c(record?.canCreate ? 'activeLead' : 'lead')}</p>
        <div class="creator-actions">${launch}
          ${record?.canCreate && record.flags?.assets ? `<a class="btn btn--outline" href="/studio/creator/works" data-link>${icon('layers', 18)} ${c('worksTitle')}</a>` : ''}
          ${returnOrderId || record?.profile?.status === 'active' || record?.order
            ? `<button class="btn btn--outline" type="button" data-creator="membership">${icon('receipt', 18)} ${c('membership')}</button>` : ''}
        </div>
      </div>
      ${artwork()}
    </header>`;
}

function button(copy, action, disabled = false) {
  return `<button class="btn btn--outline" type="button" data-creator="${action}"${disabled ? ' disabled' : ''}>${c(copy)}</button>`;
}

function avatarOptions(selected, custom) {
  const options = [...Object.keys(avatarImages), ...(custom ? ['photo'] : [])];
  const radios = options.map(key => `<label class="creator-avatar-option">
    <input type="radio" name="avatar" value="${key}"${avatarKey(selected) === key ? ' checked' : ''}>
    <span class="creator-avatar" data-avatar="${key}">${image(key === 'photo' ? custom : key)}</span><span>${c(key)}</span>
  </label>`).join('');
  return `${radios}<button type="button" class="creator-avatar-upload" data-creator="upload" aria-describedby="creator-photo-help">
    ${icon('upload-cloud', 24)}<span>${c(custom ? 'changeAvatar' : 'addAvatar')}</span>
  </button>`;
}

function profileForm(profile, draft, { locked, saving, conflict, custom, reading, photoError }) {
  const submit = saving ? 'saving' : !profile ? 'submit' : profile.status === 'changes' ? 'resubmit' : 'save';
  return `<section class="creator-panel" aria-labelledby="creator-form-title">
    <h2 id="creator-form-title">${c(profile ? 'edit' : 'setup')}</h2>
    <form data-creator-form>
      <fieldset class="creator-fields"${locked || saving ? ' disabled' : ''}>
        <div class="creator-field">
          <label for="creator-name">${c('name')}</label>
          <input id="creator-name" name="name" type="text" required minlength="2" maxlength="60" value="${e(draft.name)}">
        </div>
        <div class="creator-field">
          <label for="creator-handle">${c('handle')}</label>
          <div class="creator-handle-input"><span aria-hidden="true">@</span>
            <input id="creator-handle" name="handle" type="text" required minlength="3" maxlength="30" autocapitalize="none" spellcheck="false" aria-describedby="creator-handle-help" value="${e(draft.handle)}">
          </div>
          <span class="creator-help" id="creator-handle-help">${c('handleHelp')}</span>
        </div>
        <div class="creator-field">
          <label for="creator-bio">${c('bio')}</label>
          <textarea id="creator-bio" name="bio" rows="3" maxlength="300" aria-describedby="creator-bio-help">
${e(draft.bio)}</textarea>
          <span class="creator-help" id="creator-bio-help">${c('bioHelp')}</span>
        </div>
        <fieldset class="creator-avatar-field">
          <legend>${c('avatar')}</legend>
          <div class="creator-avatar-choices">${avatarOptions(draft.avatar, custom)}</div>
          <input hidden type="file" id="creator-photo" accept="image/png,image/jpeg,image/webp">
          <p id="creator-photo-help" class="creator-help">${c(reading ? 'avatarReading' : 'avatarHelp')}</p>
          ${photoError ? `<p class="creator-photo-error" role="alert">${e(photoError)}</p>` : ''}
        </fieldset>
        ${locked ? '' : `<div class="creator-consent">
          <input id="creator-accepted" name="accepted" type="checkbox" required${draft.accepted ? ' checked' : ''}>
          <label for="creator-accepted">${c('accept')} <a href="/policies/general" target="_blank" rel="noopener noreferrer">${c('terms')}</a> ${c('acceptEnd')}</label>
        </div>
        <div class="creator-actions"><button class="btn btn--dark" type="submit"${conflict || reading ? ' disabled' : ''}>${icon('check', 18)} <span data-submit-label>${c(submit)}</span></button></div>`}
      </fieldset>
    </form>
  </section>`;
}

function profileNotice(profile) {
  return `${profileStatus(profile)}
    <p>${c(statusDescriptions[profile.status])}</p>
    ${profile.reason ? `<p class="creator-reason"><strong>${c('reasonLabel')}</strong><br>${e(profile.reason)}</p>` : ''}`;
}

function localized(root, signal, render) {
  const remove = onLocaleChange(() => {
    if (root.isConnected && !signal?.aborted) render();
    else remove();
  });
  signal?.addEventListener('abort', remove, { once: true });
}

function createRoot(host, className) {
  const root = document.createElement('div');
  root.className = className;
  host.replaceChildren(root);
  return root;
}

function restoreFocus(root, selector, value) {
  if (!selector) return;
  const controls = root.querySelectorAll(selector);
  const target = value === undefined ? controls[0] : Array.from(controls).find(control => control.value === value);
  target?.focus({ preventScroll: true });
}

export async function mountCreator(host, { api, signal, returnOrderId }) {
  if (signal?.aborted) return;
  const root = createRoot(host, 'creator-page');
  const current = () => host.contains(root) && !signal?.aborted;
  let record;
  let draft;
  let custom;
  let reading = false;
  let photoError = '';
  let selection = 0;
  let latest;
  let loading = false;
  let saving = false;
  let conflict = false;
  let feedback = '';
  let loadFailed = false;
  let success = false;
  let checking = false;
  let reviewTimer;

  function canCheck() {
    return current() && record?.profile && !document.hidden && !loading && !saving && !reading && !conflict;
  }

  function scheduleReview() {
    clearTimeout(reviewTimer);
    if (!checking && canCheck()) reviewTimer = setTimeout(refreshReview, record.profile.status === 'pending' ? 4000 : 30000);
  }

  async function refreshReview() {
    if (checking || !canCheck()) return;
    const previous = record;
    const before = previous.profile;
    checking = true;
    clearTimeout(reviewTimer);
    try {
      const timeout = AbortSignal.timeout(8000);
      const data = await api.get('/designs/creator/me', { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, cache: 'no-store' });
      const next = data.profile;
      if (!canCheck() || record !== previous) return;
      if (previous.flags?.accepting !== data.flags?.accepting || previous.flags?.profileIntake !== data.flags?.profileIntake) {
        record = { ...previous, flags: data.flags };
        render();
      }
      if (!next || next.revision <= before.revision) return;
      // Only absorb moderation changes. Another device's edits still need the existing revision comparison.
      if (['userId', 'name', 'handle', 'bio', 'avatar', 'acceptedAt'].some(key => before[key] !== next[key])) return;
      record = data;
      if (success && ['submitted', 'saved'].includes(feedback)) {
        feedback = '';
        root.querySelector('[data-feedback]')?.remove();
      }
      if (previous.canCreate !== data.canCreate) return render();
      // Keep the form nodes, selection, pending upload and native validity messages intact.
      root.querySelector('.creator-notice').innerHTML = profileNotice(next);
      root.querySelector('[data-submit-label]').textContent = c(next.status === 'changes' ? 'resubmit' : 'save');
    } catch {
      // A transient read failure must not interrupt typing. Retry on the next visible check.
    } finally {
      checking = false;
      scheduleReview();
    }
  }

  function render({ focusFeedback = false } = {}) {
    if (!current()) return;
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const selector = focused?.id ? `#${focused.id}` : focused?.name === 'avatar' ? '[name="avatar"]' : focused?.dataset.creator ? `[data-creator="${focused.dataset.creator}"]` : null;
    const profile = record?.profile;
    const body = record?.flags?.accepting === false || record?.flags?.profileIntake === false ? `<p class="creator-panel" role="status">${c('intakePaused')}</p>`
      : record?.flags?.profiles === false ? `<p class="creator-panel" role="status">${c('unavailable')}</p>`
      : !record ? `<div class="creator-panel"><p role="status">${c(loadFailed ? feedback : 'loading')}</p>${loadFailed ? button('retry', 'load') : ''}</div>`
      : `<div class="creator-grid">
          ${profileForm(profile, draft, { locked: profile?.status === 'suspended', saving, conflict, custom, reading, photoError })}
          <section class="creator-preview" aria-labelledby="creator-preview-title">
            <h2 id="creator-preview-title">${icon('eye', 19)} ${c('preview')}</h2>
            ${profilePreview(draft, { editable: true })}
          </section>
        </div>`;
    root.innerHTML = `<div class="creator-wrap">
      ${profileHero(record, returnOrderId)}
      ${profile ? `<div class="creator-notice" role="status">${profileNotice(profile)}</div>` : ''}
      ${record && feedback ? `<div class="creator-feedback" data-feedback tabindex="-1" role="${success ? 'status' : 'alert'}" data-tone="${success ? 'success' : 'error'}">
        <p>${c(feedback)}</p>
        ${feedback === 'verifyError' ? `<a class="creator-back" href="/verify-email" data-link>${c('verify')} ${icon('arrow-up-right', 16)}</a>` : ''}
        ${conflict && !latest ? button(loading ? 'loading' : 'latest', 'latest', loading) : ''}
      </div>` : ''}
      ${latest ? `<section class="creator-conflict creator-panel" aria-labelledby="creator-compare-title">
        <h2 id="creator-compare-title">${c('latestTitle')}</h2>
        ${latest.profile ? `${profileStatus(latest.profile)}${profilePreview(latest.profile)}` : `<p>${c('latestMissing')}</p>`}
        <p>${c('compare')}</p>
        <div class="creator-actions">${button('keepDraft', 'keep')}${button('useLatest', 'use')}</div>
      </section>` : ''}
      ${body}
    </div>`;
    if (focusFeedback) (root.querySelector('[data-feedback]') || root.querySelector('[data-creator="load"]'))?.focus();
    else restoreFocus(root, selector, focused?.name === 'avatar' ? focused.value : undefined);
    scheduleReview();
  }

  async function load({ compare = false, retry = false } = {}) {
    if (loading || !current()) return;
    loading = true;
    loadFailed = false;
    render();
    try {
      const data = await api.get('/designs/creator/me', { signal });
      if (!current()) return;
      if (compare) {
        latest = data;
        feedback = 'conflict';
      } else {
        record = data;
        draft = profileValues(data.profile);
        custom = avatarKey(draft.avatar) === 'photo' ? draft.avatar : null;
      }
    } catch (error) {
      if (!current()) return;
      loadFailed = !compare;
      feedback = error.status === 401 ? 'signIn' : 'loadError';
    } finally {
      loading = false;
      render({ focusFeedback: compare || (retry && loadFailed) });
    }
  }

  function resolve(keepEdits) {
    if (!latest) return;
    const next = profileValues(latest.profile);
    if (keepEdits) {
      const original = profileValues(record.profile);
      // Carry forward only the fields edited here. The user explicitly picks the local value for any overlap.
      for (const key of Object.keys(draft)) if (draft[key] !== original[key]) next[key] = draft[key];
    }
    draft = next;
    custom = avatarKey(next.avatar) === 'photo' ? next.avatar : null;
    record = latest;
    latest = undefined;
    conflict = false;
    success = true;
    feedback = keepEdits ? 'keptDraft' : 'loadedLatest';
    render({ focusFeedback: true });
  }

  async function submit(event) {
    event.preventDefault();
    if (saving || reading || conflict || !record?.flags?.profiles || record.profile?.status === 'suspended') return;
    const values = { ...draft, name: draft.name.trim(), handle: draft.handle.trim().toLowerCase(), bio: draft.bio.trim() };
    const invalid = values.name.length < 2 || values.name.length > 60 ? ['name', 'invalidName']
      : values.handle.length < 3 || values.handle.length > 30 || !handlePattern.test(values.handle) ? ['handle', 'invalidHandle']
      : values.bio.length > 300 ? ['bio', 'invalidBio'] : null;
    if (invalid) {
      const input = event.target.elements[invalid[0]];
      input.setCustomValidity(c(invalid[1]));
      input.reportValidity();
      return;
    }
    if (!values.accepted) return;
    if (values.avatar.startsWith('data:')) {
      values.avatarImage = values.avatar;
      values.avatar = 'upload';
    }
    saving = true;
    success = false;
    feedback = '';
    render();
    try {
      const result = await api.post('/designs/creator/profile', { ...values, expectedRevision: record.profile?.revision ?? 0 }, { signal });
      if (!current()) return;
      feedback = !record.profile || record.profile.status === 'changes' ? 'submitted' : 'saved';
      record = result;
      draft = profileValues(result.profile);
      custom = avatarKey(draft.avatar) === 'photo' ? draft.avatar : null;
      photoError = '';
      success = true;
    } catch (error) {
      if (!current()) return;
      conflict = ['CREATOR_REVISION_CONFLICT', 'CREATOR_INVALID_TRANSITION', 'CREATOR_SUSPENDED'].includes(error.code);
      feedback = Object.hasOwn(profileErrors, error.code) ? profileErrors[error.code]
        : error.status === 413 ? 'avatarTooLarge' : conflict ? 'conflict' : error.status === 401 ? 'signIn' : 'saveError';
    } finally {
      saving = false;
      render({ focusFeedback: true });
    }
  }

  root.addEventListener('input', event => {
    const input = event.target;
    if (!input.form?.matches('[data-creator-form]') || !Object.hasOwn(draft, input.name)) return;
    input.setCustomValidity('');
    draft[input.name] = input.type === 'checkbox' ? input.checked : input.value;
    const sample = root.querySelector(`[data-preview="${input.name}"]`);
    if (!sample) return;
    if (input.name === 'avatar') {
      selection++;
      reading = false;
      photoError = '';
      draft.avatar = input.value === 'photo' ? custom : input.value;
      const key = avatarKey(draft.avatar);
      sample.dataset.avatar = key;
      sample.setAttribute('aria-label', c(key));
      sample.innerHTML = image(draft.avatar);
      root.querySelector('.creator-photo-error')?.remove();
      root.querySelector('#creator-photo-help').textContent = c('avatarHelp');
      root.querySelector('[data-creator-form] button[type=submit]').disabled = conflict;
    } else {
      const value = input.value.trim();
      if (input.name === 'name') sample.textContent = value || c('previewName');
      if (input.name === 'handle') sample.textContent = `@${value.toLowerCase() || c('previewHandle')}`;
      if (input.name === 'bio') sample.textContent = value || c('previewBio');
    }
  }, { signal });
  root.addEventListener('change', async event => {
    if (event.target.id !== 'creator-photo' || !event.target.files?.length || saving) return;
    const file = event.target.files[0];
    const token = ++selection;
    reading = true;
    photoError = '';
    render();
    try {
      const value = await previewAvatar(file);
      if (!current() || selection !== token) return;
      custom = draft.avatar = value;
    } catch (error) {
      if (current() && selection === token) photoError = error.message;
    } finally {
      if (current() && selection === token) {
        reading = false;
        render();
        root.querySelector('[data-creator="upload"]')?.focus({ preventScroll: true });
      }
    }
  }, { signal });
  root.addEventListener('submit', submit, { signal });
  root.addEventListener('click', event => {
    const trigger = event.target.closest('[data-creator]');
    const action = trigger?.dataset.creator;
    if (action === 'upload') root.querySelector('#creator-photo')?.click();
    if (action === 'start') root.querySelector('#creator-name')?.focus();
    if (action === 'load') void load({ retry: true });
    if (action === 'membership') openMembership(trigger, { api, signal });
    if (action === 'latest') void load({ compare: true });
    if (action === 'keep' || action === 'use') resolve(action === 'keep');
  }, { signal });
  localized(root, signal, render);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(reviewTimer);
    else void refreshReview();
  }, { signal });
  window.addEventListener('focus', refreshReview, { signal });
  window.addEventListener('pageshow', refreshReview, { signal });
  signal?.addEventListener('abort', () => clearTimeout(reviewTimer), { once: true });
  await load();
  const membership = root.querySelector('[data-creator="membership"]');
  if (current() && returnOrderId && membership) openMembership(membership, { api, signal, returnOrderId });
}

function reviewCard(profile, index, data, { busy, blocked, own }) {
  const avatar = avatarKey(profile.avatar);
  const decisions = Object.hasOwn(reviewChoices, profile.status) ? reviewChoices[profile.status] : [];
  const disabled = busy || blocked;
  return `<article class="creator-panel creator-review-card creator-review-profile">
    <div class="creator-review-card__header">
      <div class="creator-avatar" data-avatar="${avatar}" role="img" aria-label="${c(avatar)}">${image(profile.avatar)}</div>
      <div><strong>${e(profile.name)}</strong><p class="creator-handle">@${e(profile.handle)} · ${c('revision')} ${e(profile.revision)}</p></div>
      ${profileStatus(profile)}
    </div>
    ${profile.bio ? `<p class="creator-bio">${e(profile.bio)}</p>` : ''}
    ${profile.reason ? `<p class="creator-reason"><strong>${c('reasonLabel')}</strong> ${e(profile.reason)}</p>` : ''}
    ${own ? `<p>${c('selfReview')}</p>` : decisions.length ? `<form class="creator-review-form" data-review="${index}">
      <fieldset class="creator-fields"${disabled ? ' disabled' : ''}>
        <label class="creator-field"><span class="visually-hidden">${c('reason')}</span>
          <textarea id="creator-reason-${index}" name="reason" maxlength="300" rows="1" placeholder="${c('reason')}" title="${c('requireReason')}">
${e(data.reason)}</textarea>
        </label>
        <div class="creator-actions">${decisions.map(decision => `<button class="btn ${decision === 'approve' ? 'btn--dark' : 'btn--outline'}" type="submit" value="${decision}"${['approve', 'restore'].includes(decision) ? ' formnovalidate' : ''}>${c(reviewLabels[decision])}</button>`).join('')}</div>
      </fieldset>
    </form>` : ''}
  </article>`;
}

export async function mountReviews(host, { api, signal, user, counts }) {
  if (signal?.aborted) return;
  const root = createRoot(host, 'creator-page creator-reviews');
  const current = () => host.contains(root) && !signal?.aborted;
  const drafts = new Map();
  let profiles;
  let loading = false;
  let saving = false;
  let stale = false;
  let feedback = '';
  let success = false;

  function render({ focusFeedback = false } = {}) {
    if (!current()) return;
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    root.innerHTML = `<header class="creator-review-heading"><h2>${c('reviewTitle')}</h2></header>
    ${feedback ? `<p class="creator-feedback" data-tone="${success ? 'success' : 'error'}" role="${success ? 'status' : 'alert'}" tabindex="-1">${c(feedback)}</p>` : ''}
    ${loading ? `<p role="status">${c('reviewsLoading')}</p>` : ''}
    ${profiles ? profiles.length ? `<div class="creator-review-list">${profiles.map((profile, index) => reviewCard(profile, index,
      drafts.get(profile.userId) || { reason: '' }, { busy: saving, blocked: stale || loading, own: profile.userId === user?.id })).join('')}</div>`
      : `<p class="creator-panel">${c('reviewsEmpty')}</p>` : ''}`;
    if (focusFeedback) root.querySelector('.creator-feedback')?.focus();
    else if (focused?.id) restoreFocus(root, `#${focused.id}`);
  }

  async function load({ refresh = false } = {}) {
    if (loading || saving || !current()) return;
    loading = true;
    feedback = '';
    render();
    try {
      const data = await api.get('/designs/admin/community/reviews', { signal });
      if (!current()) return;
      for (const profile of data.profiles) {
        if (drafts.get(profile.userId)?.revision !== profile.revision) drafts.delete(profile.userId);
      }
      profiles = data.profiles.sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));
      counts({ profiles: profiles.filter(p => p.status === 'pending').length,
        works: data.versions.length + data.reports.length + data.stickers.filter(s => s.status === 'pending').length
          + (data.artwork ?? []).filter(image => image.status === 'pending').length });
      stale = false;
    } catch (error) {
      if (!current()) return;
      success = false;
      stale = true;
      feedback = error.status === 401 ? 'signIn' : 'reviewsError';
    } finally {
      loading = false;
      render({ focusFeedback: refresh });
    }
  }

  root.addEventListener('input', event => {
    const input = event.target;
    const form = input.form;
    if (!form?.matches('[data-review]')) return;
    const profile = profiles?.[Number(form.dataset.review)];
    if (!profile) return;
    form.elements.reason.setCustomValidity('');
    drafts.set(profile.userId, { revision: profile.revision, reason: form.elements.reason.value });
  }, { signal });
  root.addEventListener('submit', async event => {
    event.preventDefault();
    if (loading || saving || stale) return;
    const form = event.target;
    const index = Number(form.dataset.review);
    const profile = profiles?.[index];
    if (!profile || profile.userId === user?.id) return;
    const decision = event.submitter?.value;
    const reason = form.elements.reason.value.trim();
    if (!reviewChoices[profile.status]?.includes(decision)) return;
    if (['changes', 'suspend'].includes(decision) && !reason) {
      form.elements.reason.setCustomValidity(c('requireReason'));
      form.elements.reason.reportValidity();
      return;
    }
    saving = true;
    success = false;
    feedback = '';
    render();
    try {
      const result = await api.post('/designs/admin/community/profile', { userId: profile.userId, expectedRevision: profile.revision, decision, reason }, { signal });
      if (!current()) return;
      profiles[index] = result.profile ?? result;
      counts({ profiles: profiles.filter(p => p.status === 'pending').length });
      drafts.delete(profile.userId);
      success = true;
      feedback = 'reviewSaved';
    } catch (error) {
      if (!current()) return;
      stale = error.status === 409 || error.status === 404;
      feedback = stale ? 'reviewConflict' : error.status === 401 ? 'signIn'
        : error.code === 'CREATOR_SELF_REVIEW' ? 'selfReview' : 'reviewError';
    } finally {
      saving = false;
      render({ focusFeedback: true });
    }
  }, { signal });
  localized(root, signal, render);
  await load();
  return load;
}
