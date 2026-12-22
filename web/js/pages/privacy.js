import { attr, text } from '../core/i18n.js';
import { icon } from '../ui/icons.js';

export { archiveView, privacyFailure, receiptModel, receiptView } from '../features/privacy/receipt-views.js';

export function privacyPage(user) {
  return `<section class="legal-hero"><div class="container"><span class="eyebrow">${text('privacyCenter.eyebrow')}</span><h1>${text('privacyCenter.title')}</h1><p>${text('privacyCenter.intro')}</p></div></section>
  <section class="legal-body"><div class="container legal-layout privacy-layout">
    <nav class="legal-sidebar" ${attr('aria-label', 'privacyCenter.title')}><h2>${text('privacyCenter.navigation')}</h2>
      <a href="/privacy-center" data-link class="is-active" aria-current="page">${text('privacyCenter.title')}</a>
      <a href="/studio" data-link>${text('shell.nav.studio')}</a>
      <a href="/policies/general" data-link>${text('auth.register.terms')}</a>
      <a href="/policies/privacy" data-link>${text('shell.footer.privacy')}</a>
    </nav>
    <article class="legal-document privacy-document">
      <section class="privacy-panel" aria-labelledby="privacy-receipt-title"><h2 id="privacy-receipt-title">${icon('shield', 23)} ${text('privacyCenter.receipt')}</h2>
        <div data-privacy-receipt aria-live="polite" aria-busy="true"><p role="status">${text('privacyCenter.loading')}</p></div>
      </section>
      <section class="privacy-panel" aria-labelledby="privacy-history-title"><h2 id="privacy-history-title">${text('privacyCenter.confirmationHistory')}</h2>
        <div data-consent-history aria-live="polite"><p role="status">${text('privacyCenter.loading')}</p></div>
      </section>
      <section class="privacy-panel" aria-labelledby="privacy-security-title"><h2 id="privacy-security-title">${icon('shield', 23)} ${text('sessionSecurity.title')}</h2>
        <p>${text('sessionSecurity.description')}</p><div data-session-security></div>
      </section>
      ${user?.provider === 'email' ? `<section class="privacy-panel" aria-labelledby="password-change-title"><h2 id="password-change-title">${text('passwordChange.title')}</h2>
        <p>${text('passwordChange.description')}</p><div data-password-change></div>
      </section>` : ''}
      <section class="privacy-panel" aria-labelledby="privacy-support-title"><h2 id="privacy-support-title">${text('privacyCenter.requests')}</h2><p>${text('privacyCenter.requestsDescription')}</p>
        <button class="btn btn--outline" type="button" data-action="support" data-privacy-withdrawal="true">${text('privacyCenter.withdrawalTopic')}</button>
        ${user?.role === 'admin' ? '' : `<button class="btn btn--outline" type="button" data-action="support">${text('common.actions.support')}</button>`}
        <h3>${text('privacyCenter.requestHistory')}</h3>
        <p>${text('privacyCenter.historyNote')}</p>
        <div data-privacy-requests aria-live="polite"><p role="status">${text('privacyCenter.loading')}</p></div>
      </section>
    </article></div></section>`;
}
