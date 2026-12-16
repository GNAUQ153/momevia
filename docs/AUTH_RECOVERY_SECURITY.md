# Xác minh email và quản lý mật khẩu

## Hợp đồng xác thực

`AUTH_REQUIRE_EMAIL_VERIFICATION` mặc định là `false`. Khi bật, đăng ký email công khai lưu `emailVerificationRequired`, tài khoản và consent cùng lần ghi. Tài khoản email cũ thiếu cờ vẫn dùng phiên hiện có và có thể xác minh trong Studio. Google, Zalo và provision QA dùng các luồng riêng. `emailVerifiedAt` được ghi khi có bằng chứng OTP.

| API | Kết quả |
| --- | --- |
| `POST /api/auth/register`, `POST /api/auth/login` | Trả `201` hoặc `200` cùng `user` và cookie phiên đối với tài khoản đủ điều kiện. Tài khoản chờ trả `202 verification_required`, `emailHint` đã che, trạng thái mã và cookie `email_verification` HttpOnly. |
| `GET /api/auth/verify-email/pending` | Đọc trạng thái chờ hiện hành hoặc trả `pending: null`. Ngữ cảnh 15 phút liên kết với tài khoản và phiên bản credential. |
| `POST /api/auth/verify-email/pending/request`, `POST /api/auth/verify-email/pending/confirm` | Đối chiếu `context` với cookie. Confirm thành công cấp phiên ứng dụng. Tab cũ có thể nhận `403` hoặc `422` khi trạng thái đã đổi. |
| `POST /api/auth/verify-email/{request,confirm}` | Xác minh tự nguyện cho tài khoản email đang có phiên. |
| `POST /api/auth/recover/request` | Trả cùng `202 { ok: true }` cho email hợp lệ có hoặc không có tài khoản. |
| `POST /api/auth/recover/confirm` | Đặt mật khẩu, xác minh email, tăng credential version, xóa challenge và cấp phiên mới sau khi ghi thành công. |

Mỗi mục đích `verify` và `reset` có mã 8 chữ số, thời hạn 15 phút, cooldown 60 giây và tối đa 5 lần sai. JSON và MySQL đọc được challenge cũ trong cùng thời hạn. Mã được giữ khi phản hồi relay lỗi hoặc timeout vì relay có thể đã nhận thư. Khi cần gửi lại, mã mới thay thế mã cũ của đúng mục đích. Mã còn hiệu lực vẫn xác nhận được khi kênh gửi đang tắt. Đổi mật khẩu khi đang đăng nhập xóa challenge, vô hiệu hóa phiên cũ và yêu cầu đăng nhập lại.

## Danh sách mật khẩu và HIBP

Kiểm tra cả ba thao tác chọn mật khẩu mới gồm đăng ký email công khai, đổi mật khẩu và đặt lại. Danh sách cục bộ so khớp toàn bộ mật khẩu sau NFC và chuyển chữ thường, giữ nguyên khoảng trắng. Tra cứu HIBP và scrypt dùng chuỗi gốc. HIBP nhận tiền tố SHA-1 dài 5 ký tự qua HTTPS với padding. Server chỉ chặn khi đuôi khớp và số lần xuất hiện dương. Quá 1,5 giây hoặc khi dịch vụ trả lỗi, server cho phép mật khẩu đạt danh sách cục bộ. Với `NODE_ENV=test` hoặc `PASSWORD_BREACH_LOOKUP=false`, server chỉ dùng danh sách cục bộ. Tra cứu và scrypt chạy ngoài transaction MySQL. [HIBP Pwned Passwords](https://haveibeenpwned.com/API/v3#PwnedPasswords)

- `src/modules/identity/password-blocklist/seclists-10k.txt` lấy từ SecLists 2025.3. SHA-256 của nguồn là `4adb3f0afb4a10cf19ebe48d8c69a46f934bbc8d77c694c210564f9583e7f4ba`. Bản quyền và giấy phép MIT nằm cạnh danh sách. [Danh sách nguồn](https://github.com/danielmiessler/SecLists/blob/2025.3/Passwords/Common-Credentials/10k-most-common.txt) · [Giấy phép](https://github.com/danielmiessler/SecLists/blob/2025.3/LICENSE)
- `momevia-vi.txt` chứa mẫu phổ biến do dự án chọn cho người dùng Việt Nam. Khi cập nhật, chọn tag upstream cụ thể, tải danh sách và giấy phép, ghi lại SHA-256 mới, rà mẫu cục bộ rồi chạy `npm run test:auth`.

## Bật tính năng và xử lý sự cố

1. Triển khai bản hỗ trợ đọc tài khoản chờ và xác nhận OTP với cờ đang tắt. Cấu hình [Gmail SMTP](SUPPORT_INBOX.md#gmail-smtp) hoặc `RECOVERY_MAIL_URL` và `RECOVERY_MAIL_TOKEN` tại backend. Relay nhận HTTPS POST với `to`, `subject`, `text` và Bearer token. Phản hồi 2xx thể hiện relay nhận yêu cầu gửi.
2. Trên staging, gửi thử thư xác minh và thư đặt lại tới hộp thư được phép, lấy mã từ thư đến và hoàn tất cả hai hành trình. Kiểm tra trạng thái khách trước khi xác minh, cookie phiên qua HTTPS và khả năng dùng lại tài khoản cũ. Cấu hình email độc lập với Google và Zalo.
3. Sau khi xác nhận thư tới hộp thư staging, bật `AUTH_REQUIRE_EMAIL_VERIFICATION=true` trên môi trường được duyệt. Khi gián đoạn, tắt cờ để dừng đưa tài khoản mới vào diện chờ. Tài khoản đã mang cờ tiếp tục xác minh hoặc đặt lại mật khẩu. Khi quay lui, dùng bản vẫn đọc hiểu cờ và hai challenge.
4. Theo dõi `Momevia auth email totals`. Mỗi tiến trình báo tổng số lỗi gửi, email được xác minh và tra cứu HIBP suy giảm theo giờ hoặc lúc đóng ứng dụng. Giữ địa chỉ email, OTP, mật khẩu, hash và tiền tố tra cứu ngoài log relay, proxy và APM.

## Nghiệm thu cục bộ

- `npm run test:auth`, `npm run test:architecture:legacy`, `npm run test:browser` và `npm run test:https`.
- `node tests/integration/auth-email-verification.mjs --browser` chạy ứng dụng thật với JSON và inbox trong bộ kiểm thử. `node tests/integration/auth-email-verification.mjs --mysql` tạo MySQL 8.4 riêng qua Docker và chạy cùng hợp đồng HTTP.
- Bộ thử tiêm mail adapter, đồng hồ và phản hồi HIBP, chỉ dùng địa chỉ `example.test`. Dùng Playwright Chromium hoặc đặt `BROWSER_CHANNEL=chrome`. Giới hạn auth áp dụng theo tiến trình như hiện tại.

Lượt QA ngày 02/12/2026 hoàn tất đăng ký, mở lại tab, xác minh, đăng nhập, đổi mật khẩu và đặt lại mật khẩu trên Chrome 157 với dữ liệu JSON và hộp thư giả. Playwright kiểm tra tiếng Việt và tiếng Anh, hai chế độ màu, 320 CSS px, phóng chữ 200%, dán mã có số 0 đầu và tương phản của trường nhập OTP. Ma trận HTTP chạy thêm trên MySQL 8.4 tách biệt.

Lượt dùng Windows Narrator 10.0.26100.8972 trên Chrome 157 đã đi qua `/recover`, xác nhận focus sang trường mã, sửa mã sai và vào Studio bằng bàn phím. Đã mở Speech Recap nhưng chưa trích được lời đọc để đối chiếu số lần thông báo. Giao thư qua relay staging và hộp thư được cấp còn chờ cấu hình.
