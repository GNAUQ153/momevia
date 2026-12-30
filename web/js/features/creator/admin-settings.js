import { onLocaleChange, t, text } from '../../core/i18n.js';

const settingsPath = '/designs/admin/community/settings';
const featureLabels = {
  profiles: 'creator.settings.flagProfiles',
  assets: 'creator.settings.flagAssets',
  publish: 'creator.settings.flagPublish',
  subscription: 'creator.settings.flagSubscription',
  sales: 'creator.settings.flagSales',
  payouts: 'creator.settings.flagPayouts',
};
const credentialFields = [['clientId', 'Client ID'], ['apiKey', 'API Key'], ['checksumKey', 'Checksum Key']];
const maxAnnualFeeVnd = 999_999_999;

function credentialInputs(group) {
  return credentialFields.map(([name, label]) => `<div class="creator-field">
    <label for="creator-${group}-${name}">${label}</label>
    <input id="creator-${group}-${name}" name="${group}-${name}" type="password"
      autocomplete="new-password" autocapitalize="none" spellcheck="false" dir="ltr">
  </div>`).join('');
}

export async function mountCreatorSettings(host, { api, signal, onSettings }) {
  host.innerHTML = `<section class="creator-settings" aria-labelledby="creator-settings-title">
    <div class="creator-settings-header">
      <h2 id="creator-settings-title">${text('creator.settings.title')}</h2>
      <p>${text('creator.settings.scope')}</p>
    </div>
    <div class="creator-actions">
      <button type="button" class="btn btn--outline" data-creator-settings disabled></button>
    </div>
    <p data-creator-settings-status role="status"></p>
    <fieldset class="creator-feature-flags" data-creator-feature-controls disabled hidden>
      <legend>${text('creator.settings.flagsTitle')}</legend>
      <div class="creator-feature-list">
        ${Object.entries(featureLabels).map(([id, label]) => `<label class="creator-feature-flag">
          <span>${text(label)}</span><input type="checkbox" role="switch" data-creator-feature="${id}">
        </label>`).join('')}
      </div>
      <p class="creator-settings-note" data-creator-feature-dependency hidden>${text('creator.settings.publishRequiresProfile')}</p>
    </fieldset>
  </section>
  <section class="creator-settings creator-billing-settings" aria-labelledby="creator-billing-title" hidden>
    <div class="creator-settings-header">
      <h2 id="creator-billing-title">${text('creator.settings.billing.title')}</h2>
      <p data-creator-payment-state></p>
    </div>
    <form data-creator-billing autocomplete="off">
      <fieldset class="creator-fields" disabled>
        <div class="creator-billing-prices">
          <div class="creator-field">
            <label for="creator-annual-fee">${text('creator.settings.billing.annualFee')}</label>
            <input id="creator-annual-fee" name="annualFeeVnd" type="number" inputmode="numeric" min="1" max="${maxAnnualFeeVnd}" step="1" aria-describedby="creator-annual-fee-state">
            <p class="creator-settings-note" id="creator-annual-fee-state" hidden>${text('creator.settings.billing.unset')}</p>
          </div>
          <div class="creator-field">
            <label for="creator-profit-fee">${text('creator.settings.billing.profitFee')}</label>
            <input id="creator-profit-fee" name="profitFee" type="number" inputmode="decimal" min="0" max="5" step="0.01" aria-describedby="creator-profit-fee-state">
            <p class="creator-settings-note" id="creator-profit-fee-state" hidden>${text('creator.settings.billing.unset')}</p>
          </div>
        </div>
        <div class="creator-field">
          <label for="creator-payos-source">${text('creator.settings.billing.source')}</label>
          <select id="creator-payos-source" name="source" aria-describedby="creator-payos-source-state">
            <option value="shared">${text('creator.settings.billing.shared')}</option>
            <option value="private">${text('creator.settings.billing.private')}</option>
          </select>
          <p class="creator-settings-note" id="creator-payos-source-state" aria-live="polite"></p>
        </div>
        <div class="creator-billing-keys" data-creator-private-keys hidden>
          <p class="creator-settings-note">${text('creator.settings.billing.credentialsHelp')}</p>
          ${credentialInputs('payos')}
        </div>
        <div class="creator-field" data-creator-webhook>
          <label for="creator-payos-webhook">${text('creator.settings.billing.webhook')}</label>
          <input id="creator-payos-webhook" name="webhookUrl" type="text" readonly dir="ltr">
        </div>
        <details class="creator-billing-payout">
          <summary>${text('creator.settings.billing.payoutTitle')} <span class="creator-settings-note" data-creator-payout-state></span></summary>
          <div class="creator-billing-keys">
            <p class="creator-settings-note">${text('creator.settings.billing.payoutHelp')}</p>
            <p class="creator-settings-note">${text('creator.settings.billing.credentialsHelp')}</p>
            ${credentialInputs('payout')}
          </div>
        </details>
        <div class="creator-actions"><button type="submit" class="btn btn--outline">${text('creator.settings.billing.save')}</button></div>
      </fieldset>
      <p data-creator-billing-status role="status"></p>
    </form>
  </section>`;

  const toggle = host.querySelector('[data-creator-settings]');
  const featureControls = host.querySelector('[data-creator-feature-controls]');
  const featureInputs = [...featureControls.querySelectorAll('[data-creator-feature]')];
  const dependency = host.querySelector('[data-creator-feature-dependency]');
  const settingsStatus = host.querySelector('[data-creator-settings-status]');
  const billingPanel = host.querySelector('.creator-billing-settings');
  const billingForm = host.querySelector('[data-creator-billing]');
  const billingFields = billingForm.querySelector('fieldset');
  const billingStatus = host.querySelector('[data-creator-billing-status]');
  const paymentState = host.querySelector('[data-creator-payment-state]');
  const sourceState = host.querySelector('#creator-payos-source-state');
  const payoutState = host.querySelector('[data-creator-payout-state]');
  const privateKeys = host.querySelector('[data-creator-private-keys]');
  const payoutDetails = host.querySelector('.creator-billing-payout');
  const annualFeeState = host.querySelector('#creator-annual-fee-state');
  const profitFeeState = host.querySelector('#creator-profit-fee-state');
  const webhookField = host.querySelector('[data-creator-webhook]');
  const { annualFeeVnd, profitFee, source, webhookUrl } = billingForm.elements;
  let record;
  let busy = '';
  let settingsFeedback = '';
  let billingFeedback = '';

  function render() {
    const settings = record?.settings;
    const billing = settings?.billing;
    const statusKey = settings?.enabled ? 'creator.settings.enabled' : 'creator.settings.paused';
    toggle.textContent = t(!settings ? 'common.actions.retry' : settings.enabled ? 'creator.settings.pause' : 'creator.settings.enable');
    toggle.disabled = Boolean(busy);
    settingsStatus.textContent = t(settingsFeedback || (busy === 'settings'
      ? settings ? 'creator.settings.saving' : 'creator.settings.loading' : statusKey));
    featureControls.hidden = !settings;
    featureControls.disabled = Boolean(busy) || !settings;
    for (const input of featureInputs) input.checked = settings?.features[input.dataset.creatorFeature] === true;
    dependency.hidden = !settings?.features.publish || settings.features.profiles;
    billingPanel.hidden = !billing;
    billingFields.disabled = Boolean(busy) || !billing;
    billingStatus.textContent = busy === 'billing' ? t('creator.settings.saving') : billingFeedback ? t(billingFeedback) : '';
    if (!billing) return;
    paymentState.textContent = t(billing.paymentReady ? 'creator.settings.billing.paymentReady' : 'creator.settings.billing.paymentMissing');
    annualFeeState.hidden = billing.annualFeeVnd != null;
    profitFeeState.hidden = billing.feeBps != null;
    privateKeys.hidden = source.value !== 'private';
    const sourceReady = privateKeys.hidden ? billing.sharedReady : billing.privateReady;
    sourceState.textContent = t(sourceReady ? 'creator.settings.billing.keysReady' : 'creator.settings.billing.keysMissing');
    payoutState.textContent = t(billing.payoutReady ? 'creator.settings.billing.keysReady' : 'creator.settings.billing.payoutMissing');
    // Only show the URL for the channel actually saved on the server.
    webhookField.hidden = !billing.webhookUrl || source.value !== billing.source;
  }

  function resetBilling() {
    billingForm.reset();
    const billing = record?.settings.billing;
    if (!billing) return;
    annualFeeVnd.value = billing.annualFeeVnd ?? '';
    profitFee.value = billing.feeBps == null ? '' : billing.feeBps / 100;
    source.value = billing.source;
    webhookUrl.value = billing.webhookUrl ?? '';
  }

  async function request(update) {
    if (busy || signal.aborted) return;
    const area = update?.billing ? 'billing' : 'settings';
    const expectedRevision = record?.settings.revision;
    const active = host.contains(document.activeElement) ? document.activeElement : null;
    busy = area;
    if (area === 'billing') billingFeedback = '';
    else settingsFeedback = '';
    render();
    let refreshPanels = false;
    try {
      const result = update
        ? await api.post(settingsPath, { ...update, expectedRevision }, { signal })
        : await api.get(settingsPath, { signal });
      if (signal.aborted) return;
      record = result;
      if (!update || update.billing) resetBilling();
      if (update?.billing) billingFeedback = 'creator.settings.billing.saved';
      refreshPanels = true;
    } catch (error) {
      if (signal.aborted) return;
      let feedback = error.status === 404 ? 'creator.settings.unavailable'
        : area === 'billing' ? 'creator.settings.billing.error' : 'creator.settings.error';
      if (error.status === 409 && update) {
        record = null;
        try {
          record = await api.get(settingsPath, { signal });
          if (signal.aborted) return;
          refreshPanels = true;
          if (area === 'billing' && expectedRevision === record.settings.revision) {
            feedback = 'creator.settings.billing.accountLocked';
          } else {
            feedback = 'creator.settings.conflict';
            resetBilling();
          }
        } catch {
          if (signal.aborted) return;
          feedback = 'creator.settings.error';
          resetBilling();
        }
      }
      if (area === 'settings' || !record) settingsFeedback = feedback;
      else billingFeedback = feedback;
    } finally {
      if (!signal.aborted) {
        busy = '';
        render();
        if (active && document.activeElement === document.body) active.focus({ preventScroll: true });
      }
    }
    if (refreshPanels && !signal.aborted) await onSettings(record.flags);
  }

  function readCredentials(group) {
    return Object.fromEntries(credentialFields.map(([name]) => [name, billingForm.elements[`${group}-${name}`].value.trim()]));
  }

  toggle.addEventListener('click', () => void request(record ? { enabled: !record.settings.enabled } : undefined), { signal });
  featureControls.addEventListener('change', event => {
    const feature = event.target.dataset.creatorFeature;
    if (feature) void request({ feature, enabled: event.target.checked });
  }, { signal });
  webhookUrl.addEventListener('click', () => webhookUrl.select(), { signal });
  source.addEventListener('change', () => {
    if (source.value !== 'private') for (const [name] of credentialFields) billingForm.elements[`payos-${name}`].value = '';
    render();
  }, { signal });
  billingForm.addEventListener('input', () => {
    if (!billingFeedback) return;
    billingFeedback = '';
    render();
  }, { signal });
  billingForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!record || busy) return;
    const billing = {
      annualFeeVnd: annualFeeVnd.value === '' ? null : annualFeeVnd.valueAsNumber,
      feeBps: profitFee.value === '' ? null : Math.round(profitFee.valueAsNumber * 100),
      source: source.value,
    };
    for (const [group, key] of [['payos', 'credentials'], ['payout', 'payoutCredentials']]) {
      if (group === 'payos' && billing.source !== 'private') continue;
      const values = readCredentials(group);
      const newPrivateAccount = group === 'payos' && !record.settings.billing.privateReady;
      if (!newPrivateAccount && !Object.values(values).some(Boolean)) continue;
      const missing = Object.entries(values).find(([, value]) => !value);
      if (missing) {
        billingFeedback = 'creator.settings.billing.incompleteKeys';
        if (group === 'payout') payoutDetails.open = true;
        render();
        billingForm.elements[`${group}-${missing[0]}`].focus();
        return;
      }
      billing[key] = values;
    }
    void request({ billing });
  }, { signal });

  signal.addEventListener('abort', onLocaleChange(render), { once: true });
  await request();
}
