import { escapeHtml as e } from "../core/api.js";
import { icon } from "../ui/icons.js";
import { attr, localeSelection, message, text } from "../core/i18n.js";
import { selectMarkup } from "./select.js";
import { isDarkMode } from '../core/color-mode.js';
import { exploreUrl } from '../core/design-set-url.js';
import { footerOccasionColumn } from '../shared/marketing/occasion-markup.js';

function localeControl() {
  const selected = localeSelection();
  const options = [['vi', 'common.preferences.vietnamese'], ['en', 'common.preferences.english']].map(([locale, label]) =>
    `<option value="${locale}" ${attr('aria-label', label)}${selected === locale ? ' selected' : ''}>${locale.toUpperCase()}</option>`).join('');
  const select = selectMarkup({ class: 'app-select--compact', 'data-locale-select': true, 'aria-label': message('common.preferences.language'),
    title: message('common.preferences.language') }, options);
  // Biểu tượng quả địa cầu thay cho mũi tên: nhận ra ngay là nút đổi ngôn ngữ; vẫn là <select> gốc để dùng được bằng bàn phím.
  return `<div class="locale-control locale-control--globe">${icon('globe', 18, 'locale-control__icon')}${select}<span class="locale-error" role="status" data-locale-error></span></div>`;
}

const EXPLORE_OCCASIONS = {
  wedding: ['heart', 'cardStudio.theme.wedding'],
  birthday: ['gift', 'cardStudio.theme.birthday'],
  graduation: ['star', 'cardStudio.theme.graduation'],
  meetup: ['calendar', 'cardStudio.theme.meetup'],
  christmas: ['sparkles', 'cardStudio.theme.christmas'],
  tet: ['star', 'home.horizon.year.tet.name'],
  womensDay: ['heart', 'home.horizon.year.womensDay.name'],
  teachersDay: ['layers', 'home.horizon.year.teachersDay.name'],
  newYear: ['sparkles', 'home.horizon.year.newYear.name'],
};
const EXPLORE_GROUPS = [
  { type: 'invitation', art: 'editorial-noir', occasions: ['wedding', 'birthday', 'graduation', 'meetup', 'tet', 'christmas', 'newYear'] },
  { type: 'greeting', art: 'cherry-post', occasions: ['birthday', 'graduation', 'tet', 'womensDay', 'teachersDay', 'christmas', 'newYear'] },
];

// Tên loại thiệp mở thư viện. Menu theo dịp mở khi rê chuột hoặc qua mũi tên trên điện thoại.
function exploreMenu(id, { chevron = true, currentType } = {}) {
  return `<div class="nav-explore" data-nav-explore>
    <div class="nav-explore__types" role="group" ${attr('aria-label', 'shell.nav.explore')}>
      ${chevron ? `<span class="visually-hidden" id="${id}-occasion-label">${text('catalog.filters.occasion')}</span>` : ''}
      ${EXPLORE_GROUPS.map(({ type }) => {
        const disclosure = `data-nav-type="${type}" aria-expanded="false" aria-controls="${id}"`;
        const current = currentType === type;
        const link = `<a class="nav-explore__trigger${current ? ' is-active' : ''}" ${current ? 'aria-current="page"' : ''} id="${id}-${type}-link" href="/explore?cardType=${type}" data-link ${chevron ? '' : disclosure}>
          ${text(`shell.nav.exploreMenu.${type}`)}
        </a>`;
        return chevron ? `<div class="nav-explore__type">
          ${link}<button type="button" class="nav-explore__trigger nav-explore__chevron" ${disclosure} aria-labelledby="${id}-${type}-link ${id}-occasion-label">${icon('chevron-down', 14)}</button>
        </div>` : link;
      }).join('')}
    </div>
    <div class="nav-explore__menu" id="${id}" inert>
      <div class="nav-explore__body">
        <div class="nav-explore__categories">
          ${EXPLORE_GROUPS.map(({ type, occasions }, index) => `<div data-nav-panel="${type}" id="${id}-${type}" ${index ? 'hidden' : ''}>
            <ul class="nav-explore__occasions" role="list">
              ${occasions.map(occasion => {
                const [symbol, label] = EXPLORE_OCCASIONS[occasion];
                return `<li><a href="${e(exploreUrl({ style: occasion, cardType: type }))}" data-link>
                  ${icon(symbol, 19)}<span>${text(label)}</span>
                </a></li>`;
              }).join('')}
            </ul>
          </div>`).join('')}
        </div>
        <figure class="nav-explore__sample" aria-hidden="true">
          ${EXPLORE_GROUPS.map(({ type, art }, index) => `<img data-nav-art="${type}" data-nav-template="${art}" src="/assets/card-studio/occasion-art/${art}-open.webp" alt=""
            width="550" height="510" loading="lazy" decoding="async" ${index ? 'hidden' : ''} />`).join('')}
        </figure>
      </div>
    </div>
  </div>`;
}

async function mountExploreArt(fallback, signal, loadExplorePreview) {
  const { loadAuthoredSet, renderSetPreview } = await loadExplorePreview();
  if (signal.aborted) return;
  const set = await loadAuthoredSet(fallback.dataset.navTemplate, signal);
  if (!set || signal.aborted) return;

  const scene = fallback.ownerDocument.createElement('div');
  scene.className = 'nav-explore__scene';
  scene.dataset.navArt = fallback.dataset.navArt;
  scene.hidden = fallback.hidden;
  fallback.replaceWith(scene);
  const experience = renderSetPreview(scene, set, signal);
  experience.element.style.background = 'none';
}

function bindExploreMenus(root, loadExplorePreview) {
  const menus = root.querySelectorAll?.('[data-nav-explore]');
  if (!menus?.length) return;
  const controller = new AbortController();
  const { signal } = controller;
  for (const wrapper of menus) {
    const triggers = [...wrapper.querySelectorAll('[data-nav-type]')];
    const menu = wrapper.querySelector('.nav-explore__menu');
    let activeTrigger;
    let closeTimer;
    const setOpen = trigger => {
      clearTimeout(closeTimer);
      activeTrigger = trigger;
      const mode = trigger?.dataset.navType;
      menu.inert = !mode;
      wrapper.toggleAttribute('data-open', Boolean(mode));
      for (const item of triggers) item.setAttribute('aria-expanded', String(item === trigger));
      if (!mode) return;
      for (const panel of menu.querySelectorAll('[data-nav-panel]')) panel.hidden = panel.dataset.navPanel !== mode;
      for (const art of menu.querySelectorAll('[data-nav-art]')) art.hidden = art.dataset.navArt !== mode;
      const fallback = menu.querySelector(`[data-nav-art="${mode}"][data-nav-template]`);
      if (loadExplorePreview && fallback && !fallback.hasAttribute('data-nav-loading')) {
        fallback.setAttribute('data-nav-loading', '');
        void mountExploreArt(fallback, signal, loadExplorePreview).catch(() => {}).finally(() => fallback.removeAttribute('data-nav-loading'));
      }
    };
    // Thanh ngang trên máy có chuột: rê vào là mở, rời khỏi một chút mới đóng (để kịp di chuột xuống menu).
    if (wrapper.closest('.nav-links')) {
      for (const trigger of triggers) {
        trigger.addEventListener('pointerenter', event => {
          if (event.pointerType !== 'mouse' || activeTrigger === trigger) return clearTimeout(closeTimer);
          setOpen(trigger);
        }, { signal });
      }
      wrapper.addEventListener('pointerover', () => clearTimeout(closeTimer), { signal });
      wrapper.addEventListener('pointerleave', event => {
        if (event.pointerType !== 'mouse' || menu.inert) return;
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => {
          // Đang dùng bàn phím trong menu thì không đóng ngang (focus sẽ bị mất theo menu).
          if (!menu.contains(root.ownerDocument.activeElement)) setOpen(null);
        }, 240);
      }, { signal });
    }
    wrapper.addEventListener('focusout', event => {
      if (event.relatedTarget && !wrapper.contains(event.relatedTarget)) setOpen(null);
    });
    wrapper.addEventListener('keydown', event => {
      const trigger = event.target.closest('a[data-nav-type]');
      if (event.key === 'ArrowDown' && trigger) {
        event.preventDefault();
        setOpen(trigger);
        menu.querySelector('[data-nav-panel]:not([hidden]) a')?.focus({ preventScroll: true });
        return;
      }
      if (event.key !== 'Escape' || menu.inert) return;
      event.stopPropagation();
      activeTrigger?.focus({ preventScroll: true });
      setOpen(null);
    });
    wrapper.addEventListener('click', event => {
      const button = event.target.closest('button[data-nav-type]');
      if (button) {
        setOpen(activeTrigger === button ? null : button);
      } else if (event.target.closest('a')) {
        if (menu.contains(event.target)) activeTrigger?.focus({ preventScroll: true });
        setOpen(null);
      }
    });
    root.ownerDocument.addEventListener('pointerdown', event => {
      if (!wrapper.contains(event.target) && !menu.inert) setOpen(null);
    }, { signal });
  }
  return () => controller.abort();
}

// Kênh liên hệ chính thức của Momevia trong footer; link mạng xã hội mở tab mới.
const CONTACT_LINKS = [
  { key: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/profile.php?id=61595379474771' },
  { key: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/momevia.official' },
  { key: 'threads', label: 'Threads', href: 'https://www.threads.com/@momevia.official' },
  { key: 'gmail', label: 'momevia.official@gmail.com', href: 'mailto:momevia.official@gmail.com' },
];

function contactColumn() {
  const links = CONTACT_LINKS.map(({ key, label, href }) => key === 'gmail'
    // Email chỉ xuống dòng ở trước dấu @, không ngắt giữa chữ.
    ? `<a class="footer-social footer-social--${key}" href="${href}" ${attr('aria-label', 'shell.footer.email', { email: label })}>${icon(`brand-${key}`, 18)}<span class="footer-social__email">${label.replace('@', '<wbr>@')}</span></a>`
    : `<a class="footer-social footer-social--${key}" href="${href}" target="_blank" rel="noopener noreferrer" ${attr('aria-label', 'shell.footer.newTab', { name: label })}>${icon(`brand-${key}`, 18)}<span>${label}</span></a>`).join('');
  return `<div class="footer-column footer-column--contact"><h3>${text('shell.footer.contact')}</h3>${links}</div>`;
}

export function createLayout({ state, header, footer, loadExplorePreview }) {
  let headerKey;
  let disconnectExploreMenus;
  // Footer vẽ lại khi vai trò đổi: Admin là người xử lý hỗ trợ nên không thấy nút Liên hệ hỗ trợ.
  let footerKey;

  function activeLink(path, label) {
    const active = location.pathname === path;
    return `<a href="${path}" data-link class="${active ? "is-active" : ""}" ${active ? 'aria-current="page"' : ""}>${label}</a>`;
  }

  function refreshNav() {
    const signedIn = Boolean(state.user);
    const homeLink = activeLink("/", text("shell.nav.home"));
    const aboutLink = activeLink("/about", text("shell.nav.about"));
    const createLink = `<a class="nav-create tet-frame-button" href="/design/new" data-link aria-haspopup="dialog">${icon('pencil', 16)} ${text('shell.nav.createTemplate')}</a>`;
    const currentType = /^\/explore\/?$/.test(location.pathname) ? new URLSearchParams(location.search).get('cardType') : null;
    const desktopLinks = [homeLink, exploreMenu('nav-explore-menu', { chevron: false, currentType }), aboutLink, createLink];
    const mobileLinks = [homeLink, exploreMenu('mobile-explore-menu', { currentType }), aboutLink, createLink];
    const studioActive = location.pathname === "/studio";
    // Admin: nút nổi bật trên header mở giao diện Quản trị (menu tài khoản không lặp lại mục này; Món quà của tôi vẫn ở đó).
    const adminActive = location.pathname === "/admin" || location.pathname.startsWith("/admin/");
    const workspaceLink = state.user?.role === "admin"
      ? `<a class="nav-studio nav-admin ${adminActive ? "is-current" : ""}" href="/admin" data-link ${adminActive ? 'aria-current="page"' : ""}>${icon("shield", 17)} ${text("shell.nav.moderation")}</a>`
      : `<a class="nav-studio ${studioActive ? "is-current" : ""}" href="/studio" data-link ${studioActive ? 'aria-current="page"' : ""}>${icon("layers", 17)} ${text("shell.nav.studio")}</a>`;
    const nextHeaderKey = JSON.stringify([
      location.pathname, currentType, state.user?.name, state.user?.role, signedIn,
    ]);
    // Khu quản trị có header riêng: không menu khách hàng, không đèn lễ hội, chỉ thương hiệu,
    // lối về trang khách và các nút tài khoản. Logo cùng khung .container và cỡ như header khách. Trang thiết kế mẫu của admin vẫn dùng header này làm nguồn logo.
    const adminView = adminActive && state.user?.role === "admin";
    header.classList?.toggle("site-header--admin", adminView);
    // Khung quản trị riêng: ẩn dải thông báo, footer và nền lễ hội của trang khách (xem admin-console.css).
    // Đặt ở đây (không ở commitPage) vì lần tải đầu phiên đăng nhập về sau, header được vẽ lại khi đó.
    globalThis.document?.body?.classList?.toggle("is-admin", adminView);
    if (headerKey !== nextHeaderKey && adminView) {
      disconnectExploreMenus?.();
      disconnectExploreMenus = null;
      header.innerHTML = `
      <div class="container wrap nav-inner admin-header">
        <a class="skip-link" href="#main">${text("shell.skip")}</a>
        <a class="brand" href="/admin" data-link ${attr("aria-label", "admin.workspace.overview")}>
          <img class="brand-mark" src="/assets/momevia-mark.webp" alt="" width="50" height="50" loading="lazy" />
          <span class="brand-name">momevia<span class="brand-period">.</span></span>
        </a>
        <div class="nav-actions">
          <a class="admin-header__site" href="/" data-link>${icon("external-link", 16)} <span>${text("admin.shell.viewSite")}</span></a>
          <button type="button" class="color-mode-toggle" data-action="toggle-color-mode" aria-pressed="${isDarkMode()}"
            ${attr('aria-label', 'shell.nav.darkMode')} ${attr('title', 'shell.nav.colorMode')}>
            ${icon('moon', 19, 'mode-moon')}${icon('sun', 19, 'mode-sun')}
          </button>
          ${localeControl()}
          <button type="button" class="avatar-button" data-action="account-menu" aria-controls="account-menu" aria-expanded="false" ${attr("aria-label", "shell.nav.namedAccount", { name: state.user.name })} ${attr("title", "shell.nav.account")}>${e(state.user.name.charAt(0).toUpperCase())}</button>
        </div>
      </div>
      <div class="account-menu" id="account-menu" hidden>
        <div class="account-menu__meta"><strong>${e(state.user.name)}</strong><span>${text("common.roles.admin")}</span></div>
        <a href="/account-sessions" data-link>${icon("shield", 16)} ${text("shell.pages.accountSessions")}</a>
        <a href="/privacy-center" data-link>${icon("shield", 16)} ${text("privacyCenter.title")}</a>
        <button type="button" data-action="logout">${icon("log-out", 16)} ${text("shell.nav.signOut")}</button>
      </div>
    `;
      headerKey = nextHeaderKey;
    } else if (headerKey !== nextHeaderKey) {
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
          <button type="button" class="color-mode-toggle" data-action="toggle-color-mode" aria-pressed="${isDarkMode()}"
            ${attr('aria-label', 'shell.nav.darkMode')} ${attr('title', 'shell.nav.colorMode')}>
            ${icon('moon', 19, 'mode-moon')}${icon('sun', 19, 'mode-sun')}
          </button>
          ${localeControl()}
          ${
            signedIn
              ? `
            ${workspaceLink}
            <button type="button" class="avatar-button" data-action="account-menu" aria-controls="account-menu" aria-expanded="false" ${attr("aria-label", "shell.nav.namedAccount", { name: state.user.name })} ${attr("title", "shell.nav.account")}>${e(state.user.name.charAt(0).toUpperCase())}</button>
          `
              : ""
          }
          <button type="button" class="icon-button nav-toggle" data-action="toggle-menu" ${attr("aria-label", "shell.nav.openMenu")} aria-expanded="false" aria-controls="mobile-nav">${icon("menu", 22)}</button>
          ${signedIn ? "" : `<div class="nav-auth">
            <a class="btn btn--dark login-trigger" href="/login" data-link>${text("shell.pages.login")}</a>
          </div>`}
        </div>
      </div>
      ${
        signedIn
          ? `<div class="account-menu" id="account-menu" hidden>
        <div class="account-menu__meta"><strong>${e(state.user.name)}</strong><span>${text(state.user.role === "admin" ? "common.roles.admin" : "common.roles.sender")}</span></div>
        ${state.user.role === "admin" ? "" : `<a href="/studio" data-link>${icon("layers", 16)} ${text("shell.nav.myGifts")}</a>`}
        <a href="/account-sessions" data-link>${icon("shield", 16)} ${text("shell.pages.accountSessions")}</a>
        ${state.user.role === "admin" ? "" : `<a href="/support" data-link>${icon("message-circle", 16)} ${text("support.inbox")}</a>`}
        <a href="/privacy-center" data-link>${icon("shield", 16)} ${text("privacyCenter.title")}</a>
        <button type="button" data-action="logout">${icon("log-out", 16)} ${text("shell.nav.signOut")}</button>
      </div>`
          : ""
      }
      <nav class="mobile-nav" id="mobile-nav" hidden ${attr("aria-label", "shell.nav.main")}>
        ${mobileLinks.join("")}
        ${signedIn && state.user.role !== "admin" ? `<a href="/studio" data-link>${text("shell.nav.studio")}</a>` : ''}
        ${signedIn ? `<a href="/privacy-center" data-link>${text("privacyCenter.title")}</a>` : ''}
        ${signedIn ? `<a href="/account-sessions" data-link>${text("shell.pages.accountSessions")}</a>` : ""}
        ${signedIn && state.user.role !== "admin" ? `<a href="/support" data-link>${text("support.inbox")}</a>` : ""}
        ${state.user?.role === 'admin' ? `<a href="/admin" data-link>${text("shell.nav.moderation")}</a>` : ''}
      </nav>
    `;
      headerKey = nextHeaderKey;
      disconnectExploreMenus = bindExploreMenus(header, loadExplorePreview);
    }
    const isAdmin = state.user?.role === 'admin';
    // Nút tai nghe nổi ở góc màn hình cũng mở Liên hệ hỗ trợ: ẩn với Admin.
    globalThis.document?.querySelector('.floating-tool--support')?.toggleAttribute('hidden', isAdmin);
    const nextFooterKey = isAdmin ? 'admin' : 'user';
    if (footerKey === nextFooterKey) return;
    footer.innerHTML = `
      <div class="container wrap">
      <div class="footer-grid">
        <div class="footer-about"><div class="footer-logo">momevia<span>.</span></div>
        <p>${text("shell.footer.pitch")}</p></div>
        <div class="footer-column"><h3>${text("shell.footer.discover")}</h3><a href="/explore" data-link>${text("shell.footer.library")}</a><a href="/design/new" data-link>${text("studio.space.hero.create")}</a></div>
        ${footerOccasionColumn(text)}
        <div class="footer-column"><h3>${text("shell.footer.information")}</h3><a href="/about" data-link>${text("shell.nav.about")}</a>${isAdmin ? "" : `<button class="footer-contact" data-action="support">${text("common.actions.support")}</button>`}</div>
        <div class="footer-column"><h3>${text("shell.footer.policies")}</h3><a href="/policies/general" data-link>${text("shell.footer.general")}</a><a href="/policies/payment" data-link>${text("shell.footer.payments")}</a><a href="/policies/privacy" data-link>${text("shell.footer.privacy")}</a><a href="/policies/content" data-link>${text("shell.footer.content")}</a></div>
        ${contactColumn()}
      </div>
      <div class="footer-bottom"><span>${text("shell.footer.copyright")}</span></div>
      </div>
    `;
    footerKey = nextFooterKey;
  }

  function mountEditorHeader(brandSlot, signal) {
    const nav = header.querySelector('.nav-inner');
    const identity = nav.querySelectorAll(':scope > :is(.skip-link, .brand)');
    const wasHidden = header.hidden;
    const themeButton = nav.querySelector('.color-mode-toggle');
    brandSlot.append(...identity, themeButton);
    header.hidden = true;
    signal.addEventListener('abort', () => {
      nav.prepend(...identity);
      nav.querySelector('.nav-actions').prepend(themeButton);
      header.hidden = wasHidden;
    }, { once: true });
  }

  return { activeLink, refreshNav, mountEditorHeader };
}
