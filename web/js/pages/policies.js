import { registrationPolicyVersion } from '../shared/registration-consent.js';
import { attr, t, text } from '../core/i18n.js';

// Draft policies. The section order is shared by both languages.
const sections = { general: 5, payment: 5, privacy: 5, content: 4 };
const policyKey = (id, field) => `policies.${id}.${field}`;
const supportByPage = {
  payment: { topic: 'payment', label: 'common.actions.support' },
  privacy: { topic: 'privacy', label: 'policies.privacy.help' },
  content: { topic: 'copyright', label: 'policies.content.help' },
};

export const legalPages = Object.fromEntries(Object.entries(sections).map(([id, count]) => [id, {
  get title() { return t(policyKey(id, 'title')); },
  get description() { return t(policyKey(id, 'description')); },
  sections: Array.from({ length: count }, (_, index) => ({
    get title() { return t(policyKey(id, `sections.${index + 1}.title`)); },
    get text() { return t(policyKey(id, `sections.${index + 1}.text`)); },
  })),
}]));

// admin: ẩn khối Liên hệ hỗ trợ vì Admin là người tiếp nhận yêu cầu hỗ trợ.
export function legalPage(key, { admin = false } = {}) {
  if (!Object.hasOwn(legalPages, key)) return '';
  const menu = Object.keys(legalPages).map(id => `
    <a href="/policies/${id}" data-link class="${id === key ? 'is-active' : ''}" ${id === key ? 'aria-current="page"' : ''}>${text(policyKey(id, 'title'))}</a>`).join('');
  const renderedSections = Array.from({ length: sections[key] }, (_, index) => {
    const prefix = `sections.${index + 1}`;
    return `<section class="legal-section"><h2>${text(policyKey(key, `${prefix}.title`))}</h2><p>${text(policyKey(key, `${prefix}.text`))}</p></section>`;
  }).join('');
  const support = supportByPage[key];
  return `<div class="policy-page"><section class="legal-hero"><div class="container">
    <h1 id="policy-title">${text(policyKey(key, 'title'))}</h1>
    <p>${text(policyKey(key, 'description'))}</p>
  </div></section>
  <section class="legal-body"><div class="container legal-layout">
    <nav class="legal-sidebar" ${attr('aria-label', 'policies.navigation')}><h2>${text('policies.list')}</h2>${menu}</nav>
    <article class="legal-document" aria-labelledby="policy-title">
      <div class="legal-draft">
        <div class="policy-page__version"><strong>${text('policies.note')}</strong>
          ${key === 'general' || key === 'privacy' ? `<span>${text('policies.registrationVersion', { version: registrationPolicyVersion })}</span>` : ''}
        </div>
        <p>${text('policies.draft')}</p>
      </div>
      ${key === 'payment' ? `<p class="policy-page__payment" role="status" data-policy-payment>${text('policies.payment.availability.unknown')}</p>` : ''}
      ${renderedSections}
      ${!admin || key === 'privacy' ? `<section class="legal-help"><h2>${text('policies.help')}</h2><div class="policy-page__actions">
        ${key === 'privacy' ? `<a href="/privacy-center" class="btn btn--outline" data-link>${text('privacyCenter.title')}</a>` : ''}
        ${admin ? '' : `<button class="btn btn--outline" type="button" data-action="support"${support ? ` data-support-topic="${support.topic}"` : ''}>${text(support?.label || 'common.actions.support')}</button>`}
      </div></section>` : ''}
    </article>
  </div></section></div>`;
}

export function paymentAvailability(config) {
  if (config?.active === false) return 'unavailable';
  if (config?.active !== true) return 'unknown';
  if (config.purchasePaused === true) return 'paused';
  if (config.purchasePaused !== false) return 'unknown';
  if (config.payment === 'demo' || (config.payment === 'payos' && config.simulated === true)) return 'simulated';
  return config.payment === 'payos' ? 'available' : 'unknown';
}
