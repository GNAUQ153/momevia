import { onLocaleChange, text, t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { creatorCopy as c } from './copy.js';
import { mountReviews } from './profile.js';
import { mountQueue } from './publication.js';

const settingsPath = '/designs/admin/community/settings';
const featureControls = [
  ['profiles', 'CREATOR_PROFILES', 'creator.settings.flagProfiles'],
  ['assets', 'CREATOR_ASSETS', 'creator.settings.flagAssets'],
  ['publish', 'COMMUNITY_PUBLISH', 'creator.settings.flagPublish'],
];

export async function mountCommunityAdmin(host, { api, user, signal }) {
  host.innerHTML = `<div class="creator-page creator-admin"><header class="creator-admin-heading"><h1>${text('creator.review')}</h1></header>
    <section class="creator-settings" aria-labelledby="creator-settings-title">
      <div><h2 id="creator-settings-title">${text('creator.settings.title')}</h2><p>${text('creator.settings.scope')}</p></div>
      <div class="creator-actions">
        <button type="button" class="btn btn--outline" data-creator-settings disabled></button>
        <button type="button" class="btn btn--outline" data-creator-settings-full hidden>${text('creator.settings.enable')}</button>
      </div>
      <p data-creator-settings-status role="status"></p>
      <fieldset class="creator-feature-flags" disabled>
        <legend>${text('creator.settings.flagsTitle')}</legend>
        ${featureControls.map(([id, name, label]) => `<label class="creator-feature-flag">
          <input type="checkbox" data-creator-feature="${id}"><span>${text(label)} <code>${name}</code></span>
        </label>`).join('')}
        <p data-creator-feature-dependency hidden>${text('creator.settings.publishRequiresProfile')}</p>
      </fieldset>
      <p class="creator-feature-flags" data-creator-qa hidden>${text('creator.settings.qaFlags')}</p>
    </section><div data-creator-admin-panels></div></div>`;
  const toggle = host.querySelector('[data-creator-settings]');
  const enableFull = host.querySelector('[data-creator-settings-full]');
  const status = host.querySelector('[data-creator-settings-status]');
  const panels = host.querySelector('[data-creator-admin-panels]');
  const fieldset = host.querySelector('fieldset');
  const featureInputs = [...fieldset.querySelectorAll('[data-creator-feature]')];
  const dependency = host.querySelector('[data-creator-feature-dependency]');
  const qa = host.querySelector('[data-creator-qa]');
  let record;
  let feedback = '';
  let panelLife;
  function renderSettings() {
    toggle.textContent = t(record ? record.settings.enabled ? 'creator.settings.pause' : 'creator.settings.enable' : 'common.actions.retry');
    const statusKey = record?.settings.partial ? 'creator.settings.partial' : record?.settings.enabled ? 'creator.settings.enabled' : 'creator.settings.paused';
    status.textContent = feedback ? t(feedback) : record ? t(statusKey) : '';
    enableFull.hidden = !record?.settings.partial;
    for (const input of featureInputs) input.checked = record?.settings.features[input.dataset.creatorFeature] === true;
    dependency.hidden = !record?.settings.features.publish || record.settings.features.profiles;
    qa.hidden = !record;
  }
  async function load(enabled, feature) {
    toggle.disabled = true;
    enableFull.disabled = true;
    fieldset.disabled = true;
    try {
      const previous = record;
      record = typeof enabled === 'boolean' ? await api.post(settingsPath, { enabled,
        ...(feature && { feature }),
        expectedRevision: previous.settings.revision }, { signal }) : await api.get(settingsPath, { signal });
      if (signal.aborted) return;
      feedback = '';
      renderSettings();
      if (!previous || previous.flags.profiles !== record.flags.profiles) {
        panelLife?.abort();
        panelLife = new AbortController();
        await mountCommunityPanels(panels, { api, user, flags: record.flags, signal: AbortSignal.any([signal, panelLife.signal]) });
      }
    } catch (error) {
      if (signal.aborted) return;
      if (error.status === 409) {
        await load();
        feedback = 'creator.settings.conflict';
      } else feedback = error.status === 404 ? 'creator.settings.unavailable' : 'creator.settings.error';
      renderSettings();
    } finally {
      if (!signal.aborted) {
        toggle.disabled = enableFull.disabled = false;
        fieldset.disabled = !record;
      }
    }
  }
  toggle.addEventListener('click', () => void load(record ? !record.settings.enabled : undefined), { signal });
  enableFull.addEventListener('click', () => void load(true), { signal });
  fieldset.addEventListener('change', event => {
    const feature = event.target.dataset.creatorFeature;
    if (feature) void load(event.target.checked, feature);
  }, { signal });
  signal.addEventListener('abort', onLocaleChange(renderSettings), { once: true });
  await load();
}

async function mountCommunityPanels(host, { api, user, flags, signal }) {
  const sections = [];
  if (flags.profiles) sections.push(
    { id: 'profiles', label: 'adminProfiles', mount: panel => mountReviews(panel, { api, user, signal, counts }) },
    { id: 'works', label: 'adminWorks', mount: panel => mountQueue(panel, api, signal, counts) },
  );
  if (flags.simulation && flags.profiles) sections.push(
    { id: 'bundles', label: 'bundlesTitle', mount: async panel =>
      (await import('./bundles.js')).mountBundleReviews(panel, { api, signal, counts }) },
  );
  if (flags.simulation) sections.push(
    { id: 'membership', label: 'adminSelling', mount: async panel =>
      (await import('./membership.js')).mountMembershipAdmin(panel, { api, signal }) },
    { id: 'finance', label: 'adminFinance', mount: async panel =>
      (await import('./market.js')).mountFinance(panel, { api, signal }) },
  );
  if (signal.aborted) return;
  host.replaceChildren();
  if (!sections.length) return;
  const root = document.createElement('div');
  root.innerHTML = `<div class="creator-admin-heading creator-admin-heading--refresh">
      <button type="button" class="btn btn--outline" data-community-refresh>${icon('refresh', 17)}<span></span></button>
    </div>
    <div class="creator-admin-tabs" role="tablist">
      ${sections.map(({ id }) => `<button type="button" id="creator-tab-${id}" role="tab" data-admin-tab="${id}"
        aria-controls="creator-panel-${id}"><span></span><b hidden></b></button>`).join('')}
    </div>
    ${sections.map(({ id }) => `<section role="tabpanel" tabindex="0" id="creator-panel-${id}" aria-labelledby="creator-tab-${id}" hidden></section>`).join('')}`;
  host.replaceChildren(root);
  const refresh = root.querySelector('[data-community-refresh]');
  const tabs = root.querySelector('[role=tablist]');
  for (const item of sections) {
    item.tab = tabs.querySelector('#creator-tab-' + item.id);
    item.panel = root.querySelector('#creator-panel-' + item.id);
  }
  let active;
  function counts(data) {
    for (const [id, count] of Object.entries(data)) {
      const badge = sections.find(item => item.id === id)?.tab.querySelector('b');
      if (!badge) continue;
      badge.hidden = !count;
      badge.textContent = String(count);
    }
  }
  function translate() {
    tabs.setAttribute('aria-label', c('adminTitle'));
    for (const item of sections) item.tab.querySelector('span').textContent = c(item.label);
    refresh.querySelector('span').textContent = c('adminRefresh');
    refresh.title = c('adminRefresh') + ' · ' + c(active.label);
  }
  async function select(next, reload = false) {
    if (signal.aborted || (active === next && !reload)) return;
    active = next;
    for (const item of sections) {
      item.tab.tabIndex = item === next ? 0 : -1;
      item.tab.setAttribute('aria-selected', String(item === next));
      item.panel.hidden = item !== next;
    }
    refresh.setAttribute('aria-controls', next.panel.id);
    translate();
    refresh.disabled = true;
    if (next.loading) return;
    next.loading = true;
    next.panel.setAttribute('aria-busy', 'true');
    try {
      if (!next.reload) next.reload = await next.mount(next.panel);
      else await next.reload();
    } catch {
      if (!signal.aborted) {
        next.reload = null;
        next.panel.innerHTML = `<p role="alert" class="creator-feedback">${c('adminError')}</p>`;
      }
    } finally {
      next.loading = false;
      next.panel.removeAttribute('aria-busy');
      if (active === next) refresh.disabled = false;
    }
  }
  tabs.addEventListener('click', event => {
    const item = sections.find(item => item.tab.contains(event.target));
    if (item) void select(item);
  }, { signal });
  tabs.addEventListener('keydown', event => {
    const i = sections.indexOf(active);
    const last = sections.length - 1;
    const keys = { ArrowLeft: i ? i - 1 : last, ArrowRight: i === last ? 0 : i + 1, Home: 0, End: last };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const next = sections[keys[event.key]];
    next.tab.focus();
    void select(next);
  }, { signal });
  refresh.addEventListener('click', () => void select(active, true), { signal });
  signal.addEventListener('abort', onLocaleChange(translate), { once: true });
  await select(sections[0]);
}
