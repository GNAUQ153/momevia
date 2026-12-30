import { onLocaleChange, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { mountCreatorSettings } from './admin-settings.js';
import { creatorCopy as c } from './copy.js';
import { mountReviews } from './profile.js';
import { mountQueue } from './publication.js';

export async function mountCommunityAdmin(host, { api, user, signal }) {
  host.innerHTML = `<div class="creator-page creator-admin"><header class="creator-admin-heading"><h1>${text('creator.review')}</h1></header>
    <div class="creator-admin-settings" data-creator-admin-settings></div><div data-creator-admin-panels></div></div>`;
  const panels = host.querySelector('[data-creator-admin-panels]');
  let panelLife;
  let profilePanels;
  await mountCreatorSettings(host.querySelector('[data-creator-admin-settings]'), { api, signal, onSettings: async flags => {
    const nextProfilePanels = flags.profiles === true;
    if (profilePanels === nextProfilePanels) return;
    profilePanels = nextProfilePanels;
    const activeTab = panels.querySelector('[aria-selected="true"]')?.dataset.adminTab;
    panelLife?.abort();
    panelLife = new AbortController();
    await mountCommunityPanels(panels, { api, user, profilePanels, activeTab, signal: AbortSignal.any([signal, panelLife.signal]) });
  } });
}

async function mountCommunityPanels(host, { api, user, profilePanels, activeTab, signal }) {
  const sections = [];
  if (profilePanels) sections.push(
    { id: 'profiles', label: 'adminProfiles', mount: panel => mountReviews(panel, { api, user, signal, counts }) },
    { id: 'works', label: 'adminWorks', mount: panel => mountQueue(panel, api, signal, counts) },
    { id: 'bundles', label: 'bundlesTitle', mount: async panel =>
      (await import('./bundles.js')).mountBundleReviews(panel, { api, signal, counts }) },
  );
  sections.push(
    { id: 'membership', label: 'adminSelling', mount: async panel =>
      (await import('./membership.js')).mountMembershipAdmin(panel, { api, signal }) },
    { id: 'finance', label: 'adminFinance', mount: async panel =>
      (await import('./market.js')).mountFinance(panel, { api, signal }) },
  );
  if (signal.aborted) return;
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
  await select(sections.find(item => item.id === activeTab) ?? sections[0]);
}
