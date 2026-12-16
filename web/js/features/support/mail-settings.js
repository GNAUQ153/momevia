import { escapeHtml as e } from '../../core/api.js';
import { text } from '../../core/i18n.js';
import { buttonMarkup, inputMarkup } from '../../ui/controls.js';
import { icon } from '../../ui/icons.js';

const endpoint = '/support/admin/mail-settings';
const providers = {
  gmail: ['Gmail SMTP', 'GMAIL_SMTP_USER', 'GMAIL_APP_PASSWORD'],
  resend: ['Resend', 'SUPPORT_MAIL_URL', 'SUPPORT_MAIL_TOKEN', 'SUPPORT_MAIL_FROM'],
  relay: ['HTTPS', 'SUPPORT_MAIL_URL', 'SUPPORT_MAIL_TOKEN'],
};

function setupMarkup(settings) {
  const { automaticReceipts, emailEnabled, available, provider } = settings;
  const active = automaticReceipts && emailEnabled;
  const blocked = !available || (!emailEnabled && !automaticReceipts);
  const providerName = providers[provider]?.[0] ?? text('support.settings.none');
  return `<details class="admin-data-panel support-settings">
    <summary>${icon('mail', 18)} ${text('support.settings.title')}
      <span class="admin-status" data-status="${active ? 'active' : 'inactive'}">${text(active ? 'support.settings.on' : 'support.settings.off')}</span>
    </summary>
    <p>${text('support.settings.provider')} <strong>${providerName}</strong> · ${text(emailEnabled ? 'support.settings.ready' : 'support.settings.missing')}</p>
    <form data-mail-settings>
      <label>${inputMarkup({ type: 'checkbox', name: 'receipts', checked: automaticReceipts, disabled: blocked })}
        <strong>${text('support.settings.receipts')}</strong></label>
      <small>${text('support.settings.scope')}</small>
      ${!available ? `<p role="alert">${text('errors.support.settingsMigration')}</p>` : ''}
      <div class="admin-module__toolbar">
        ${buttonMarkup({ type: 'submit', class: 'btn btn--dark', disabled: true }, text('support.settings.save'))}
        <span role="status" data-settings-notice></span>
      </div>
    </form>
    <details class="support-settings__guide" ${emailEnabled ? '' : 'open'}>
      <summary>${text('support.settings.guide')}</summary>
      <p>${text('support.settings.guideNote')}</p>
      ${Object.values(providers).map(([name, ...keys]) => `<div><strong>${name}</strong>
        ${keys.map(key => `<code>${key}</code>`).join(' ')}</div>`).join('')}
      <p>${text('support.settings.restart')}</p>
    </details>
  </details>`;
}

export async function mountMailSettings(host, api, signal) {
  async function load(open = false) {
    host.innerHTML = `<p role="status">${text('system.loading')}</p>`;
    try {
      const settings = await api.get(endpoint, { signal, cache: 'no-store' });
      if (!signal.aborted) render(settings, open);
    } catch (error) {
      if (signal.aborted) return;
      host.innerHTML = `<p role="alert">${e(error.message)}</p>${buttonMarkup({ class: 'btn btn--outline' }, text('common.actions.retry'))}`;
      host.querySelector('button').onclick = () => load(true);
    }
  }

  function render(settings, open, notice = '') {
    host.innerHTML = setupMarkup(settings);
    host.querySelector('details').open = open;
    const form = host.querySelector('form');
    const input = form.elements.receipts;
    const save = form.querySelector('button');
    const status = form.querySelector('[data-settings-notice]');
    status.innerHTML = notice;
    input.onchange = () => {
      status.replaceChildren();
      save.disabled = input.checked === settings.automaticReceipts;
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (save.disabled || input.disabled) return;
      input.disabled = save.disabled = true;
      status.innerHTML = text('system.loading');
      try {
        const result = await api.post(endpoint, { automaticReceipts: input.checked, revision: settings.revision }, { signal });
        if (!signal.aborted) render(result, true, text('support.settings.saved'));
      } catch (error) {
        if (signal.aborted) return;
        input.disabled = save.disabled = false;
        status.innerHTML = `<span role="alert">${e(error.message)}</span> ${buttonMarkup({ class: 'support-link' }, text('support.settings.reload'))}`;
        status.querySelector('button').onclick = () => load(true);
      }
    };
  }
  await load();
}
