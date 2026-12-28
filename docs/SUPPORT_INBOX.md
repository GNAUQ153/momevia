# Vận hành hộp thư hỗ trợ

## Chế độ thủ công và số điện thoại

Mặc định, hệ thống không tự gửi thư khi tạo đơn, kể cả khi đã cấu hình Gmail hoặc Resend. Cài đặt này độc lập với thư do Admin chủ động gửi, OTP tra cứu của khách, xác minh tài khoản và đặt lại mật khẩu. Khi trả lời cho tài khoản đã đăng nhập, lựa chọn mặc định là chỉ gửi vào hộp thư trên web.

Người gửi có thể để trống số điện thoại. Nếu nhập, dùng 8–15 chữ số, có thể bắt đầu bằng dấu +. Hệ thống giữ số 0 đầu và bỏ ký tự phân cách khi lưu. Trong **Quản trị → Hỗ trợ → Xem yêu cầu**, nhấn số điện thoại để gọi hoặc nhấn email để mở ứng dụng thư. Số điện thoại không được đưa vào danh sách, nhật ký thao tác, thư tự động hoặc dùng làm mã tra cứu.

1. Trên MySQL, sao lưu rồi chạy `npm run db:migrate` đến `048_support_phone_settings` trước khi đưa giao diện mới lên. Các đơn cũ không cần bổ sung số điện thoại. JSON lưu thiết lập trong tệp riêng cạnh dữ liệu hỗ trợ.
2. Mở **Quản trị → Hỗ trợ → Thiết lập email hỗ trợ**. Xem kênh gửi và hướng dẫn trong **Cách thiết lập kênh gửi**. Khóa và mật khẩu chỉ cấu hình trên máy chủ. Trạng thái đã cấu hình chưa đảm bảo nhà cung cấp sẽ nhận thư.
3. Khi sẵn sàng, đánh dấu **Tự động gửi email xác nhận khi có đơn mới**, chọn **Lưu thiết lập**. Kiểm tra bằng đơn mới với hộp thư bạn quản lý. Bỏ chọn và lưu để tắt. Không có tác vụ gửi bù cho đơn cũ.

## Dữ liệu cũ

Khách có thể tạo đơn ngay cả khi chưa bật gửi thư, không có bước OTP khi gửi. OTP chỉ áp dụng cho việc tra cứu đơn khách. Email đã xác minh của tài khoản được tự điền và khóa. Khách cần lưu mã yêu cầu và dùng đúng địa chỉ email có thể truy cập.

Biểu mẫu hỗ trợ cho phép gửi thêm một ảnh tĩnh JPG, PNG hoặc WebP tối đa 2 MB và 16 triệu điểm ảnh. Ảnh được mã hóa lại để bỏ siêu dữ liệu. Chủ đề thanh toán có thêm mã đơn hàng. Chủ đề tạo và chia sẻ quà, báo lỗi và bản quyền có thêm đường dẫn thiệp, chỉ lưu đường dẫn công khai `/g/…` và loại bỏ tham số lời mời. Các trường này là tùy chọn, chỉ hiển thị trong chi tiết đơn cho người có quyền và không tự đính vào email.

Migration `045_support_messages` chỉ thêm bảng hội thoại và đánh dấu phiên bản. Giữ nguyên mã đơn, trạng thái, người phụ trách, nội dung cũ và `resolution`. Không chạy tác vụ gửi bù. Ghi chú và kết quả xử lý cũ chỉ hiển thị cho Admin. Nếu cần thông báo cho người gửi về đơn đã đóng, Admin mở lại đơn, kiểm tra nội dung rồi viết phản hồi mới.

Đơn tài khoản truy cập theo ID người dùng, kể cả ID lưu trong `legacy_user_id`. Không gộp đơn theo email. Đơn khách yêu cầu mã đơn đã lưu và đúng email liên hệ, sau đó xác minh bằng mã 8 chữ số. Nếu mất mã hoặc không còn truy cập email, người gửi cần liên hệ lại. Không cung cấp nội dung đơn cũ chỉ dựa trên tên hoặc địa chỉ email.

## Xác nhận địa chỉ liên hệ

Ứng dụng hiển thị email trước khi tạo đơn. Chọn sửa hoặc nhấn Esc sẽ quay lại biểu mẫu, giữ nguyên nội dung và ảnh. Nếu chưa bật gửi thư, người dùng phải chọn lưu đơn không gửi email mới tiếp tục được trên giao diện. Nếu dịch vụ thư gặp lỗi sau khi đơn đã lưu, giao diện vẫn hiển thị mã và báo tình trạng gửi thư. Không tạo lại đơn để thử gửi thư.

Đồng ý dùng địa chỉ khác chỉ áp dụng cho đơn đó. Thao tác này không xác minh quyền sở hữu email, không đổi email tài khoản, không cho phép đọc đơn bằng email khác và không cấp quyền nhận toàn bộ nội dung thư. Migration `047_support_contact_confirmation` lưu cờ này vào MySQL, mặc định tắt với đơn cũ. Trước khi chạy migration, đơn mới có thể nhận thư xác nhận nhưng lựa chọn địa chỉ khác chưa được lưu cho các phản hồi tiếp theo.

## Gmail SMTP

Gmail có thể gửi thư xác nhận đơn, thông báo phản hồi, OTP khách, xác minh tài khoản và đặt lại mật khẩu. Không cần cấu hình đăng nhập Google, Resend hay máy chủ relay riêng để dùng Gmail. Chính sách bắt buộc xác minh khi đăng ký vẫn do `AUTH_REQUIRE_EMAIL_VERIFICATION` quyết định.

1. Dùng một tài khoản Gmail dành riêng cho Momevia. Bật [Xác minh 2 bước](https://myaccount.google.com/signinoptions/two-step-verification), sau đó tạo [Mật khẩu ứng dụng](https://myaccount.google.com/apppasswords) tên Momevia. Nếu không thấy tùy chọn, kiểm tra [điều kiện của Google](https://support.google.com/accounts/answer/185833?hl=vi).
2. Tại thư mục dự án, chạy `npm run mail:setup` trong terminal riêng. Nhập địa chỉ gửi và mật khẩu ứng dụng 16 ký tự. Mật khẩu được ẩn khi nhập. Lệnh xác thực với Google trước khi lưu hai biến `GMAIL_SMTP_USER` và `GMAIL_APP_PASSWORD` vào `.env`. Không nhập mật khẩu đăng nhập Google. Không gửi khóa qua chat, không đưa vào dòng lệnh hoặc Git. Tệp `.env` chứa bí mật dạng văn bản, chỉ cấp quyền đọc cho người vận hành.
3. Khởi động lại backend và chạy `npm run mail:check` để kiểm tra kết nối, TLS và đăng nhập. Lệnh không gửi thư. Kiểm tra `/api/support/contact-options` có `emailEnabled: true` và `/api/auth/providers` có `recoveryEmail: true`. Hai cờ cho biết ứng dụng đã chọn được kênh gửi. Để kiểm tra thư đến, tạo một yêu cầu bằng địa chỉ thử nghiệm bạn quản lý.
4. Momevia dùng [smtp.gmail.com cổng 465 qua TLS](https://developers.google.com/workspace/gmail/imap/imap-smtp). Trên máy chủ, đặt hai biến Gmail trong phần quản lý bí mật. [Railway giới hạn SMTP cho gói Pro trở lên](https://docs.railway.com/networking/outbound-networking). Nếu môi trường chặn SMTP, dùng dịch vụ HTTPS tương ứng từng kênh.

Mỗi kênh ưu tiên dịch vụ riêng khi có URL hoặc token. Để dùng Gmail cho cả hai, để trống `SUPPORT_MAIL_URL`, `SUPPORT_MAIL_TOKEN`, `RECOVERY_MAIL_URL` và `RECOVERY_MAIL_TOKEN`. Ứng dụng không tự chuyển sang Gmail khi relay gặp lỗi để tránh gửi trùng. Khi đổi mật khẩu Google hoặc thu hồi mật khẩu ứng dụng, tạo lại mật khẩu ứng dụng và chạy lại lệnh thiết lập.

## Relay Gmail trên Hostinger cho email tài khoản

Railway gói Hobby chặn SMTP nên backend không gửi thẳng tới Gmail được. Email tài khoản (mã xác minh, mã đặt lại mật khẩu) đi qua `mail-relay.php` trên Hostinger: backend POST JSON `to`, `subject`, `text` kèm Bearer token tới relay, relay gửi tiếp qua `smtp.gmail.com` cổng 465 (TLS). Không cần sửa backend, chỉ dùng hai biến `RECOVERY_MAIL_URL` và `RECOVERY_MAIL_TOKEN` sẵn có.

1. Tạo mật khẩu ứng dụng cho Gmail dành riêng cho Momevia như bước 1 ở mục Gmail SMTP.
2. Tạo token ngẫu nhiên trên máy của bạn: `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Token gồm 32–128 ký tự chữ, số, `-` hoặc `_`.
3. Trong File Manager của Hostinger, tạo `momevia-mail-private.php` ở thư mục chứa `public_html` (cùng chỗ với `momevia-relay-private.php`, không đặt trong `public_html`). Đây là tệp riêng, không sửa tệp cấu hình relay API:

```php
<?php
return [
    'token' => '<token ở bước 2>',
    'gmail_user' => '<địa chỉ Gmail gửi>',
    'gmail_app_password' => '<mật khẩu ứng dụng 16 ký tự>',
];
```

4. Upload gói Hostinger có `mail-relay.php` và `.htaccess` mới. Kiểm tra `GET https://momevia.io.vn/mail-relay.php`: trả 405 là relay đã đọc được cấu hình, 503 là tệp riêng chưa có hoặc sai định dạng.
5. Trên Railway, đặt `RECOVERY_MAIL_URL=https://momevia.io.vn/mail-relay.php` và `RECOVERY_MAIL_TOKEN` bằng token ở bước 2, để trống `GMAIL_SMTP_USER` và `GMAIL_APP_PASSWORD`. Sau khi Railway khởi động lại, `/api/auth/providers` có `recoveryEmail: true`. Thử "Quên mật khẩu" bằng một hộp thư bạn quản lý để xác nhận thư đến.

Relay trả 204 khi Gmail nhận thư, 401 khi sai token, 400 khi nội dung không hợp lệ, 429 khi vượt 8 thư mỗi giờ cho một người nhận hoặc 400 thư mỗi ngày, 502 khi Gmail từ chối hoặc không kết nối được. Bộ đếm nằm ở `momevia-mail-state.json` cạnh `public_html`, chỉ lưu mã băm của địa chỉ email. Log chỉ ghi Gmail không nhận thư, không ghi người nhận hay phản hồi của Gmail. Khi đổi token, đổi cả trong tệp riêng và trên Railway. Backend chờ relay tối đa 5 giây.

## Kết nối trực tiếp Resend

1. Thêm tên miền do bạn quản lý vào [Domains](https://resend.com/domains), thiết lập DNS theo hướng dẫn và đợi [Resend xác minh tên miền](https://resend.com/docs/dashboard/domains/introduction).
2. Tạo khóa riêng ở [API Keys](https://resend.com/api-keys). Chọn [quyền gửi thư](https://resend.com/docs/api-reference/api-keys/create-api-key) và giới hạn theo tên miền gửi. Lưu khóa trong biến môi trường backend, không gửi qua chat.
3. Dùng [địa chỉ API gửi thư](https://resend.com/docs/api-reference/emails/send-email) như ví dụ sau. Thay khóa và địa chỉ gửi bằng giá trị thực. Địa chỉ gửi ở đây là ví dụ, cần thuộc tên miền đã xác minh.

```dotenv
SUPPORT_MAIL_URL=https://api.resend.com/emails
SUPPORT_MAIL_TOKEN=<khóa API Resend>
SUPPORT_MAIL_FROM=support@momevia.io.vn
```

4. Khởi động lại backend. Kiểm tra `GET /api/support/contact-options` trả `emailEnabled: true`. Đây chỉ là kiểm tra cấu hình. Kiểm tra riêng hộp thư nhận và trạng thái trên Resend để xác định thư đến nơi. Nếu dùng dịch vụ trung gian riêng, giữ hợp đồng hai biến ở phần dưới. Biến `SUPPORT_MAIL_FROM` chỉ dùng cho kết nối trực tiếp Resend.

## Triển khai

1. Sao lưu như quy trình triển khai hiện tại. Chạy `npm run db:migrate` bằng tài khoản migration trên đúng môi trường MySQL. Hộp thư cần migration 045. Migration `046_support_context` thêm bảng riêng cho ảnh và thông tin bổ sung. Trước 046, đơn cũ và tạo đơn không đính kèm vẫn hoạt động, yêu cầu có thông tin bổ sung sẽ báo lỗi để tránh mất dữ liệu. JSON không cần chuyển dữ liệu.
2. Cấu hình backend với `PUBLIC_BASE_URL` là địa chỉ HTTPS của website, `SUPPORT_MAIL_URL` là endpoint HTTPS của dịch vụ gửi thư và `SUPPORT_MAIL_TOKEN` là khóa Bearer chỉ dùng cho hỗ trợ. Không đưa khóa vào web hay commit file .env. Có thể dùng cùng dịch vụ với email xác minh nếu hỗ trợ nội dung thư tùy chỉnh. Hai cặp biến được cấu hình độc lập.
3. Dịch vụ nhận POST JSON gồm `to`, `subject`, `text` và header Authorization Bearer. Chỉ gửi đến một địa chỉ, dùng văn bản thuần, không diễn giải HTML. Chọn tên miền gửi đã xác thực và tắt ghi log nội dung, mã xác minh, token và body API hỗ trợ. Phản hồi 2xx chỉ xác nhận dịch vụ đã nhận yêu cầu. Timeout sau 5 giây hoặc lỗi được ghi là chưa xác nhận. Kiểm tra nhật ký dịch vụ trước khi gửi lại để tránh gửi trùng. Không tự thử lại. Nếu thiếu cấu hình, đơn có tài khoản vẫn trả lời trên web được, tra cứu và gửi phản hồi cho khách tạm khóa.
4. Cập nhật backend trước khi đưa bản web mới lên. Kiểm thử bằng hộp thư thử nghiệm được phép sử dụng. Kiểm tra email thông báo, liên kết /support, mã khách và cả tình huống timeout. Trả lời tiếp trên website. Hệ thống chưa xử lý email đến.
5. Nếu quay lại phiên bản cũ, giữ bảng mới để bảo toàn hội thoại. Khi cập nhật lại, không tự động gửi thư cho các tin đã lưu.

## Quyền và giới hạn

- Khi Admin đã bật thư xác nhận tự động và có kênh gửi, sau khi lưu đơn mới, máy chủ gửi một thư xác nhận bằng ngôn ngữ của biểu mẫu. Thư gồm mã đơn, thời gian theo giờ Việt Nam, trạng thái ban đầu và đường dẫn `/support`. Không gửi tên, chủ đề, nội dung, đường dẫn thiệp, mã thanh toán hay ảnh. Không gửi bù cho đơn cũ.
- Khách cần kiểm tra kỹ email trước khi gửi. Người có quyền truy cập hộp thư nhận được mã đơn và có thể yêu cầu OTP để đọc đơn. Với đơn tài khoản, người nhận phải đăng nhập đúng tài khoản tạo đơn để đọc nội dung.
- Hạn mức thư xác nhận là 3 thư mỗi địa chỉ trong 15 phút trên mỗi tiến trình, tách biệt hạn mức OTP. Đạt giới hạn thư, kênh thư tắt hoặc lỗi gửi không làm mất đơn. Biểu mẫu mới hiển thị trạng thái tiếp nhận của dịch vụ thư. Nếu dịch vụ thư không xác nhận, kiểm tra cảnh báo `Support receipt delivery unconfirmed.` và nhật ký dịch vụ thư.
- Trong trang quản trị, mở đơn và nhận xử lý. Chỉ người đang phụ trách mới gửi được. Lưu ghi chú hoặc đóng đơn không gửi thư. Sau khi người dùng nhắn tiếp, danh sách Admin hiển thị dấu hiệu khi tải lại.
- Email thông báo khi Admin trả lời mặc định không chứa mã đơn, nội dung, ghi chú hay thông tin tài khoản. Nếu email đơn khác email tài khoản, chỉ cho gửi thông báo chung khi có cờ đồng ý. Gửi kèm nội dung chỉ áp dụng cho đơn hỗ trợ thông thường có địa chỉ khớp và đã xác minh. Với đơn riêng tư hoặc báo cáo, chỉ gửi thông báo. Không gửi mật khẩu, mã xác minh hay dữ liệu nhạy cảm trong câu trả lời.
- Mã khách có hạn 10 phút, tối đa 5 lần nhập, chỉ dùng một lần. Sau xác minh, phiên đọc và trả lời chỉ có hiệu lực trên một đơn trong 15 phút. Phiên khách không được lưu vào trình duyệt lâu dài. Mã và phiên khách nằm trong bộ nhớ backend, mất hiệu lực khi khởi động lại. Dùng một tiến trình hoặc định tuyến cùng phiên tới cùng tiến trình. Trước khi mở rộng nhiều bản sao nên chuyển mã, phiên và giới hạn tần suất sang kho dùng chung.
- Giới hạn mỗi tiến trình áp dụng cho yêu cầu mã theo IP, địa chỉ và tổng số yêu cầu. Không hiển thị kết quả khớp mã đơn và email trước khi xác minh. Tham khảo [OWASP về mã dùng một lần](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) và [kiểm tra quyền theo yêu cầu](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

## Kiểm thử tách biệt

- `node --test tests/unit/auth-gmail-smtp.test.mjs` kiểm tra chọn kênh, bảo vệ thông tin đăng nhập và cập nhật cấu hình. `node tests/integration/gmail-smtp.mjs` dùng chứng chỉ tạm và máy chủ SMTP thử nghiệm trên loopback. Không kết nối tài khoản Google thật.
- `node --test tests/unit/support-receipt.test.mjs` kiểm tra địa chỉ nhận, nội dung VI/EN, giới hạn gửi, lỗi lưu và lỗi dịch vụ thư.
- `node tests/integration/admin-qa/support-conversations.mjs` dùng dữ liệu JSON tạm và dịch vụ thư giả lập. Thêm `--mysql` chỉ cho database QA riêng đã chạy migration, theo điều kiện bảo vệ trong file test.
- `node tests/browser/workspace/support-conversations.mjs` chạy Chromium với hai ngữ cảnh khách và tài khoản, cùng một Admin. Không gửi thư thật.
- CI chạy cả hai file trên (bản JSON) qua `npm run test:standalone`.
