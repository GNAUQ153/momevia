// Menu "Chia sẻ" ở trang chia sẻ thiệp (pages/gifts.js): đóng khi chọn một mục, bấm ra ngoài hoặc nhấn Esc.
// Mở menu này thì đóng menu khác trong cùng trang; bảng tràn mép phải màn hình thì canh theo mép phải nút.
export function mountShareMenus(root, signal) {
  const openMenus = () => [...root.querySelectorAll('.share-menu[open]')];
  root.addEventListener('toggle', event => {
    const menu = event.target;
    if (!menu.matches?.('.share-menu') || !menu.open) return;
    for (const other of openMenus()) if (other !== menu) other.open = false;
    menu.classList.remove('is-end');
    const panel = menu.querySelector('.share-menu__list').getBoundingClientRect();
    if (panel.right > globalThis.innerWidth - 8) menu.classList.add('is-end');
  }, { capture: true, signal });
  globalThis.document.addEventListener('click', event => {
    for (const menu of openMenus()) {
      if (!menu.contains(event.target) || event.target.closest('.share-menu__list :is(a, button)')) menu.open = false;
    }
  }, { signal });
  globalThis.document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    for (const menu of openMenus()) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  }, { signal });
}
