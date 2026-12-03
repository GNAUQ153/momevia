export async function confirmGiftAccess(page, { open = 'link', send = 'link', read = 'link' } = {}) {
  const dialog = page.getByRole('dialog', { name: 'Quyền truy cập', exact: true });
  await dialog.getByRole('combobox', { name: 'Mở thiệp', exact: true }).selectOption(open);
  await dialog.getByRole('combobox', { name: /^Gửi hồi đáp/ }).selectOption(send);
  await dialog.getByRole('combobox', { name: 'Đọc hồi đáp', exact: true }).selectOption(read);
  await dialog.getByRole('button', { name: 'Xuất bản và lấy link' }).click();
}
