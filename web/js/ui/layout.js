import { escapeHtml as e } from "../core/api.js";
import { icon } from "../ui/icons.js";
import { attr, localeControl, text } from "../core/i18n.js";
import { explorePanel, exploreToggle } from './explore-nav.js';

export function createLayout({ state, header, footer }) {
  let headerKey;
  let footerRendered = false;

  function activeLink(path, label) {
    const active = location.pathname === path;
    return `<a href="${path}" data-link class="${active ? "is-active" : ""}" ${active ? 'aria-current="page"' : ""}>${label}</a>`;
  }

  function refreshNav() {
    const signedIn = Boolean(state.user);
    const exploreActive = location.pathname === "/explore" ||
      ["/template/", "/create/"].some(prefix => location.pathname.startsWith(prefix));
    const links = [
      activeLink("/", text("shell.nav.home")),
      activeLink("/creator", text("shell.nav.forCreators")),
      activeLink("/pricing", text("shell.pages.pricing")),
      activeLink("/about", text("shell.nav.about")),
    ];
    const studioActive =
      location.pathname === "/studio" || location.pathname === "/favorites";
    const nextHeaderKey = JSON.stringify([
      location.pathname, state.user?.name, state.user?.role, signedIn,
    ]);
    if (headerKey !== nextHeaderKey) {
      header.innerHTML = `
      <div class="festival-lights" aria-hidden="true"></div>
      <div class="container wrap nav-inner">
        <a class="skip-link" href="#main">${text("shell.skip")}</a>
        <a class="brand" href="/" data-link ${attr("aria-label", "shell.nav.homeLabel")}>
          <img class="brand-mark" src="/assets/momevia-brand-92.webp" alt="" width="50" height="50" loading="lazy" />
          <span class="brand-name">momevia<span class="brand-period">.</span></span>
        </a>
        <nav class="nav-links" ${attr("aria-label", "shell.nav.main")}>${links[0]}${exploreToggle('explore-nav-desktop', exploreActive)}${links.slice(1).join("")}</nav>
        <div class="nav-actions">
          ${localeControl()}
          ${
            signedIn
              ? `
            <a class="nav-studio ${studioActive ? "is-current" : ""}" href="/studio" data-link ${studioActive ? 'aria-current="page"' : ""}>${icon("layers", 17)} ${text("shell.nav.studio")}</a>
            <button type="button" class="avatar-button" data-action="account-menu" aria-controls="account-menu" aria-expanded="false" ${attr("aria-label", "shell.nav.namedAccount", { name: state.user.name })} ${attr("title", "shell.nav.account")}>${e(state.user.name.charAt(0).toUpperCase())}</button>
          `
              : `<a class="btn btn--dark login-trigger" href="/login" data-link>${text("shell.pages.login")}</a>`
          }
          <button type="button" class="icon-button nav-toggle" data-action="toggle-menu" ${attr("aria-label", "shell.nav.openMenu")} aria-expanded="false" aria-controls="mobile-nav">${icon("menu", 22)}</button>
        </div>
      </div>
      ${explorePanel('explore-nav-desktop')}
      ${
        signedIn
          ? `<div class="account-menu" id="account-menu" hidden>
        <div class="account-menu__meta"><strong>${e(state.user.name)}</strong><span>${text(state.user.role === "creator" ? "common.roles.creator" : state.user.role === "admin" ? "common.roles.admin" : "common.roles.sender")}</span></div>
        <a href="/studio" data-link>${icon("layers", 16)} ${text("shell.nav.myGifts")}</a>
        <a href="/favorites" data-link>${icon("heart", 16)} ${text("shell.pages.favorites")}</a>
        <a href="/account-sessions" data-link>${icon("shield", 16)} ${text("shell.pages.accountSessions")}</a>
        <a href="/creator" data-link>${icon("pencil", 16)} ${text("shell.pages.creator")}</a>
        ${state.user.role === "admin" ? `<a href="/admin" data-link>${icon("shield", 16)} ${text("shell.nav.moderation")}</a><a href="/admin/payments" data-link>${icon("shield", 16)} ${text("shell.pages.adminPayments")}</a>` : ""}
        ${state.user.role === 'admin' ? `<a href="/admin/library" data-link>${icon('layers', 16)} ${text('adminLibrary.nav')}</a>` : ''}
        <a href="/privacy-center" data-link>${icon("shield", 16)} ${text("privacyCenter.title")}</a>
        <button type="button" data-action="logout">${icon("log-out", 16)} ${text("shell.nav.signOut")}</button>
      </div>`
          : ""
      }
      <nav class="mobile-nav" id="mobile-nav" hidden ${attr("aria-label", "shell.nav.main")}>
        ${links[0]}
        <div class="explore-nav__mobile">${exploreToggle('explore-nav-mobile', exploreActive)}${explorePanel('explore-nav-mobile')}</div>
        ${links.slice(1).join("")}
        ${signedIn ? `<a href="/studio" data-link>${text("shell.nav.studio")}</a><a href="/favorites" data-link>${text("shell.pages.favorites")}</a><a href="/privacy-center" data-link>${text("privacyCenter.title")}</a>` : `<a href="/login" data-link>${text("shell.pages.login")}</a>`}
        ${signedIn ? `<a href="/account-sessions" data-link>${text("shell.pages.accountSessions")}</a>` : ""}
        ${state.user?.role === 'admin' ? `<a href="/admin" data-link>${text("shell.nav.moderation")}</a><a href="/admin/payments" data-link>${text("shell.pages.adminPayments")}</a><a href="/admin/library" data-link>${text('adminLibrary.nav')}</a>` : ''}
      </nav>
    `;
      headerKey = nextHeaderKey;
    }
    if (footerRendered) return;
    footer.innerHTML = `
      <div class="container wrap">
      <div class="footer-grid">
        <div class="footer-about"><div class="footer-logo">momevia<span>.</span></div>
        <p>${text("shell.footer.pitch")}</p></div>
        <div class="footer-column"><h3>${text("shell.footer.discover")}</h3><a href="/explore" data-link>${text("shell.footer.library")}</a><a href="/creator" data-link>${text("shell.footer.becomeCreator")}</a><a href="/pricing" data-link>${text("shell.footer.plans")}</a></div>
        <div class="footer-column"><h3>${text("shell.footer.information")}</h3><a href="/about" data-link>${text("shell.nav.about")}</a><a href="/favorites" data-link>${text("shell.pages.favorites")}</a><button class="footer-contact" data-action="support">${text("common.actions.support")}</button></div>
        <div class="footer-column"><h3>${text("shell.footer.policies")}</h3><a href="/policies/general" data-link>${text("shell.footer.general")}</a><a href="/policies/payment" data-link>${text("shell.footer.payments")}</a><a href="/policies/privacy" data-link>${text("shell.footer.privacy")}</a><a href="/policies/content" data-link>${text("shell.footer.content")}</a></div>
      </div>
      <div class="footer-bottom"><span>${text("shell.footer.copyright")}</span></div>
      </div>
    `;
    footerRendered = true;
  }

  return { activeLink, refreshNav };
}
