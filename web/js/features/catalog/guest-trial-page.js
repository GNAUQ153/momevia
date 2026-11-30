import { message, t } from '../../core/i18n.js';
import { rememberAuthReturn } from '../../core/auth-return.js';
import { guestTrialLimits, guestTrialTemplates } from '../../shared/guest-trial.js';
import { eventMediaUrl } from '../../shared/canvas/event-media.js';
import { field, node } from '../canvas-editor/dom.js';
import { mountPlayer } from '../gift-runtime/index.js';
import { trackTrialEdit, trialHeaders } from '../analytics/journey.js';
import { newGuestTrial, readGuestTrial, writeGuestTrial, clearGuestTrial, beginGuestClaim, claimPayload, trialPath } from './guest-trial-store.js';

export function mountGuestTrialPage(host, { templateId, user, api, navigate }) {
  const lifetime = new AbortController(), { signal } = lifetime;
  const ownerId = user?.id || user?.sub || null;
  const title = node('h1', {}, message('trial.edit'));
  const body = node('div'), status = node('p', { role: 'status', 'aria-live': 'polite' });
  const preview = node('div', { class: 'template-preview-player' });
  const section = node('section', { class: 'section guest-trial' }, node('div', { class: 'container guest-trial-layout' },
    node('div', { class: 'guest-trial-content' }, title, body, status), preview));
  host.replaceChildren(section);
  let trial, player, timer, busy = false, storage, storageReady = true;
  try { storage = window.sessionStorage; trial = readGuestTrial(storage); }
  catch { storageReady = false; }

  function button(key, callback) {
    const item = node('button', { type: 'button', class: 'btn btn--outline' }, message(key));
    item.addEventListener('click', callback, { signal });
    return item;
  }
  function persist() {
    try {
      if (!storageReady) return false;
      writeGuestTrial(storage, trial);
      return true;
    } catch {
      status.textContent = t('trial.storage');
      return false;
    }
  }
  function login(reloadIdentity = false) {
    if (!persist()) { status.textContent = t('trial.storage'); return; }
    rememberAuthReturn(trialPath(trial.source.templateId));
    if (reloadIdentity === true) location.assign('/login');
    else navigate('/login');
  }
  async function submit() {
    if (busy) return;
    if (!ownerId) return login();
    if (trial.pending && trial.ownerId !== ownerId) return;
    if (!window.confirm(t('trial.confirm', { account: user.email || user.name || ownerId }))) return;
    trial = beginGuestClaim(trial, ownerId);
    if (!persist()) { status.textContent = t('trial.storage'); return; }
    busy = true;
    showPending();
    try {
      const result = await api.post('/designs/designs', claimPayload(trial, ownerId), {
        headers: { 'content-type': 'application/json', ...trialHeaders(trial.mutationId) }, signal,
      });
      if (signal.aborted) return;
      if (!result.design?.id) throw new Error(t('trial.pending'));
      try { clearGuestTrial(storage, trial.mutationId); } catch { /* Repeating this save returns the same design. */ }
      navigate(`/design/${encodeURIComponent(result.design.id)}?mode=quick`, { replace: true });
    } catch (error) {
      if (signal.aborted) return;
      busy = false;
      if (error.status === 401) { login(true); return; }
      if (error.code === 'TRIAL_ACCOUNT_CHANGED') {
        body.replaceChildren(button('common.actions.retry', () => location.reload()));
        status.textContent = error.message;
        return;
      }
      // A 5xx or a network failure can happen after the transaction committed.
      // An uncertain request retains its immutable body, owner and replay key.
      if ([400, 403, 404, 422].includes(error.status) ||
          ['TEMPLATE_VERSION_CONFLICT', 'RESTYLE_TARGET_CHANGED'].includes(error.code)) {
        trial.pending = false;
        if (!persist()) { showPending(); return; }
        body.replaceChildren(button('common.actions.retry', () => load(templateId)));
      } else showPending();
      status.textContent = error.message;
    }
  }

  function showPending() {
    clearTimeout(timer); player?.dispose(); player = null; preview.replaceChildren();
    const same = !ownerId || trial.ownerId === ownerId;
    body.replaceChildren(node('p', {}, message(same ? 'trial.pending' : 'trial.otherPending')));
    if (same) {
      const action = button(ownerId ? 'trial.resume' : 'shell.pages.login', submit);
      action.disabled = busy; body.append(action);
    } else body.append(node('a', { href: '/studio', 'data-link': '' }, message('shell.pages.studio')));
  }

  function edit(document) {
    clearTimeout(timer); player?.dispose(); player = null;
    const fields = node('div', { class: 'template-trial-fields' });
    function draw() {
      if (signal.aborted) return;
      const view = structuredClone(document);
      for (const [key, value] of Object.entries(trial.bindings)) view.bindings[key].value = value;
      if (player) player.updatePreviewCopy(view);
      else player = mountPlayer(preview, {
        document: view, templateId: trial.source.templateId, mode: 'preview', assetUrl: id => eventMediaUrl(id) || null,
      });
    }
    for (const [key, limit] of Object.entries(guestTrialLimits)) {
      const input = node(key === 'message' ? 'textarea' : 'input', { maxlength: limit, 'data-trial-binding': key, value: trial.bindings[key] });
      input.addEventListener('input', () => {
        trial.bindings[key] = input.value;
        persist();
        trackTrialEdit(trial.mutationId, 'greeting');
        clearTimeout(timer); timer = setTimeout(draw, 180);
      }, { signal });
      fields.append(field(message(`catalog.personalization.${key}`), input));
    }
    const other = guestTrialTemplates.find(id => id !== trial.source.templateId);
    const switchTemplate = button('restyle.target', () => {
      if (persist()) navigate(trialPath(other));
      else status.textContent = t('trial.storage');
    });
    switchTemplate.textContent = t('trial.switch', { template: t(`templates.${other}.title`) });
    const save = button(ownerId ? 'trial.save' : 'trial.login', submit);
    save.className = 'btn btn--dark';
    body.replaceChildren(node('h2', {}, message(`templates.${trial.source.templateId}.title`)),
      node('p', {}, message('trial.scope')), fields, node('div', { class: 'guest-trial-actions' }, save, switchTemplate));
    status.textContent = storageReady ? '' : t('trial.storage');
    draw();
  }

  async function load(id) {
    if (signal.aborted || busy) return;
    if (trial?.pending) { showPending(); return; }
    if (trial?.ownerId && trial.ownerId !== ownerId) {
      body.replaceChildren(node('p', {}, message('trial.other')));
      if (!ownerId) body.append(button('shell.pages.login', login));
      else body.append(button('trial.accept', () => {
        if (!window.confirm(t('trial.confirm', { account: user.email || user.name || ownerId }))) return;
        trial.ownerId = ownerId;
        if (persist()) load(id);
      }));
      return;
    }
    busy = true;
    status.textContent = t('catalog.detail.previewLoading');
    body.replaceChildren();
    try {
      const result = await api.post('/designs/template-trial', { templateId: id }, { signal });
      if (signal.aborted) return;
      const adopt = () => {
        if (!trial) trial = newGuestTrial(result.source, ownerId);
        else trial = { ...trial, source: result.source, ownerId: trial.ownerId || ownerId };
        trial.trialPreview = result.trialPreview;
        const saved = persist(); edit(result.document);
        if (!saved) status.textContent = t('trial.storage');
      };
      if (trial && (trial.source.templateVersionId !== result.source.templateVersionId ||
          (trial.trialPreview && trial.trialPreview.documentHash !== result.trialPreview.documentHash))) {
        status.textContent = t(trial.source.templateId === id ? 'trial.version' : 'trial.changeTemplate');
        body.replaceChildren(button('trial.useVersion', adopt),
          node('a', { href: trialPath(trial.source.templateId), 'data-link': '' }, message('editor.actions.back')));
      } else adopt();
    } catch (error) {
      if (signal.aborted) return;
      status.textContent = error.message;
      body.replaceChildren(button('common.actions.retry', () => load(id)),
        node('a', { href: '/explore', 'data-link': '' }, message('shell.pages.catalog')));
      if (trial) {
        const text = node('div', { class: 'template-trial-fields' });
        for (const [key, value] of Object.entries(trial.bindings))
          text.append(field(message(`catalog.personalization.${key}`), node('textarea', { readonly: '', value })));
        const alternate = guestTrialTemplates.find(candidate => candidate !== id);
        body.append(text, node('a', { href: trialPath(alternate), 'data-link': '' },
          message('trial.switch', { template: t(`templates.${alternate}.title`) })));
      }
    } finally { busy = false; }
  }
  load(templateId);
  return { dispose() { lifetime.abort(); clearTimeout(timer); player?.dispose(); } };
}
