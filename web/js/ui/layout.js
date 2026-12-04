import { escapeHtml as e } from "../core/api.js";
import { icon } from "../ui/icons.js";
import { attr, localeControl, text } from "../core/i18n.js";

// Danh mục của menu "Khám phá mẫu": mở khi rê chuột hoặc focus bàn phím, đóng khi rời khỏi vùng menu.
const EXPLORE_MENU = [
  { id: 'all', href: '/explore', symbol: 'layers' },
  // Không chia theo loại thiệp: loại (chúc/mời) được chọn khi tạo thiết kế, bộ nào cũng dùng được cho cả hai.
  { id: 'occasion', href: '/explore?style=wedding,birthday,graduation,meetup,christmas', symbol: 'gift' },
  { id: 'style', href: '/explore?style=vintage,y2k', symbol: 'sparkles' },
];

function exploreMenu() {
  const active = location.pathname === '/explore';
  return `<div class="nav-explore" data-nav-explore>
    <a href="/explore" data-link class="nav-explore__trigger ${active ? 'is-active' : ''}" ${active ? 'aria-current="page"' : ''}
      aria-haspopup="true" aria-expanded="false" aria-controls="nav-explore-menu">${text('shell.nav.explore')}${icon('chevron-down', 14)}</a>
    <div class="nav-explore__menu" id="nav-explore-menu" hidden>
      <ul class="nav-explore__list" role="list">${EXPLORE_MENU.map(({ id, href, symbol }) => `<li>
        <a class="nav-explore__item" href="${href}" data-link>
          <span class="nav-explore__icon" aria-hidden="true">${icon(symbol, 18)}</span>
          <span class="nav-explore__text"><strong>${text(`shell.nav.exploreMenu.${id}`)}</strong><small>${text(`shell.nav.exploreMenu.${id}Hint`)}</small></span>
        </a>
      </li>`).join('')}</ul>
    </div>
  </div>`;
}

// Mở/đóng menu thả xuống: rê chuột, focus bàn phím và Escape.
function bindExploreMenu(root) {
  const wrapper = root.querySelector?.('[data-nav-explore]');
  if (!wrapper) return;
  const trigger = wrapper.querySelector('.nav-explore__trigger');
  const menu = wrapper.querySelector('.nav-explore__menu');
  let timer;
  const setOpen = open => {
    clearTimeout(timer);
    menu.hidden = !open;
    wrapper.toggleAttribute('data-open', open);
    trigger.setAttribute('aria-expanded', String(open));
  };
  // Chỉ chuột mới mở bằng rê (laptop cảm ứng vẫn dùng được); chạm tay đi thẳng tới trang Khám phá.
  wrapper.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') setOpen(true); });
  // Trễ một chút để kịp di chuột từ chữ xuống menu mà không bị đóng.
  wrapper.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') timer = setTimeout(() => setOpen(false), 160);
  });
  wrapper.addEventListener('focusin', () => setOpen(true));
  wrapper.addEventListener('focusout', event => { if (!wrapper.contains(event.relatedTarget)) setOpen(false); });
  wrapper.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || menu.hidden) return;
    event.stopPropagation();
    setOpen(false);
    trigger.focus();
  });
  menu.addEventListener('click', event => { if (event.target.closest('a')) setOpen(false); });
}

export function createLayout({ state, header, footer }) {
  let headerKey;
  let footerRendered = false;

  function activeLink(path, label) {
    const active = location.pathname === path;
    return `<a href="${path}" data-link class="${active ? "is-active" : ""}" ${active ? 'aria-current="page"' : ""}>${label}</a>`;
  }

  function refreshNav() {
    const signedIn = Boolean(state.user);
    const links = [
      activeLink("/", text("shell.nav.home")),
      activeLink("/explore", text("shell.nav.explore")),
      activeLink("/about", text("shell.nav.about")),
    ];
    // Thanh menu desktop dùng menu thả xuống; menu di động liệt kê danh mục ngay dưới "Khám phá mẫu".
    const desktopLinks = [links[0], exploreMenu(), links[2]];
    const mobileLinks = [links[0], links[1], ...EXPLORE_MENU.slice(1).map(({ id, href }) =>
      `<a class="mobile-nav__sub" href="${href}" data-link>${text(`shell.nav.exploreMenu.${id}`)}</a>`), links[2]];
    const studioActive = location.pathname === "/studio";
    const nextHeaderKey = JSON.stringify([
      location.pathname, state.user?.name, state.user?.role, signedIn,
    ]);
    if (headerKey !== nextHeaderKey) {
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
      bindExploreMenu(header);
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
