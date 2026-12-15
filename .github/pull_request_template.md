## Thay đổi

<!-- Người dùng hoặc Admin sẽ thấy gì khác? -->

## Triển khai

- [ ] Có sửa máy chủ (`src/`, `web/js/shared/`, `database/`): cần deploy Railway trước Hostinger
- [ ] Có migration mới: cần chạy `npm run db:migrate` trên production

## Kiểm tra trước khi merge

- [ ] Đã thêm mục vào đầu `CHANGELOG.md` (`## Unreleased - <tên thay đổi> (YYYY-MM-DD)`). Nếu thật sự không cần, gắn nhãn `skip-changelog`.
- [ ] `npm run build`, `npm test`, `npm run test:architecture`, `npm run test:browser` đều đạt
