import { message, t } from '../core/i18n.js';
import { clearAuthReturn } from '../core/auth-return.js';
import { toggleColorMode } from '../core/color-mode.js';
import { icon } from '../ui/icons.js';

// Nhóm hành động shell; nhận dependency từ Application Controller.
export function createShellActions({
  api,
  toast,
  render,
  navigate,
  openSupport,
  closeModal,
  setAccountMenu,
  setMobileMenu,
  header,
  getRouteController,
  clearRouteController,
  setUser,
}) {
  let loggingOut = false;
  return [
    [['toggle-color-mode'], toggleColorMode],
    [["report-content"], async (action, element) => {
      return openSupport({ kind: element.dataset.kind, id: element.dataset.id });
    }],
    [["claim-report", "resolve-report"], async (action, element) => {
      const claim = action === "claim-report";
      const resolution = claim ? null : window.prompt(t("admin.support.prompt"));
      if (!claim && !resolution?.trim()) return;
      await api.post(`/support/admin/requests/${encodeURIComponent(element.dataset.id)}/resolve`, { action: claim ? "claim" : "resolve", resolution });
      await render();
      return;
    }],
    [["login"], async (action, element) => {
      return navigate("/login");
    }],
    [["register"], async (action, element) => {
      return navigate("/register");
    }],
    [['support-inbox'], () => {
      closeModal();
      return navigate('/support');
    }],
    [["support"], async (action, element) => {
      return openSupport(undefined, { withdrawal: element.dataset.privacyWithdrawal === "true", topic: element.dataset.supportTopic });
    }],
    [["demo-mode"], async (action, element) => {
      const demo = document.getElementById("auth-demo");
      if (demo) {
        demo.hidden = !demo.hidden;
        demo.querySelector("input")?.focus();
      }
      return;
    }],
    [["toggle-password"], async (action, element) => {
      const input = element.parentElement?.querySelector("input");
      if (!input) return;
      input.type = input.type === "password" ? "text" : "password";
      const showing = input.type === "text";
      element.innerHTML = icon(showing ? "eye-off" : "eye", 19);
      element.setAttribute("aria-pressed", String(showing));
      return;
    }],
    [["close-modal"], async (action, element) => {
      return closeModal();
    }],
    [["account-menu"], async (action, element) => {
      const menu = document.getElementById('mobile-nav');
      if (menu && !menu.hidden) setMobileMenu(header.querySelector('[data-action="toggle-menu"]'), menu, false);
      return setAccountMenu(element.getAttribute('aria-expanded') !== 'true');
    }],
    [["toggle-menu"], async (action, element) => {
      const menu = document.getElementById("mobile-nav");
      setAccountMenu(false);
      setMobileMenu(element, menu, menu.hidden);
      return;
    }],
    [["logout"], async function logout() {
      if (loggingOut) return;
      const routeController = getRouteController();
      if (routeController?.beforeLeave && !routeController.beforeLeave(logout)) return;
      loggingOut = true;
      try {
        await api.post("/auth/logout");
        // Nếu yêu cầu thất bại, trang hiện tại vẫn phải nhận thao tác và giữ bản tạm.
        if (getRouteController() === routeController) {
          routeController?.dispose?.({ leaveConfirmed: true });
          clearRouteController();
        }
        clearAuthReturn();
        setUser(null);
        toast(message("auth.logout.done"));
        navigate("/");
      } finally {
        loggingOut = false;
      }
    }],
  ];
}
