export async function confirmGiftAccess(page, { send = 'link', read = 'link' } = {}) {
  const dialog = page.getByRole('dialog', { name: 'Quyền truy cập', exact: true });
  await dialog.getByRole('combobox', { name: /^Gửi hồi đáp/ }).selectOption(send);
  if (send !== 'disabled') await dialog.getByRole('combobox', { name: 'Đọc hồi đáp', exact: true }).selectOption(read);
  await dialog.getByRole('button', { name: 'Xuất bản và lấy link' }).click();
}
