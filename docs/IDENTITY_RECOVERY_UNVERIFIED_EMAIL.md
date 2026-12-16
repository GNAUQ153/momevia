# Momevia - Khôi phục mật khẩu khi chưa xác minh email (2026-11-18)

## Phạm vi

Bản cập nhật dựa trên `Momevia_Main_Phase2B_Latest.zip`; giữ kiến trúc Modular Monolith, API và migration MySQL hiện tại (`001`–`009`). Không tạo migration mới.

## Cách hoạt động

- Với tài khoản `provider='email'`, `/api/auth/recover/request` phát mã 8 chữ số gửi đến địa chỉ email đã đăng ký kể cả khi `emailVerifiedAt` đang rỗng. API vẫn phản hồi chung `202` để không tiết lộ địa chỉ email có tài khoản hay không.
- `/api/auth/recover/confirm`: kiểm tra mã đúng mục đích, còn hạn, chưa dùng, thuộc tài khoản, sau đó băm mật khẩu mới bằng `scrypt`; tăng `credentialVersion`, xóa mã reset và đặt `emailVerifiedAt` nếu trước đó chưa xác minh. Việc nhập mã email hợp lệ được xem là chứng minh quyền sở hữu chính địa chỉ đó.
- Hạn mã 15 phút; giới hạn gửi lại 60 giây; khi nhập sai 5 lần thì vô hiệu hóa mã. Đăng nhập OAuth không được chuyển thành đăng nhập mật khẩu bằng cơ chế này.
- Các session cũ không còn hợp lệ do `credentialVersion` tăng. Thiệp và bản nháp vẫn nằm trong tài khoản cũ.
- Cấu hình [Gmail SMTP](SUPPORT_INBOX.md#gmail-smtp) hoặc đặt `RECOVERY_MAIL_URL` và `RECOVERY_MAIL_TOKEN` cho HTTPS mail relay. Nếu cả hai đều tắt, đặt lại mật khẩu trả lỗi `503`. Kiểm tra thư đến trước khi triển khai production.

## Kiểm thử trước khi commit/push

```bash
node --test tests/unit/identity-recovery-unverified.test.mjs
npm ci
npm run build && npm run check && npm test
npm run test:architecture && npm run test:canvas:mysql
npm run package && npm run verify:package
npm run db:ping && npm run db:verify
```

Tiếp tục QA thủ công:

1. Với email chưa xác minh: đăng ký → tạo quà/nháp → yêu cầu mã reset → nhập mã đúng → kiểm tra `emailVerified=true`, đăng nhập mật khẩu mới, session cũ không còn hiệu lực và nội dung vẫn thuộc chủ tài khoản.
2. Kiểm tra mã hết hạn, mã đã dùng, nhập sai liên tiếp, rate limiting và email không tồn tại (phản hồi thống nhất).
3. Kiểm thử trên **MySQL thật và mail relay test**. Test với dữ liệu không chứa thông tin cá nhân thật.
4. Sau push lên `main`, kiểm tra các job GitHub Actions và README Auto Sync.
