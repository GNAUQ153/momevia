import { attr, message, t, text } from "../core/i18n.js";
import { buttonMarkup, fieldMarkup, inputMarkup } from "../ui/controls.js";
import { icon } from "../ui/icons.js";
import { SHOWCASE_SETS } from "../features/auth/showcase.js";
import { escapeHtml } from "../shared/locale.js";

// Ba lợi ích ngắn cho mỗi trang, chỉ nêu tính năng Momevia đang có.
const SHOWCASE_PERKS = {
  login: [["pencil", "drafts"], ["message-circle", "replies"], ["layers", "space"]],
  register: [["mail", "envelope"], ["calendar", "rsvp"], ["send", "link"]],
};

const OAUTH_FAILURES = new Set(["cancelled", "expired", "failed", "locked", "password", "server", "timeout"]);

export function createAuthViews({ state, buttonLink }) {
  const providerLogo = provider => {
    if (provider === "google") {
      return `<span class="auth-provider-logo auth-provider-logo--google" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"></path>
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.1-6.72-4.93H1.29v3.1A12 12 0 0 0 12 24Z"></path>
          <path fill="#FBBC05" d="M5.28 14.31A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.31v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.41l3.99-3.1Z"></path>
          <path fill="#EA4335" d="M12 4.77c1.76 0 3.33.61 4.57 1.81l3.43-3.43C17.94 1.08 15.24 0 12 0A12 12 0 0 0 1.29 6.59l3.99 3.1c.95-2.83 3.6-4.92 6.72-4.92Z"></path>
        </svg>
      </span>`;
    }
    // Biểu tượng Zalo được lưu nội bộ; không gọi CDN trong luồng đăng nhập.
    return `<span class="auth-provider-logo auth-provider-logo--zalo" aria-hidden="true">
      <img src="/assets/brand/zalo.svg" width="28" height="28" alt="" loading="eager" decoding="async"/>
    </span>`;
  };

  function providerOptions(registering) {
    const providers = [
      { id: "google", label: "Google", enabled: state.providers?.google === true },
      { id: "zalo", label: "Zalo", enabled: state.providers?.zalo === true },
    ];
    const providerButton = ({ id, label, enabled }) => {
      const action = registering ? "auth.providers.registerWith" : "auth.providers.signInWith";
      const content = `${providerLogo(id)}<span>${label}</span>`;
      if (registering && enabled)
        return `<button type="button" class="auth-social" data-auth-provider="${id}" data-auth-provider-url="/api/auth/${id}" aria-describedby="auth-form-error" ${attr("aria-label", action, { provider: label })}>${content}</button>`;
      return enabled
        ? `<a class="auth-social" href="/api/auth/${id}" data-auth-provider="${id}" ${attr("aria-label", "auth.providers.signInWith", { provider: label })}>${content}</a>`
        : `<button type="button" class="auth-social auth-social--disabled" data-auth-provider="${id}" disabled ${attr("aria-label", "auth.providers.notEnabled", { provider: label })} ${attr("title", "auth.providers.notEnabled", { provider: label })}>${content}</button>`;
    };
    return `<div class="auth-buttons">${providers.map(providerButton).join("")}</div>
      ${providers.some(provider => !provider.enabled) ? `<p class="auth-provider-note" role="status">${text("auth.providers.unavailableHint")}</p>` : ""}`;
  }

  function authPage(mode = "login", { oauthConsent = false, oauthError = null, oauthPending = null, loadingProviders = false } = {}) {
    const registering = mode === "register";
    // Người dùng mới vừa chọn Google/Zalo: chỉ còn bước xác nhận chính sách, không hiện form mật khẩu.
    const pendingLabel = registering && { google: "Google", zalo: "Zalo" }[oauthPending?.provider];
    // Lỗi từ callback Google/Zalo được máy chủ chuyển về đây; chỉ nhận lý do và nhà cung cấp trong danh sách cho phép.
    const failureProvider = oauthError && { google: "Google", zalo: "Zalo" }[oauthError.provider];
    const formNotice = registering && oauthConsent ? text("auth.providers.consentRequired")
      : failureProvider && OAUTH_FAILURES.has(oauthError.reason) ? text(`auth.providers.failure.${oauthError.reason}`, { provider: failureProvider }) : "";
    if (state.user)
      return `<section class="auth-page"><div class="container auth-signed-in"><div class="auth-signed-in__icon">${icon("check-circle", 30)}</div><h1>${text("auth.signedIn.title")}</h1><p>${text("auth.signedIn.description")}</p>${state.user.role === "admin" ? buttonLink("/admin", text("shell.nav.moderation")) : buttonLink("/studio", text("auth.signedIn.studio"))}</div></section>`;

    const socialSection = `<div class="auth-divider auth-divider--social" role="separator"><span>${text(registering ? "auth.providers.orRegister" : "auth.providers.orSocialLogin")}</span></div>
    <div class="auth-oauth" role="group" ${attr("aria-label", registering ? "auth.providers.registerTitle" : "auth.providers.title")}>
      ${loadingProviders
        ? `<div class="auth-oauth" aria-busy="true" inert>${providerOptions(false)}</div>`
        : providerOptions(registering)}
    </div>`;
    const passwordField = (
      name,
      label,
      autocomplete,
    ) => `<div class="auth-field">
      <label for="auth-${name}" class="auth-field__label">${label} <span class="auth-required" aria-hidden="true">*</span></label>
      <div class="auth-input"><span class="auth-field-icon" aria-hidden="true">${icon("lock", 19)}</span>
        ${inputMarkup({ id: 'auth-' + name, name, type: 'password', autocomplete, minlength: registering ? 8 : 1,
          maxlength: 128, required: true, placeholder: message(name === 'confirmPassword' ? 'auth.password.confirmPlaceholder' : 'auth.password.placeholder'),
          'aria-describedby': registering && name === 'password' ? 'auth-password-rules' : null })}
        ${buttonMarkup({ class: 'auth-toggle-password', 'data-action': 'toggle-password', 'aria-controls': 'auth-' + name,
          'aria-label': message(name === 'confirmPassword' ? 'auth.password.showConfirm' : 'auth.password.show'), 'aria-pressed': 'false' }, icon('eye', 20))}
      </div>
    </div>`;
    const passwordRules = `<ul id="auth-password-rules" class="auth-password-rules">
      ${["length", "letter", "number"].map(rule => `<li data-password-rule="${rule}" data-met="false">
        <span class="auth-password-rule__mark" aria-hidden="true">${icon("check-circle", 15)}</span>
        <span>${text("auth.rules." + rule)}</span>
        <span class="visually-hidden" data-password-rule-status></span>
      </li>`).join("")}
    </ul>`;
    const consent = (id, agreementKey, policyKey, url) => `<div class="auth-consent">
      <input id="${id}" type="checkbox" required data-auth-consent aria-labelledby="${id}-copy"/>
      <span id="${id}-copy"><label for="${id}">${text(agreementKey)}</label> <a href="${url}" target="_blank" rel="noopener">${text(policyKey)}</a>.</span>
    </div>`;
    const agreements = registering ? `<div class="auth-consents">
      ${consent("auth-terms", "auth.register.acceptTerms", "auth.register.terms", "/policies/general")}
      ${consent("auth-privacy", "auth.register.acceptPrivacy", "shell.footer.privacy", "/policies/privacy")}
    </div>` : "";
    const story = registering ? "register" : "login";
    const showcase = `<aside class="auth-showcase" ${attr("aria-label", "auth.showcase.about")}>
        <p class="auth-showcase__eyebrow">${icon("sparkles", 14)} ${text("auth.showcase.eyebrow")}</p>
        <div class="auth-showcase__art" data-auth-showcase aria-hidden="true">
          <div class="auth-showcase__halo auth-showcase__halo--outer"></div>
          <div class="auth-showcase__halo auth-showcase__halo--inner"></div>
          ${SHOWCASE_SETS.map((id, index) => `<div class="auth-showcase__card" data-auth-set="${id}" data-slot="${index}"></div>`).join("")}
          <span class="auth-showcase__chip auth-showcase__chip--music">${icon("music", 15)} ${text("auth.showcase.chip.music")}</span>
          <span class="auth-showcase__chip auth-showcase__chip--gift">${icon("gift", 15)} ${text("auth.showcase.chip.gift")}</span>
        </div>
        <div class="auth-showcase__picker">
          <p class="auth-showcase__captions" aria-hidden="true">${SHOWCASE_SETS.map((id, index) => `<span class="auth-showcase__caption${index ? "" : " is-active"}" data-auth-caption>${text(`cardStudio.template.${id}.name`)}</span>`).join("")}</p>
          <div class="auth-showcase__dots">${SHOWCASE_SETS.map((id, index) => `<button type="button" class="auth-showcase__dot" data-auth-dot="${index}" aria-pressed="${index ? "false" : "true"}" ${attr("aria-label", "auth.showcase.viewSet", { name: t(`cardStudio.template.${id}.name`) })}></button>`).join("")}</div>
        </div>
        <div class="auth-showcase__story">
          <h2>${text(`auth.showcase.${story}.lineOne`)}<br/><em>${text(`auth.showcase.${story}.lineTwo`)}</em></h2>
          <p>${text(`auth.showcase.${story}.description`)}</p>
          <ul class="auth-showcase__perks">${SHOWCASE_PERKS[story].map(([name, key]) => `<li><span class="auth-showcase__perk-icon" aria-hidden="true">${icon(name, 16)}</span>${text(`auth.showcase.perk.${key}`)}</li>`).join("")}</ul>
          <a class="auth-showcase__explore" href="/explore" data-link>${text("shell.nav.explore")} ${icon("arrow", 16)}</a>
        </div>
      </aside>`;
    return `<section class="auth-page auth-page--${registering ? "register" : "login"}" aria-labelledby="auth-page-title"><div class="container auth-layout">
      ${showcase}
      <div class="auth-panel">
        <div class="auth-panel__top"><a href="/" data-link class="auth-back">${icon("arrow-left", 17)} ${text("shell.nav.home")}</a></div>
        <div class="auth-panel__intro"><h1 id="auth-page-title">${pendingLabel ? text("auth.oauthPending.title") : registering ? text("auth.register.title") : text("auth.login.title")}</h1>
          <p class="auth-lead">${pendingLabel ? text("auth.oauthPending.lead", { provider: pendingLabel }) : registering ? text("auth.register.lead") : text("auth.login.lead")}</p></div>
        ${pendingLabel ? `<form id="oauth-complete-form" class="auth-form auth-oauth-pending" novalidate ${attr("aria-label", "auth.oauthPending.form", { provider: pendingLabel })}>
          <div class="auth-oauth-identity">
            ${providerLogo(oauthPending.provider)}
            <div class="auth-oauth-identity__copy">
              <p class="auth-oauth-identity__name">${escapeHtml(oauthPending.name || pendingLabel)}</p>
              ${oauthPending.email ? `<p class="auth-oauth-identity__email">${escapeHtml(oauthPending.email)}</p>` : ""}
            </div>
          </div>
          <p class="auth-oauth-pending__note">${text("auth.oauthPending.note", { provider: pendingLabel })}</p>
          ${agreements}
          <p class="auth-inline-error" hidden id="auth-form-error" tabindex="-1"></p>
          ${buttonMarkup({ class: 'btn btn--dark btn--wide auth-submit', type: 'submit' }, `
            <span data-auth-submit-label>${text("auth.oauthPending.submit", { provider: pendingLabel })}</span>
            <span class="auth-submit__spinner" aria-hidden="true"></span>
          `)}
          ${buttonMarkup({ class: 'auth-oauth-pending__other', type: 'button', 'data-oauth-other': '' }, text("auth.oauthPending.other"))}
        </form>
        <p class="visually-hidden" role="status" data-auth-progress></p>` : `
        <form id="${registering ? "register-form" : "email-login-form"}" class="auth-form"${registering ? " novalidate" : ""} ${attr("aria-label", registering ? "auth.register.form" : "auth.login.form")}>
          ${registering
        ? `<label class="auth-field"><span class="auth-field__label">${text("auth.fields.fullName")} <span class="auth-required" aria-hidden="true">*</span></span>
            <span class="auth-input"><span class="auth-field-icon" aria-hidden="true">${icon("user", 19)}</span>
              ${inputMarkup({ name: 'name', autocomplete: 'name', minlength: 2, maxlength: 50, required: true, placeholder: message('auth.fields.namePlaceholder') })}</span></label>`
        : ""
      }
          <label class="auth-field"><span class="auth-field__label">${text("auth.fields.email")} <span class="auth-required" aria-hidden="true">*</span></span>
            <span class="auth-input"><span class="auth-field-icon" aria-hidden="true">${icon("mail", 19)}</span>
              ${inputMarkup({ name: 'email', type: 'email', autocomplete: registering ? 'email' : 'username', inputmode: 'email',
                maxlength: 254, autocapitalize: 'none', spellcheck: 'false', required: true, placeholder: message('auth.fields.emailPlaceholder') })}</span></label>
          ${passwordField("password", text("auth.fields.password"), registering ? "new-password" : "current-password")}
          ${registering ? passwordRules + passwordField("confirmPassword", text("auth.fields.confirmPassword"), "new-password") : `<p class="auth-recovery-link"><a href="/recover" data-link>${text("auth.recovery.link")}</a></p>`}
          ${agreements}
          <p class="auth-inline-error"${formNotice ? ' role="alert"' : " hidden"} id="auth-form-error" tabindex="-1">${formNotice}</p>
          ${registering ? `<p class="auth-recovery-link" data-existing-account hidden><a href="/login" data-link>${text("shell.pages.login")}</a> · <a href="/recover" data-link>${text("auth.recovery.link")}</a></p>` : ''}
          ${buttonMarkup({ class: 'btn btn--dark btn--wide auth-submit', type: 'submit' }, `
            <span data-auth-submit-label>${text(registering ? "auth.register.submit" : "shell.pages.login")}</span>
            <span class="auth-submit__spinner" aria-hidden="true"></span>
          `)}
        </form>
        <p class="visually-hidden" role="status" data-auth-progress></p>
        ${socialSection}
        `}
        ${registering ? `<p class="auth-switch">${text("auth.register.haveAccount")} <a href="/login" data-link>${text("shell.pages.login")}</a></p>` : `<p class="auth-switch auth-switch--signup">${text("auth.login.noAccount")} <a href="/register" data-link>${text("auth.register.switch")}</a></p>`}
        ${registering ? "" : `<p class="auth-policy-note">${text("auth.policies.prefix")} <a href="/policies/general" data-link>${text("auth.policies.general")}</a> ${text("auth.policies.conjunction")} <a href="/policies/privacy" data-link>${text("shell.footer.privacy")}</a>.</p>`}
      </div>
    </div></section>`;
  }

  function recoveryPage({ verify = false, pending, googleUnlinked = false } = {}) {
    const canVerify = pending || state.user?.provider === "email";
    const verified = Boolean(state.user?.emailVerified);
    const showForms = !verify || (canVerify && !verified);
    const canSend = pending?.canSend ?? state.providers.recoveryEmail;
    const code = fieldMarkup(text('auth.recovery.code'), inputMarkup({ name: 'code', autocomplete: 'one-time-code', inputmode: 'numeric',
      pattern: '[0-9]{8}', maxlength: 8, 'aria-describedby': 'recovery-code-hint', required: true }));
    const email = fieldMarkup(text('auth.recovery.address'), inputMarkup({ name: 'email', type: 'email', maxlength: 254,
      autocomplete: 'email', autocapitalize: 'none', spellcheck: 'false', required: true }));
    const password = (name, key) => `<div class="auth-field"><label for="recovery-${name}">${text(key)}</label><div class="auth-input">
      ${inputMarkup({ id: 'recovery-' + name, name, type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 128,
        'aria-describedby': name === 'password' ? 'recovery-password-hint' : null, required: true })}
      <button type="button" class="auth-toggle-password" data-action="toggle-password" aria-controls="recovery-${name}" ${attr("aria-label", name === 'password' ? "auth.password.showNew" : "auth.password.showConfirm")} aria-pressed="false">${icon("eye", 20)}</button>
    </div></div>`;
    return `<section class="section"><div class="container"><div class="auth-panel recovery-panel" data-recovery-flow>
      <h1 tabindex="-1">${verify ? text("auth.verify.title") : text("auth.recovery.title")}</h1>
      ${verify && !canVerify ? `<p>${text("auth.verify.signIn")}</p>` : ''}
      ${verify && verified ? `<p>${text("auth.verify.done")}</p>` : ''}
      ${googleUnlinked ? `<p role="alert">${text("auth.recovery.googleUnlinked")}</p>` : ''}
      ${showForms ? `
      ${!canSend ? `<p>${text("errors.recoveryDisabled")}</p>` : ''}
      <form id="recovery-request-form" class="auth-form" method="post">
        ${verify ? `<p>${pending ? text("auth.verify.emailHint", { email: pending.emailHint }) : text("auth.verify.destination")}</p>` : email}
        <div class="recovery-actions">
          <button class="btn btn--outline" type="submit"${canSend ? '' : ' hidden'} data-recovery-send>${text("auth.recovery.send")}</button>
          ${!verify ? `<button class="btn btn--outline" type="button" data-recovery-use-code>${text("auth.recovery.useCode")}</button>
            <button class="btn btn--outline" type="button" data-recovery-edit hidden>${text("auth.recovery.editEmail")}</button>` : ''}
          <span data-recovery-countdown aria-hidden="true" hidden></span>
        </div>
        <p class="auth-inline-error" tabindex="-1" hidden></p>
      </form>
      <p id="recovery-notice" role="status"></p>
      ${pending?.deliveryFailed ? `<p class="recovery-delivery">${text("auth.recovery.deliveryIssue")}</p>` : ''}
      <form id="recovery-confirm-form" class="auth-form" method="post"${verify ? '' : ' hidden'}>
        ${!verify ? '<input type="hidden" name="email" autocomplete="username"/>' : ''}
        ${code}
        <p id="recovery-code-hint">${text("auth.recovery.codeHint")}</p>
        ${verify ? '' : `${password("password", "auth.recovery.newPassword")}<p id="recovery-password-hint">${text("auth.password.hint")}</p>
          ${password("confirmPassword", "auth.recovery.confirmPassword")}`}
        <p class="auth-inline-error" tabindex="-1" hidden></p>
        ${buttonMarkup({ class: 'btn btn--dark', type: 'submit' }, verify ? text("auth.verify.title") : text("auth.recovery.reset"))}
      </form>` : ''}
      ${!verify && state.providers.google ? `<p><a class="btn btn--outline" href="/api/auth/google?recover=1">${text("auth.recovery.useGoogle")}</a></p>` : ''}
      ${!verify ? `<p>${text("auth.recovery.help")}</p>` : ''}
      <div class="recovery-actions">
        ${verify && state.user?.role === "admin" ? buttonLink("/admin", text("shell.nav.moderation"), "btn--outline")
          : verify && state.user ? buttonLink("/studio", text("auth.recovery.studio"), "btn--outline") : buttonLink("/login", text("shell.pages.login"), "btn--outline")}
        ${verify && !verified ? buttonLink("/recover", text("auth.recovery.link"), "btn--outline") : ''}
        <button type="button" class="btn btn--outline" data-action="support">${text("common.actions.support")}</button>
      </div>
    </div></div></section>`;
  }

  return { authPage, recoveryPage, providerOptions };
}
