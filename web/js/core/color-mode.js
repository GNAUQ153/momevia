const storageKey = 'momevia-color-mode';
let userMode;

export function isDarkMode() {
  return globalThis.document?.documentElement?.dataset?.colorMode === 'dark';
}

// Mùa Tết (data-tet-home, xem shared/marketing/tet-theme.js) chế độ tối dùng nền sơn mài thay cho tím.
function themeColor(mode) {
  if (mode !== 'dark') return '#fff8f7';
  return document.documentElement.hasAttribute('data-tet-home') ? '#1a0f11' : '#181124';
}

function applyMode(mode) {
  document.documentElement.dataset.colorMode = mode;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor(mode));
  document.querySelector('[data-action="toggle-color-mode"]')?.setAttribute('aria-pressed', String(mode === 'dark'));
}

export function mountColorMode() {
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'light' || saved === 'dark') userMode = saved;
  } catch { /* Trình duyệt có thể chặn lưu trữ. */ }
  applyMode(userMode ?? (system.matches ? 'dark' : 'light'));
  system.addEventListener('change', event => {
    if (!userMode) applyMode(event.matches ? 'dark' : 'light');
  });
  // Cờ Tết bật sau khi trang mở và tự tắt qua nửa đêm 21/2: cập nhật lại màu thanh trình duyệt theo cờ.
  new MutationObserver(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor(document.documentElement.dataset.colorMode));
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tet-home'] });
}

export function toggleColorMode() {
  userMode = isDarkMode() ? 'light' : 'dark';
  applyMode(userMode);
  try {
    localStorage.setItem(storageKey, userMode);
  } catch { /* Vẫn áp dụng cho phiên hiện tại. */ }
}
