# Vận hành hộp thư hỗ trợ

## Dữ liệu cũ

Khách có thể tạo đơn ngay cả khi chưa bật gửi thư, không có bước OTP khi gửi. OTP chỉ áp dụng cho việc tra cứu đơn khách. Email đã xác minh của tài khoản được tự điền và khóa. Khách cần lưu mã yêu cầu và dùng đúng địa chỉ email có thể truy cập.

Biểu mẫu hỗ trợ cho phép gửi thêm một ảnh tĩnh JPG, PNG hoặc WebP tối đa 2 MB và 16 triệu điểm ảnh. Ảnh được mã hóa lại để bỏ siêu dữ liệu. Chủ đề thanh toán có thêm mã đơn hàng. Chủ đề tạo và chia sẻ quà, báo lỗi và bản quyền có thêm đường dẫn thiệp, chỉ lưu đường dẫn công khai `/g/…` và loại bỏ tham số lời mời. Các trường này là tùy chọn, chỉ hiển thị trong chi tiết đơn cho người có quyền và không tự đính vào email.

Migration `045_support_messages` chỉ thêm bảng hội thoại và đánh dấu phiên bản. Giữ nguyên mã đơn, trạng thái, người phụ trách, nội dung cũ và `resolution`. Không chạy tác vụ gửi bù. Ghi chú và kết quả xử lý cũ chỉ hiển thị cho Admin. Nếu cần thông báo cho người gửi về đơn đã đóng, Admin mở lại đơn, kiểm tra nội dung rồi viết phản hồi mới.

Đơn tài khoản truy cập theo ID người dùng, kể cả ID lưu trong `legacy_user_id`. Không gộp đơn theo email. Đơn khách yêu cầu mã đơn đã lưu và đúng email liên hệ, sau đó xác minh bằng mã 8 chữ số. Nếu mất mã hoặc không còn truy cập email, người gửi cần liên hệ lại. Không cung cấp nội dung đơn cũ chỉ dựa trên tên hoặc địa chỉ email.

## Triển khai

1. Sao lưu như quy trình triển khai hiện tại. Chạy `npm run db:migrate` bằng tài khoản migration trên đúng môi trường MySQL. Hộp thư cần migration 045. Migration `046_support_context` thêm bảng riêng cho ảnh và thông tin bổ sung. Trước 046, đơn cũ và tạo đơn không đính kèm vẫn hoạt động, yêu cầu có thông tin bổ sung sẽ báo lỗi để tránh mất dữ liệu. JSON không cần chuyển dữ liệu.
2. Cấu hình backend với `PUBLIC_BASE_URL` là địa chỉ HTTPS của website, `SUPPORT_MAIL_URL` là endpoint HTTPS của dịch vụ gửi thư và `SUPPORT_MAIL_TOKEN` là khóa Bearer chỉ dùng cho hỗ trợ. Không đưa khóa vào web hay commit file .env. Có thể dùng cùng dịch vụ với email xác minh nếu hỗ trợ nội dung thư tùy chỉnh. Hai cặp biến được cấu hình độc lập.
3. Dịch vụ nhận POST JSON gồm `to`, `subject`, `text` và header Authorization Bearer. Chỉ gửi đến một địa chỉ, dùng văn bản thuần, không diễn giải HTML. Chọn tên miền gửi đã xác thực và tắt ghi log nội dung, mã xác minh, token và body API hỗ trợ. Phản hồi 2xx chỉ xác nhận dịch vụ đã nhận yêu cầu. Timeout sau 5 giây hoặc lỗi được ghi là chưa xác nhận. Kiểm tra nhật ký dịch vụ trước khi gửi lại để tránh gửi trùng. Không tự thử lại. Nếu thiếu cấu hình, đơn có tài khoản vẫn trả lời trên web được, tra cứu và gửi phản hồi cho khách tạm khóa.
4. Cập nhật backend trước khi đưa bản web mới lên. Kiểm thử bằng hộp thư thử nghiệm được phép sử dụng. Kiểm tra email thông báo, liên kết /support, mã khách và cả tình huống timeout. Trả lời tiếp trên website. Hệ thống chưa xử lý email đến.
5. Nếu quay lại phiên bản cũ, giữ bảng mới để bảo toàn hội thoại. Khi cập nhật lại, không tự động gửi thư cho các tin đã lưu.

## Quyền và giới hạn

- Trong trang quản trị, mở đơn và nhận xử lý. Chỉ người đang phụ trách mới gửi được. Lưu ghi chú hoặc đóng đơn không gửi thư. Sau khi người dùng nhắn tiếp, danh sách Admin hiển thị dấu hiệu khi tải lại.
- Thông báo mặc định không chứa mã đơn, nội dung, ghi chú hay thông tin tài khoản. Nếu email đơn tài khoản khác địa chỉ hiện tại, chỉ cho trả lời trên web. Gửi kèm nội dung chỉ áp dụng cho đơn hỗ trợ thông thường có địa chỉ khớp và đã xác minh. Với đơn riêng tư hoặc báo cáo, chỉ gửi thông báo. Không gửi mật khẩu, mã xác minh hay dữ liệu nhạy cảm trong câu trả lời.
- Mã khách có hạn 10 phút, tối đa 5 lần nhập, chỉ dùng một lần. Sau xác minh, phiên đọc và trả lời chỉ có hiệu lực trên một đơn trong 15 phút. Phiên khách không được lưu vào trình duyệt lâu dài. Mã và phiên khách nằm trong bộ nhớ backend, mất hiệu lực khi khởi động lại. Dùng một tiến trình hoặc định tuyến cùng phiên tới cùng tiến trình. Trước khi mở rộng nhiều bản sao nên chuyển mã, phiên và giới hạn tần suất sang kho dùng chung.
- Giới hạn mỗi tiến trình áp dụng cho yêu cầu mã theo IP, địa chỉ và tổng số yêu cầu. Không hiển thị kết quả khớp mã đơn và email trước khi xác minh. Tham khảo [OWASP về mã dùng một lần](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) và [kiểm tra quyền theo yêu cầu](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

## Kiểm thử tách biệt

- `node tests/integration/admin-qa/support-conversations.mjs` dùng dữ liệu JSON tạm và dịch vụ thư giả lập. Thêm `--mysql` chỉ cho database QA riêng đã chạy migration, theo điều kiện bảo vệ trong file test.
- `node tests/browser/support-conversations.mjs` chạy Chromium với hai ngữ cảnh khách và tài khoản, cùng một Admin. Không gửi thư thật.
