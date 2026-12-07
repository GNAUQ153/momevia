import { escapeHtml as e } from "../core/api.js";
import { icon } from "../ui/icons.js";
import { attr, localeSelection, message, text } from "../core/i18n.js";
import { selectMarkup } from "./select.js";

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
  wedding: ['wedding', 'heart', 'cardStudio.theme.wedding'],
  birthday: ['birthday', 'gift', 'cardStudio.theme.birthday'],
  graduation: ['graduation', 'star', 'cardStudio.theme.graduation'],
  meetup: ['meetup', 'calendar', 'cardStudio.theme.meetup'],
  christmas: ['christmas', 'sparkles', 'cardStudio.theme.christmas'],
  tet: ['vintage', 'star', 'home.horizon.year.tet.name'],
  womensDay: ['wedding,vintage', 'heart', 'home.horizon.year.womensDay.name'],
  teachersDay: ['vintage', 'layers', 'home.horizon.year.teachersDay.name'],
  newYear: ['y2k,meetup', 'sparkles', 'home.horizon.year.newYear.name'],
};
const EXPLORE_GROUPS = [
  { type: 'invitation', art: 'editorial-noir', occasions: ['wedding', 'birthday', 'graduation', 'meetup', 'tet', 'christmas', 'newYear'] },
  { type: 'greeting', art: 'cherry-post', occasions: ['birthday', 'graduation', 'tet', 'womensDay', 'teachersDay', 'christmas', 'newYear'] },
];

// Trên thanh ngang (desktop) menu mở khi rê chuột nên không cần mũi tên; trong menu điện thoại vẫn giữ mũi tên mở rộng.
function exploreMenu(id, { chevron = true } = {}) {
  return `<div class="nav-explore" data-nav-explore>
    <div class="nav-explore__types" role="group" ${attr('aria-label', 'shell.nav.explore')}>
      ${EXPLORE_GROUPS.map(({ type }) => `<button type="button" class="nav-explore__trigger" data-nav-type="${type}" aria-expanded="false" aria-controls="${id}">
        ${text(`shell.nav.exploreMenu.${type}`)}${chevron ? icon('chevron-down', 14) : ''}
      </button>`).join('')}
    </div>
    <div class="nav-explore__menu" id="${id}" inert>
      <div class="nav-explore__body">
        <div class="nav-explore__categories">
          ${EXPLORE_GROUPS.map(({ type, occasions }, index) => `<div data-nav-panel="${type}" id="${id}-${type}" ${index ? 'hidden' : ''}>
            <ul class="nav-explore__occasions" role="list">
              ${occasions.map(occasion => {
                const [style, symbol, label] = EXPLORE_OCCASIONS[occasion];
                return `<li><a href="/explore?style=${style}&amp;cardType=${type}" data-link>
                  ${icon(symbol, 19)}<span>${text(label)}</span>
                </a></li>`;
              }).join('')}
            </ul>
            <div class="nav-explore__shortcuts">
              <a href="/explore?cardType=${type}" data-link>${text('shell.nav.exploreMenu.all')}${icon('arrow', 15)}</a>
              <a href="/explore?style=vintage,y2k&amp;cardType=${type}" data-link>${text('shell.nav.exploreMenu.style')}${icon('arrow', 15)}</a>
            </div>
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

async function mountExploreArt(fallback, signal) {
  const { loadAuthoredSet, renderSetPreview } = await import('../features/card-studio/preview.js');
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

function bindExploreMenus(root) {
  const menus = root.querySelectorAll?.('[data-nav-explore]');
  if (!menus?.length) return;
  const controller = new AbortController();
  const { signal } = controller;
  for (const wrapper of menus) {
    const triggers = [...wrapper.querySelectorAll('[data-nav-type]')];
    const menu = wrapper.querySelector('.nav-explore__menu');
    let activeTrigger;
    let hoverOpened = false;
    let closeTimer;
    const setOpen = trigger => {
      clearTimeout(closeTimer);
      activeTrigger = trigger;
      const mode = trigger?.dataset.navType;
      menu.inert = !mode;
      wrapper.toggleAttribute('data-open', Boolean(mode));
      for (const button of triggers) button.setAttribute('aria-expanded', String(button === trigger));
      if (!mode) return;
      for (const panel of menu.querySelectorAll('[data-nav-panel]')) panel.hidden = panel.dataset.navPanel !== mode;
      for (const art of menu.querySelectorAll('[data-nav-art]')) art.hidden = art.dataset.navArt !== mode;
      const fallback = menu.querySelector(`[data-nav-art="${mode}"][data-nav-template]`);
      if (fallback && !fallback.hasAttribute('data-nav-loading')) {
        fallback.setAttribute('data-nav-loading', '');
        void mountExploreArt(fallback, signal).catch(() => {}).finally(() => fallback.removeAttribute('data-nav-loading'));
      }
    };
    for (const trigger of triggers) {
      // Bấm (bàn phím, cảm ứng) vẫn bật/tắt. Menu vừa mở do rê chuột thì cú bấm giữ nó mở thay vì đóng lại.
      trigger.addEventListener('click', () => {
        const close = activeTrigger === trigger && !hoverOpened;
        hoverOpened = false;
        setOpen(close ? null : trigger);
      }, { signal });
    }
    // Thanh ngang trên máy có chuột: rê vào là mở, rời khỏi một chút mới đóng (để kịp di chuột xuống menu).
    if (wrapper.closest('.nav-links')) {
      for (const trigger of triggers) {
        trigger.addEventListener('pointerenter', event => {
          if (event.pointerType !== 'mouse' || activeTrigger === trigger) return clearTimeout(closeTimer);
          hoverOpened = true;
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
      if (event.key !== 'Escape' || menu.inert) return;
      event.stopPropagation();
      activeTrigger?.focus({ preventScroll: true });
      setOpen(null);
    });
    menu.addEventListener('click', event => {
      if (event.target.closest('a')) {
        activeTrigger?.focus({ preventScroll: true });
        setOpen(null);
      }
    });
    root.ownerDocument.addEventListener('pointerdown', event => {
      if (!wrapper.contains(event.target) && !menu.inert) setOpen(null);
    }, { signal });
  }
  return () => controller.abort();
}

export function createLayout({ state, header, footer }) {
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
    const createLink = `<a class="nav-create" href="/design/new" data-link aria-haspopup="dialog">${icon('pencil', 16)} ${text('shell.nav.createTemplate')}</a>`;
    const desktopLinks = [homeLink, exploreMenu('nav-explore-menu', { chevron: false }), aboutLink, createLink];
    const mobileLinks = [homeLink, exploreMenu('mobile-explore-menu'), aboutLink, createLink];
    const studioActive = location.pathname === "/studio";
    // Admin: nút nổi bật trên header mở giao diện Quản trị (Không gian của tôi vẫn ở menu tài khoản: Món quà của tôi).
    const adminActive = location.pathname === "/admin" || location.pathname.startsWith("/admin/");
    const workspaceLink = state.user?.role === "admin"
      ? `<a class="nav-studio ${adminActive ? "is-current" : ""}" href="/admin" data-link ${adminActive ? 'aria-current="page"' : ""}>${icon("shield", 17)} ${text("shell.nav.moderation")}</a>`
      : `<a class="nav-studio ${studioActive ? "is-current" : ""}" href="/studio" data-link ${studioActive ? 'aria-current="page"' : ""}>${icon("layers", 17)} ${text("shell.nav.studio")}</a>`;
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
            ${workspaceLink}
            <button type="button" class="avatar-button" data-action="account-menu" aria-controls="account-menu" aria-expanded="false" ${attr("aria-label", "shell.nav.namedAccount", { name: state.user.name })} ${attr("title", "shell.nav.account")}>${e(state.user.name.charAt(0).toUpperCase())}</button>
          `
              : ""
          }
          <button type="button" class="icon-button nav-toggle" data-action="toggle-menu" ${attr("aria-label", "shell.nav.openMenu")} aria-expanded="false" aria-controls="mobile-nav">${icon("menu", 22)}</button>
          ${signedIn ? "" : `<div class="nav-auth">
            <a class="btn btn--dark login-trigger" href="/login" data-link>${text("shell.pages.login")}</a>
            <a class="btn btn--outline" href="/register" data-link>${text("shell.pages.register")}</a>
          </div>`}
        </div>
      </div>
      ${
        signedIn
          ? `<div class="account-menu" id="account-menu" hidden>
        <div class="account-menu__meta"><strong>${e(state.user.name)}</strong><span>${text(state.user.role === "admin" ? "common.roles.admin" : "common.roles.sender")}</span></div>
        <a href="/studio" data-link>${icon("layers", 16)} ${text("shell.nav.myGifts")}</a>
        <a href="/account-sessions" data-link>${icon("shield", 16)} ${text("shell.pages.accountSessions")}</a>
        ${state.user.role === "admin" ? `<a href="/admin" data-link>${icon("shield", 16)} ${text("shell.nav.moderation")}</a>` : ""}
        <a href="/privacy-center" data-link>${icon("shield", 16)} ${text("privacyCenter.title")}</a>
        <button type="button" data-action="logout">${icon("log-out", 16)} ${text("shell.nav.signOut")}</button>
      </div>`
          : ""
      }
      <nav class="mobile-nav" id="mobile-nav" hidden ${attr("aria-label", "shell.nav.main")}>
        ${mobileLinks.join("")}
        ${signedIn
          ? `<a href="/studio" data-link>${text("shell.nav.studio")}</a><a href="/privacy-center" data-link>${text("privacyCenter.title")}</a>`
          : `<a href="/login" data-link>${text("shell.pages.login")}</a><a href="/register" data-link>${text("shell.pages.register")}</a>`}
        ${signedIn ? `<a href="/account-sessions" data-link>${text("shell.pages.accountSessions")}</a>` : ""}
        ${state.user?.role === 'admin' ? `<a href="/admin" data-link>${text("shell.nav.moderation")}</a>` : ''}
      </nav>
    `;
      headerKey = nextHeaderKey;
      disconnectExploreMenus = bindExploreMenus(header);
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
        <div class="footer-column"><h3>${text("shell.footer.information")}</h3><a href="/about" data-link>${text("shell.nav.about")}</a>${isAdmin ? "" : `<button class="footer-contact" data-action="support">${text("common.actions.support")}</button>`}</div>
        <div class="footer-column"><h3>${text("shell.footer.policies")}</h3><a href="/policies/general" data-link>${text("shell.footer.general")}</a><a href="/policies/payment" data-link>${text("shell.footer.payments")}</a><a href="/policies/privacy" data-link>${text("shell.footer.privacy")}</a><a href="/policies/content" data-link>${text("shell.footer.content")}</a></div>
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
    brandSlot.append(...identity);
    header.hidden = true;
    signal.addEventListener('abort', () => {
      nav.prepend(...identity);
      header.hidden = wasHidden;
    }, { once: true });
  }

  return { activeLink, refreshNav, mountEditorHeader };
}
