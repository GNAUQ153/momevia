# Quản trị Momevia

[Mở khu Quản trị](#mở-khu-quản-trị) · [Marketing Bot](#marketing-bot) · [Hộp thư hỗ trợ](#hộp-thư-hỗ-trợ) · [Gói thiệp](#gói-thiệp-và-thanh-toán) · [Kiểm duyệt](#tài-khoản-và-kiểm-duyệt) · [Danh mục](#danh-mục-và-cộng-đồng) · [Nhật ký](#tra-số-liệu-và-nhật-ký) · [Email](#gmail-smtp)

## Mở khu Quản trị

1. Đăng nhập bằng tài khoản **Admin**.
2. Chọn **Quản trị** trong menu tài khoản hoặc mở `/admin`.
3. Chọn **Tìm trang…** hoặc nhấn `Ctrl+K` (`⌘K` trên Mac) để tìm màn hình theo tên.

Để xem nhanh các hồ sơ đang chờ, vào **Tổng quan quản trị → Việc cần xử lý**. Tổng số bao gồm yêu cầu hỗ trợ, yêu cầu quyền riêng tư và báo cáo. Chọn một mục để mở danh sách đã lọc.

Khung **Dùng nhiều nhất** xếp hạng bộ thiết kế, sticker, tài nguyên và chủ đề ở bốn tab riêng. Mỗi tab hiển thị tối đa 10 mục theo số thiệp đã gửi có sử dụng mục đó. Mỗi thiệp được tính một lần cho mỗi mục. Chủ đề lấy theo bộ thiết kế của thiệp. Chọn tên mục để mở danh mục đã lọc theo mã. Mục đã gỡ khỏi kho chỉ hiện mã.

Máy chủ tính số liệu trên toàn bộ thiệp đã gửi và lưu kết quả trong 10 phút (`GET /api/designs/admin/dashboard/catalog-usage`). Đổi khoảng ngày trên trang Tổng quan không ảnh hưởng đến bảng xếp hạng.

## Marketing Bot

Nếu chưa liên kết, dùng **Sao chép mã tài khoản của tôi** trong Quản trị để người vận hành đối chiếu tài khoản. Bot cần nhận `/start` từ quản trị Telegram được duyệt trước khi menu xuất hiện. [Trình hướng dẫn](../momevia-marketing-bot/docs/THIET-LAP.md) có đường ngắn Telegram, xem thiết lập hiện tại và cách tiếp tục nháp đã lưu. Giữ riêng mã email và lệnh xác nhận trên Telegram.

1. Đăng nhập bằng tài khoản Admin có email đã xác minh. Mở **Quản trị → Marketing Bot** hoặc vào `/admin/marketing`.
2. Chọn **Gửi mã qua email**. Nhập 8 chữ số trong vòng 2 phút rồi chọn **Mở Marketing Bot**.
3. Nếu có nhiều nhóm, chọn nhóm cần quản lý. Với một nhóm, trang tự mở **Tổng quan**.
   Trong **Mục → Thiết lập kết nối**, chọn chế độ Telegram, Google Trends, AI, kỳ thống kê và mức truy cập từng nguồn theo quyền đã cấp. Bấm **Xem thay đổi**, xác nhận quyền rồi **Áp dụng mục đã chọn**. [Xem hướng dẫn và ảnh minh họa](../momevia-marketing-bot/docs/VAN-HANH.md#thiet-lap-ket-noi).
4. Khi được cấp quyền sửa, chọn mục cần đổi. Dùng **Lưu nháp** để làm tiếp sau hoặc **Xem thay đổi** rồi **Áp dụng mục đã chọn**. Các thay đổi cần duyệt riêng vẫn là bản nháp.

| Tình huống | Cách xử lý |
| --- | --- |
| Thiếu mục Marketing Bot | Kiểm tra [kết nối website với bot](OPERATIONS.md#kết-nối-marketing-bot), email và quyền quản trị ở đúng nhóm Telegram. |
| Chỉ thấy tổng quan, gửi tin và nhật ký | Hỏi người vận hành về quyền của nhóm. Để sửa hồ sơ cần cả `content` và `profile`. |
| Mất quyền khi đang lưu | Yêu cầu đã đến bot vẫn có thể hoàn tất. Nhờ quản trị viên nhóm kiểm tra nhật ký trước khi gửi lại. |
| Phiên Marketing đã khóa | Mở lại trang để xác minh. Phiên tự khóa sau 15 phút không hoạt động hoặc tối đa 8 giờ. |

## Hộp thư hỗ trợ

### Nhận, trả lời hoặc đóng yêu cầu

1. Mở **Hỗ trợ** (`/admin/support`) rồi lọc theo trạng thái hoặc người xử lý.
2. Chọn **Xem yêu cầu** để đọc nội dung và xem thông tin liên hệ, ảnh, mã đơn thanh toán hoặc đường dẫn thiệp nếu người gửi cung cấp.
3. Với hồ sơ mới, chọn **Nhận xử lý**. Nếu muốn giao cho Admin khác, chọn **Người xử lý**, chọn lý do rồi bấm **Phân công**.
4. Khi hồ sơ đang xử lý, người phụ trách chọn kênh rồi bấm **Gửi phản hồi**.

| Tình huống | Kênh trả lời |
| --- | --- |
| Người gửi có tài khoản | **Chỉ gửi vào hộp thư trên web** là mặc định. Người gửi đăng nhập tài khoản đã tạo yêu cầu để đọc. |
| Cần báo người gửi có phản hồi | Chọn **Hộp thư và email thông báo** khi kênh gửi khả dụng. Khách dùng mã yêu cầu, email liên hệ và OTP để tra cứu. |
| Cần đưa nội dung vào email | Chọn **Hộp thư và email kèm nội dung trả lời** cho yêu cầu hỗ trợ có email khớp địa chỉ đã xác minh của tài khoản. |
| Khách gửi yêu cầu khi kênh email chưa bật | Mở hồ sơ và liên hệ qua email hoặc số điện thoại khách đã cung cấp. |

**Sau khi trả lời**, điền **Ghi chú xử lý nội bộ**. Chọn **Lưu kết quả** nếu cần theo dõi tiếp hoặc **Đóng yêu cầu** khi đã giải quyết xong. Nếu khách cần hỗ trợ thêm, chọn lý do rồi bấm **Mở lại**.

### Hẹn gửi phản hồi

1. Nhập thời điểm tại **Hẹn giờ gửi (giờ Việt Nam)**.
2. Chọn **Hẹn gửi**. Mỗi hồ sơ chỉ có thể có một phản hồi đang chờ.
3. Mở **Phản hồi hẹn giờ** để xem lịch, sửa, hủy hoặc xem lý do gửi thất bại. Người gửi yêu cầu chỉ thấy nội dung sau khi hệ thống gửi thành công.

### Bật email xác nhận yêu cầu mới

1. Mở **Hỗ trợ → Thiết lập email hỗ trợ** để xem kênh gửi đã cấu hình.
2. Chọn **Tự động gửi email xác nhận khi có đơn mới**. Mặc định tùy chọn này tắt.
3. Bấm **Lưu thiết lập**. Các yêu cầu tạo sau đó sẽ có thư xác nhận gồm mã yêu cầu, thời gian và liên kết `/support`.

## Gói thiệp và thanh toán

### Đổi giá, cấp gói hoặc chạy ưu đãi

| Tình huống | Màn hình và thao tác |
| --- | --- |
| Bật hoặc tắt thu phí | Mở **Gói thiệp & Flash Sale** (`/admin/card-plan`) → **Thu phí & thanh toán**. Đổi công tắc, rồi bấm **Lưu cài đặt**. |
| Đặt giá và tính năng | Trong **Giá gói**, đặt giá và số người nhận của gói, lượt mua thêm và lượt tự điền miễn phí. Trong **Tính năng khóa**, chọn nhạc nền, hiệu ứng và sticker. Lưu ở từng tab. |
| Chạy ưu đãi | Đặt lịch ở tab **Flash Sale** hoặc tạo mã ở **Mã giảm giá** (`/admin/vouchers`). Với mã, đặt mức giảm, số lượt, thời hạn và quyền áp dụng cùng Flash Sale. Mỗi tài khoản dùng một mã tối đa một lần. |
| Bù lượt cho một thiết kế | Dùng **Cấp gói thủ công**. Lượt cấp xuất hiện trong **Nhật ký quản trị** và nằm ngoài doanh thu. |

### Khi payOS gặp sự cố

1. Mở **Thu phí & thanh toán** để xem trạng thái payOS và địa chỉ webhook.
2. Chọn **Tạm dừng mua mới**. Hệ thống chặn đơn mới ngay và giữ giá cùng các tính năng khóa.
3. Sau khi kiểm tra kết nối, chọn **Đã kiểm tra payOS · Mở lại mua mới**. [Cấu hình payOS cho người vận hành](OPERATIONS.md#gói-thiệp-và-payos)

### Tra cứu đơn, đối soát và hoàn tiền

Mở **Đơn gói thiệp** (`/admin/plan-orders`). Lọc theo trạng thái hoặc tìm theo mã đơn, email, mã thiết kế hay mã giảm giá.

- **Cần xuất danh sách** — Chọn **Xuất CSV** để tải các đơn theo bộ lọc.
- **Cần kiểm tra trạng thái với payOS** — Chọn **Đối soát** nếu có, rồi xem kết quả trong lịch sử truy vấn.

### Ghi nhận khoản đã hoàn

1. Đối chiếu giao dịch hoàn với nhà cung cấp thanh toán.
2. Trong **Xét hồ sơ hoàn tiền**, chọn **Đã xác minh khoản hoàn tại nhà cung cấp**.
3. Nhập số tiền thực hoàn, mã giao dịch, số lượt chưa dùng cần thu hồi và lý do hiển thị cho khách.
4. Kiểm tra các giá trị vừa nhập rồi bấm **Ghi nhận quyết định**.

## Tài khoản và kiểm duyệt

| Tình huống | Màn hình và thao tác |
| --- | --- |
| Đổi vai trò | Trong **Tài khoản và vai trò** (`/admin/accounts`), xem lịch sử, chọn **Sender** hoặc **Admin** và ghi lý do. Hệ thống luôn cần ít nhất một Admin hoạt động. |
| Khóa, mở khóa hoặc thu hồi phiên | Mở tài khoản cần xử lý, chọn thao tác và lý do. Khóa tài khoản làm mất hiệu lực các phiên đang mở. |
| Chặn liên kết thiệp | Đối chiếu mã trong **Báo cáo thiệp** (`/admin/reports`). Mở đúng dòng trong **Thiệp đã gửi** (`/admin/gifts`) và chọn lý do kiểm duyệt. |
| Mở lại liên kết | Khôi phục liên kết trong **Thiệp đã gửi**. Quyền chia sẻ, hạn dùng và mật khẩu vẫn áp dụng. |
| Tiếp nhận yêu cầu quyền riêng tư | Dùng **Yêu cầu quyền riêng tư** (`/admin/privacy`) để phân công và ghi kết quả. Thực hiện yêu cầu trên dữ liệu theo quy trình riêng. |

Trong **Thiệp đã gửi**, máy chủ lọc, sắp xếp và phân trang theo các tham số `size`, `sort`, `dir`. Trường `counts` trả về số thiệp theo trạng thái. Migration `055_gift_admin_indexes` thêm hai cột sinh `admin_revoked`, `admin_recipient_mode` và bốn chỉ mục. Khi chưa chạy migration, trang vẫn dùng biểu thức JSON và có thể chậm hơn với nhiều thiệp. Tìm từ khóa bằng `LIKE` có ký tự `%` ở đầu vẫn quét từng thiệp.

## Danh mục và cộng đồng

| Tình huống | Màn hình và thao tác |
| --- | --- |
| Xuất bản bộ thiết kế | Lưu bản nháp trong Card Studio. Mở **Danh mục Card Studio** (`/admin/studio-catalog`) và chọn **Lấy bố cục từ bản nháp**. Kiểm tra bố cục, thêm ảnh bìa, tác giả và giấy phép rồi xuất bản. |
| Cập nhật sticker hoặc tài nguyên | Rà ảnh, nguồn và quyền sử dụng trước khi xuất bản. Ở **Tài nguyên Card Studio** (`/admin/studio-resources`), xem **Nơi đang dùng** và lịch sử phiên bản trước khi thay hoặc ẩn. |
| Lên lịch trên Trang chủ hoặc Khám phá | Mở **Nội dung nổi bật** (`/admin/featured`), chọn bộ đã xuất bản, trang, vị trí và thời gian. Dùng **Xem trước lịch** để rà thứ tự hiển thị. |
| Duyệt hồ sơ hoặc tác phẩm | Mở **Cộng đồng Creator** (`/admin/community`) để quản lý thiết lập cộng đồng và vào hàng đợi duyệt khi tính năng tương ứng được bật. |

### Phí và thanh toán Creator

Mở **Quản trị → Cộng đồng Creator**. Sáu công tắc mặc định bật riêng cho hồ sơ, kho cá nhân, công bố, đăng ký năm, bán mẫu và rút tiền. Tạm dừng nhận mới vẫn giữ lịch sử và cho phép đối soát. Trang này quản lý hoạt động Creator độc lập với Gói thiệp.

1. Trong **Phí và thanh toán**, nhập phí năm bằng đồng và tỷ lệ phụ phí từ 0 đến 5% trên lợi nhuận sau chi phí được duyệt. Để trống nghĩa là chưa đặt mức phí. Muốn miễn phụ phí giao dịch, nhập 0%. Không có giá năm tự đặt.
2. Chọn dùng chung khóa payOS của website hoặc nhập đủ Client ID, API Key và Checksum Key của kênh thu riêng. Với **payOS Payouts**, nhập bộ khóa chi riêng. Bỏ trống cả ba ô của một kênh để giữ khóa cũ. Sau khi lưu, các ô khóa luôn trống.
3. Sao chép URL webhook được hiển thị sau khi lưu sang kênh thu tương ứng trên payOS. Dùng địa chỉ HTTPS công khai của website khi vận hành. Trạng thái đủ khóa chỉ cho biết đã có cấu hình. Máy chủ xác minh kết quả thanh toán từ payOS trước khi cấp quyền.
4. Duyệt hồ sơ và tác phẩm, sau đó duyệt quyền bán. Creator thanh toán phí năm trước khi đặt giá. Với đơn chờ, chọn kiểm tra thanh toán để truy vấn payOS. Khi hoàn khoản đã chuyển ngoài hệ thống, nhập đúng mã ngân hàng để ghi sổ.
5. Trong **Đối soát**, kiểm tra số tiền, ngân hàng, chủ tài khoản và số tài khoản trước khi duyệt. Xác nhận duyệt chi sẽ gửi lệnh thật tới payOS Payouts. Nếu chưa có kết quả, dùng nút kiểm tra trạng thái. Khoản tiền vẫn được giữ đến khi có kết quả xác thực.

## Tra số liệu và nhật ký

- **Lượt truy cập và hành trình thiệp** (`/admin/journey`) hiển thị số liệu theo thời gian và loại thiệp. **Sức khỏe vận hành** (`/admin/operations`) hiển thị kết nối và kho dữ liệu đang dùng.
- **Nhật ký quản trị** (`/admin/audit`) cho phép lọc theo người thao tác, hành động, đối tượng và thời gian. Số liệu **Tổng quan quản trị** dùng giờ Việt Nam.

## Cấu hình dành cho người vận hành

### Các chức năng cần cập nhật MySQL

| Chức năng | Migration cần có |
| --- | --- |
| Email xác nhận yêu cầu mới | `048_support_phone_settings` |
| Hẹn gửi phản hồi | `049_support_scheduled_replies` |
| Mã giảm giá | `051_card_plan_vouchers` |
| Tối ưu danh sách thiệp đã gửi | `055_gift_admin_indexes` |

Xem [cách nâng schema MySQL](OPERATIONS.md#nâng-schema-mysql-từ-terminal).

### Gmail SMTP

Hộp thư hỗ trợ và email tài khoản có thể dùng hai kênh gửi khác nhau.

1. Bật xác minh hai bước cho tài khoản Gmail gửi thư rồi tạo mật khẩu ứng dụng 16 ký tự.
2. Chạy `npm run mail:setup` tại thư mục dự án. Lệnh nhập ẩn mật khẩu, xác thực với Gmail rồi lưu `GMAIL_SMTP_USER` và `GMAIL_APP_PASSWORD` vào `.env`. Trên máy chủ, đặt hai biến trong phần quản lý bí mật.
3. Để trống URL và token của kênh dùng Gmail. Với email hỗ trợ, đặt `PUBLIC_BASE_URL` theo địa chỉ HTTPS công khai để tạo đúng liên kết.
4. Khởi động lại backend rồi chạy `npm run mail:check` để xác thực kết nối TLS tới `smtp.gmail.com:465`.

| Kênh đã cấu hình | Kết quả cần thấy |
| --- | --- |
| Hỗ trợ | `GET /api/support/contact-options` trả `emailEnabled: true`. |
| Email tài khoản | `GET /api/auth/providers` trả `recoveryEmail: true`. |

### Kênh gửi qua HTTPS

| Kênh | Biến môi trường |
| --- | --- |
| Relay hỗ trợ | `SUPPORT_MAIL_URL` và `SUPPORT_MAIL_TOKEN`. |
| Resend cho hỗ trợ | `SUPPORT_MAIL_URL=https://api.resend.com/emails`, `SUPPORT_MAIL_TOKEN` là khóa gửi, `SUPPORT_MAIL_FROM` là địa chỉ thuộc tên miền đã xác minh. |
| Relay email tài khoản | `RECOVERY_MAIL_URL` và `RECOVERY_MAIL_TOKEN`. Với `deploy/hostinger/mail-relay.php`, đặt `momevia-mail-private.php` cạnh `public_html` gồm `token`, `gmail_user` và `gmail_app_password`. |

Relay riêng nhận yêu cầu `POST` với Bearer token và nội dung JSON gồm `to`, `subject`, `text`.

Mã `2xx` xác nhận dịch vụ đã nhận yêu cầu gửi. Nếu kết quả chưa rõ, kiểm tra nhật ký nhà cung cấp trước khi gửi lại để tránh gửi trùng.
