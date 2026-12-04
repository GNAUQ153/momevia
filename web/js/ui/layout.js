import { escapeHtml as e } from "../core/api.js";
import { icon } from "../ui/icons.js";
import { attr, localeControl, text } from "../core/i18n.js";

const EXPLORE_OCCASIONS = [
  { theme: 'wedding', iconName: 'heart' },
  { theme: 'birthday', iconName: 'gift' },
  { theme: 'graduation', iconName: 'star' },
  { theme: 'meetup', iconName: 'calendar' },
  { theme: 'christmas', iconName: 'sparkles' },
];
const OCCASION_FILTER = EXPLORE_OCCASIONS.map(({ theme }) => theme).join(',');

function exploreMenu(id) {
  return `<div class="nav-explore" data-nav-explore>
    <button type="button" class="nav-explore__trigger" aria-expanded="false" aria-controls="${id}">
      ${text('shell.nav.explore')}${icon('chevron-down', 14)}
    </button>
    <div class="nav-explore__menu" id="${id}" inert>
      <div class="nav-explore__body">
        <div class="nav-explore__categories">
          <a class="nav-explore__heading" href="/explore?style=${OCCASION_FILTER}" data-link>
            ${text('shell.nav.exploreMenu.occasion')}${icon('arrow-up-right', 14)}
          </a>
          <ul class="nav-explore__occasions" role="list">
            ${EXPLORE_OCCASIONS.map(({ theme, iconName }) => `<li><a href="/explore?style=${theme}" data-link>
              ${icon(iconName, 19)}<span>${text(`cardStudio.theme.${theme}`)}</span>
            </a></li>`).join('')}
          </ul>
          <div class="nav-explore__shortcuts">
            <a href="/explore" data-link>${text('shell.nav.exploreMenu.all')}${icon('arrow', 15)}</a>
            <a href="/explore?style=vintage,y2k" data-link>${text('shell.nav.exploreMenu.style')}${icon('arrow', 15)}</a>
          </div>
        </div>
        <figure class="nav-explore__sample">
          <div class="nav-explore__sample-art">
            <div class="nav-explore__invite">
              <span class="nav-explore__invite-kicker">${text('shell.nav.exploreMenu.sampleKicker')}</span>
              <strong>${text('shell.nav.exploreMenu.sampleTitle')}</strong>
              <span class="nav-explore__invite-detail">${text('shell.nav.exploreMenu.sampleDetails')}</span>
            </div>
            <img class="nav-explore__flower" src="/assets/card-studio/flower-bloom/burgundy-rose.webp" alt="" width="132" height="132" loading="lazy" decoding="async" />
          </div>
          <figcaption>${text('shell.nav.exploreMenu.sampleCaption')}</figcaption>
        </figure>
      </div>
    </div>
  </div>`;
}

function bindExploreMenus(root) {
  const menus = root.querySelectorAll?.('[data-nav-explore]');
  if (!menus?.length) return;
  const controller = new AbortController();
  const { signal } = controller;
  for (const wrapper of menus) {
    const trigger = wrapper.querySelector('.nav-explore__trigger');
    const menu = wrapper.querySelector('.nav-explore__menu');
    const setOpen = open => {
      menu.inert = !open;
      wrapper.toggleAttribute('data-open', open);
      trigger.setAttribute('aria-expanded', String(open));
    };
    trigger.addEventListener('click', () => setOpen(menu.inert));
    wrapper.addEventListener('focusout', event => {
      if (event.relatedTarget && !wrapper.contains(event.relatedTarget)) setOpen(false);
    });
    wrapper.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || menu.inert) return;
      event.stopPropagation();
      trigger.focus({ preventScroll: true });
      setOpen(false);
    });
    menu.addEventListener('click', event => {
      if (event.target.closest('a')) {
        trigger.focus({ preventScroll: true });
        setOpen(false);
      }
    });
    root.ownerDocument.addEventListener('pointerdown', event => {
      if (!wrapper.contains(event.target) && !menu.inert) setOpen(false);
    }, { signal });
  }
  return () => controller.abort();
}

export function createLayout({ state, header, footer }) {
  let headerKey;
  let disconnectExploreMenus;
  let footerRendered = false;

  function activeLink(path, label) {
    const active = location.pathname === path;
    return `<a href="${path}" data-link class="${active ? "is-active" : ""}" ${active ? 'aria-current="page"' : ""}>${label}</a>`;
  }

  function refreshNav() {
    const signedIn = Boolean(state.user);
    const homeLink = activeLink("/", text("shell.nav.home"));
    const aboutLink = activeLink("/about", text("shell.nav.about"));
    const desktopLinks = [homeLink, exploreMenu('nav-explore-menu'), aboutLink];
    const mobileLinks = [homeLink, exploreMenu('mobile-explore-menu'), aboutLink];
    const studioActive = location.pathname === "/studio";
    const nextHeaderKey = JSON.stringify([
      location.pathname, state.user?.name, state.user?.role, signedIn,
    ]);
    if (headerKey !== nextHeaderKey) {
      disconnectExploreMenus?.();
      header.innerHTML = `
      <div class="festival-lights" aria-hidden="true"></div>
      <div class="container wrap nav-inner">
        <a class="skip-link" href="#main">${text("shell.skip")}</a>
        <a class="brand" href="/" data-link ${attr("aria-label", "shell.nav.homeLabel")}>
          <img class="brand-mark" src="/assets/momevia-mark.webp" alt="" width="50" height="50" loading="lazy" />
          <span class="brand-name">momevia<span class="brand-period">.</span></span>
        </a>
        <nav class="nav-links" ${attr("aria-label", "shell.nav.main")}>${desktopLinks.join("")}</nav>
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
      ${
        signedIn
          ? `<div class="account-menu" id="account-menu" hidden>
        <div class="account-menu__meta"><strong>${e(state.user.name)}</strong><span>${text(state.user.role === "creator" ? "common.roles.creator" : state.user.role === "admin" ? "common.roles.admin" : "common.roles.sender")}</span></div>
        <a href="/studio" data-link>${icon("layers", 16)} ${text("shell.nav.myGifts")}</a>
        <a href="/account-sessions" data-link>${icon("shield", 16)} ${text("shell.pages.accountSessions")}</a>
        ${state.user.role === "admin" ? `<a href="/admin" data-link>${icon("shield", 16)} ${text("shell.nav.moderation")}</a><a href="/admin/payments" data-link>${icon("shield", 16)} ${text("shell.pages.adminPayments")}</a>` : ""}
        <a href="/privacy-center" data-link>${icon("shield", 16)} ${text("privacyCenter.title")}</a>
        <button type="button" data-action="logout">${icon("log-out", 16)} ${text("shell.nav.signOut")}</button>
      </div>`
          : ""
      }
      <nav class="mobile-nav" id="mobile-nav" hidden ${attr("aria-label", "shell.nav.main")}>
        ${mobileLinks.join("")}
        ${signedIn ? `<a href="/studio" data-link>${text("shell.nav.studio")}</a><a href="/privacy-center" data-link>${text("privacyCenter.title")}</a>` : `<a href="/login" data-link>${text("shell.pages.login")}</a>`}
        ${signedIn ? `<a href="/account-sessions" data-link>${text("shell.pages.accountSessions")}</a>` : ""}
        ${state.user?.role === 'admin' ? `<a href="/admin" data-link>${text("shell.nav.moderation")}</a><a href="/admin/payments" data-link>${text("shell.pages.adminPayments")}</a>` : ''}
      </nav>
    `;
      headerKey = nextHeaderKey;
      disconnectExploreMenus = bindExploreMenus(header);
    }
    if (footerRendered) return;
    footer.innerHTML = `
      <div class="container wrap">
      <div class="footer-grid">
        <div class="footer-about"><div class="footer-logo">momevia<span>.</span></div>
        <p>${text("shell.footer.pitch")}</p></div>
        <div class="footer-column"><h3>${text("shell.footer.discover")}</h3><a href="/explore" data-link>${text("shell.footer.library")}</a><a href="/design/new" data-link>${text("studio.space.hero.create")}</a></div>
        <div class="footer-column"><h3>${text("shell.footer.information")}</h3><a href="/about" data-link>${text("shell.nav.about")}</a><button class="footer-contact" data-action="support">${text("common.actions.support")}</button></div>
        <div class="footer-column"><h3>${text("shell.footer.policies")}</h3><a href="/policies/general" data-link>${text("shell.footer.general")}</a><a href="/policies/payment" data-link>${text("shell.footer.payments")}</a><a href="/policies/privacy" data-link>${text("shell.footer.privacy")}</a><a href="/policies/content" data-link>${text("shell.footer.content")}</a></div>
      </div>
      <div class="footer-bottom"><span>${text("shell.footer.copyright")}</span></div>
      </div>
    `;
    footerRendered = true;
  }

  function mountEditorHeader(brandSlot, signal) {
    const nav = header.querySelector('.nav-inner');
    const identity = nav.querySelectorAll(':scope > :is(.skip-link, .brand)');
    const wasHidden = header.hidden;
    brandSlot.append(...identity);
    header.hidden = true;
    signal.addEventListener('abort', () => {
      nav.prepend(...identity);
      header.hidden = wasHidden;
    }, { once: true });
  }

  return { activeLink, refreshNav, mountEditorHeader };
}
