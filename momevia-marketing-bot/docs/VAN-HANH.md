# Vận hành Marketing Bot

**Chỉ chạy website** → dùng `npm run dev` tại gốc Momevia. Khi chưa cấu hình cổng Marketing, trang này trả 404. Quyền Admin website và quyền quản trị nhóm Telegram phải được nối qua một cấu hình cấp quyền.

**Chỉ thử bot** → xem [setup cục bộ](../README.md). Không cần thực hiện các bước kết nối thật.

**Nâng cấp thống kê** → xem [thứ tự migration, kiểm đích, hàng chờ và quay lui](THONG-KE-XU-HUONG.md#nang-cap). Giữ nguyên 0001. Từ kho đã có 0001 và chưa cài thống kê, chỉ cần [0002_trend_statistics.sql](../migrations/0002_trend_statistics.sql).

<a id="thiet-lap-ket-noi"></a>
## Thiết lập kết nối trên giao diện

[Trình hướng dẫn và ảnh thực tế](THIET-LAP.md) có đường ngắn cho nhóm chỉ cần Telegram, lịch độc lập và phiếu xác nhận 5 phút. Các bước sau vẫn dùng được ở mục chi tiết.

1. Sau khi [liên kết tài khoản và nhóm](#kết-nối-cổng-marketing-trên-website), mở **Quản trị → Marketing Bot** tại `/admin/marketing`. Xác minh email, chọn đúng nhóm rồi chọn **Thiết lập kết nối**.
2. Chọn các nguồn trong **Nguồn sử dụng**. Chọn riêng mức được phép cho từng kết nối. Chọn nguồn không tự cấp quyền. Các nguồn thiếu thông tin nằm trong **Nguồn chưa kết nối**.
3. Chọn **Xem thay đổi**. Đối chiếu tên nhóm, giá trị cũ và mới cùng quyền sử dụng dữ liệu. Sau khi kiểm tra, đánh dấu xác nhận và chọn **Áp dụng mục đã chọn**. Đổi lựa chọn sẽ yêu cầu xem lại. Dùng **Làm mới** để đọc phiên bản đã lưu.
4. Nếu mất phản hồi, dùng **Đối soát kết quả**. Khi đích, người quản trị, cấu hình hoặc quyền của phiên đã thay đổi, tải lại trang và kiểm tra trước khi áp dụng. Việc lưu không tự quét, gửi tin, bật lịch hay gọi AI.

[Xem ảnh giao diện thiết lập và xác nhận của nhóm mô phỏng](hinh/05-thiet-lap-ket-noi.png)

| Quyền liên kết ngoài `open,status,content` | Lựa chọn trên trang |
|---|---|
| `schedule` | Telegram chỉ xem trước hoặc cho phép gửi tới nhóm đã xác nhận. Ghép thống kê vào lịch ngày, tuần hoặc cả hai. Lịch phát, giờ im lặng và duyệt kỳ vẫn quản lý như trước. |
| `sources` | Đọc Google Trends, chọn nguồn sử dụng và đặt mức truy cập cho từng nguồn hoặc từng Facebook Page. |
| `ai` | Tắt hoặc cho phép Workers AI dùng RSS với model đã duyệt, binding, giá, lượt và ngân sách còn hợp lệ. Trang không tăng hạn mức hoặc gỡ chế độ miễn phí. |

Mỗi lần mở và lưu đều cần vai trò quản trị Telegram còn hiệu lực tại nhóm. Chỉ các trường được cấp quyền mới hiện. Chế độ mô phỏng luôn dùng dữ liệu và hộp nhận giả. Nhóm mới mặc định chỉ xem trước, chưa có quyền mạng hoặc AI. Từng mức **Xem theo yêu cầu**, **Quét theo lịch**, **Quét và thống kê** lần lượt xác nhận quyền đọc, lưu, chuyển tới nhóm và điều kiện miễn phí, sau đó thêm quyền tự động và quyền tổng hợp. Riêng YouTube, phải có quyền lưu và chuyển tiếp trước khi xem, thêm quyền tính chỉ số dẫn xuất trước khi thống kê.

**Tương thích cấu hình cũ.** Worker vẫn hiểu `DELIVERY`, `SOURCE_NETWORK`, `AI_ACCESS`, `AI_RSS_ACCESS` và các cờ quyền của nguồn đã cấu hình trước đây. Mức hạn chế rõ ràng vẫn được giữ. Khi chuyển sang giao diện, người vận hành kiểm tra các nhóm dùng chung Worker, giữ khóa và hạn mức, chuyển sang mẫu mới trong lần cập nhật hạ tầng được phép rồi xác nhận từng nhóm. Các lựa chọn lưu trong `settings_versions`. Đổi tài khoản, Page hay máy chủ cần xác nhận lại phạm vi tương ứng. Giao diện không đọc ra token, API key hay chuỗi kết nối.

## Chuẩn bị kết nối Telegram

Trong thư mục bot, chạy `npm run setup prepare` khi cần tạo hoặc sửa phiếu Telegram. Lệnh hoạt động độc lập với `wrangler.jsonc`. Có thể chạy riêng `npm run diagnose` để kiểm tra khai báo trong tệp này.

1. Nhập kết quả [getMe](https://core.telegram.org/bots/api#getme) có `id`, `is_bot`, `username`. Không nhập token.
2. Nhập các ID quản trị cách nhau bằng dấu phẩy. Làm tương tự với ID nhóm, giữ dấu âm.
3. Nhập URL HTTPS đầy đủ của webhook, gồm đường nhận do bạn chọn.
4. Xem lại thông tin và gõ `y` để lưu. Nếu nhập sai, sửa ngay mục đó. Khi chạy lại, nhấn Enter để giữ giá trị gợi ý. Đổi bot sẽ yêu cầu nhập lại danh sách và URL của bot mới.

Phiếu `.local/telegram.vars.json` chỉ ghi nhận dạng, webhook, quản trị và các đích đã xác nhận. Mẫu `.local/social.template.json` chứa từng nhóm nếu chưa có mẫu cũ. Mẫu đã có được giữ nguyên. Đối chiếu danh sách nhóm trước khi dùng.

Mỗi máy lưu tệp riêng trong `.local`. Khi thay đổi phiếu đã có, công cụ giữ bản trước dưới dạng `.bak`. Nếu tệp cũ sai định dạng, bạn có thể nhập lại từ đầu. Chỉ người vận hành được đọc các tệp này, kể cả bản sao lưu.

## Kết nối cổng Marketing trên website

Thực hiện trước khi bật trả lời trên web. Nhóm cần có quản trị viên đã gửi `/start`. Với chủ đề riêng, xác nhận đích bằng `/settings target here` trong chủ đề trước khi khớp quyền. Khi đổi đích đang dùng, kiểm lịch và tin chờ trước. Kênh chung chấp nhận cả trạng thái chưa chọn và chủ đề 0 để liên kết. Muốn phát theo lịch, vẫn phải xác nhận đích.

1. Đối chiếu tên miền HTTPS đang phục vụ đúng Worker và nhóm Telegram đã kết nối với bot đó. Lấy ID nhóm có dấu âm và ID thành viên Telegram đang có vai trò `admin` trong bot ở nhóm đó. Chuẩn bị ID chủ đề nếu dùng chủ đề riêng.
2. Đăng nhập website bằng tài khoản Admin đang hoạt động có email đã xác minh. Trong Quản trị, chọn **Sao chép mã tài khoản của tôi**. Chuyển mã riêng cho người vận hành để đối chiếu. Mã không cấp quyền. Với website cũ, có thể lấy `user.id` của chính mình từ `/api/auth/me`.
3. Trong thư mục bot, chạy `npm run setup admin`. Nhập URL gốc HTTPS của Worker, `user.id`, ID nhóm, bí danh, tên hiển thị, ID quản trị Telegram, chủ đề và quyền. Chọn `0` cho kênh chung. Xem lại rồi gõ `y` để lưu.
4. Mở riêng `.local/marketing-admin.json` trên máy của bạn. Chép từng giá trị vào kho Secrets tương ứng. Website và Worker được triển khai riêng. Dùng cùng giá trị `MARKETING_ADMIN_KEY` ở hai nơi.

| Nơi đặt | Giá trị trong tệp |
| --- | --- |
| Website Momevia | Từ mục `site`, lấy `MARKETING_ADMIN_URL` và `MARKETING_ADMIN_KEY`. |
| Worker của Marketing Bot | Từ mục `worker`, lấy `MARKETING_ADMIN_KEY` và `MARKETING_ADMIN_GRANTS`. |

Trong PowerShell ở thư mục bot, có thể sao chép giá trị JSON của `MARKETING_ADMIN_GRANTS` vào clipboard mà không hiện trên terminal.

```powershell
$marketingAdmin = Get-Content -Raw -Encoding UTF8 .local/marketing-admin.json | ConvertFrom-Json
Set-Clipboard -Value $marketingAdmin.worker.MARKETING_ADMIN_GRANTS
```

Sau khi áp dụng cấu hình, đăng nhập Admin và mở `/admin/marketing`. Yêu cầu mã xác minh và nhập mã gửi vào email của tài khoản đang đăng nhập.

Quyền mặc định là `open,status` để mở cổng và xem tổng quan. Khi cần chỉnh sửa, nhập `content` cùng mục cần chỉnh trong số `profile,sources,schedule,ai`. Worker kiểm lại vai trò của quản trị viên Telegram trong nhóm ở mỗi thao tác.

Chạy lại `npm run setup admin` cho từng tài khoản và nhóm. Nhập lại cùng tài khoản và ID nhóm để sửa quyền. Nhấn Enter giữ gợi ý, nhập `-` để bỏ các quyền bổ sung. Cùng Worker dùng lại khóa và giữ các liên kết khác trên máy. Đổi Worker sẽ tạo khóa mới và danh sách riêng.

Công cụ chỉ chuẩn bị tệp tại máy. Nếu đã có Worker dùng chung, người vận hành giữ khóa hiện tại và hợp nhất các dòng cấp quyền mới với danh sách trên dịch vụ. Không thay toàn bộ danh sách bằng tệp mới từ máy khác. Việc mở cổng và chỉnh hồ sơ không phụ thuộc vào chế độ gửi Telegram.

<a id="them-nhom"></a>
## Thêm nhóm hoặc người quản trị

1. Người vận hành mở `npm run setup` trong thư mục bot đang giữ hồ sơ đầy đủ. Chọn **3**. Nếu thiếu bản cấu hình chung, lấy bản đã được phê duyệt từ chủ Worker trước khi cập nhật dịch vụ. Không thay bằng tệp chỉ có nhóm mới.
2. Đối chiếu tên bot và origin của Worker. Chọn số nhóm hoặc nhập ID âm mới đã xác minh. Khi có nhiều quản trị, chọn đúng người. Thêm tài khoản khác bằng dấu `+` trước số thứ tự nhóm. Cổng dùng proxy riêng cần xác nhận origin quản trị bằng đường nhập tay.
3. Kiểm tên nhóm, Admin website, thành viên Telegram, chủ đề và mẫu quyền. Chọn **4 · Trả lời và lịch** nếu cần bật trả lời. Mẫu này có cả quyền lịch. Quyền chỉ theo dõi không chỉnh được kết nối. Chỉ cấp AI khi có phê duyệt.
4. Xem lại từng phiếu, xác nhận riêng khi thay danh sách nhóm Telegram. Kiểm lại cả hai tệp và các liên kết cũ. Thực hiện các bước vận hành hai phía ở mục trên khi được phép. Kiểm `/start`, OTP và một lệnh mới trong đúng nhóm.

## Trước khi mở thật

Các bước dưới đây cần quyền vận hành riêng. Chuẩn bị phiếu không đổi hạ tầng. Mục kiểm webhook chỉ đăng ký khi đích trống và người vận hành xác nhận riêng.

1. **Đúng tài khoản và kho.** Dùng binding `BOT_DB` của bot. Mã toàn số 0 là mẫu. Đối chiếu `BOT_DB_TAG` khi có. Chỉ áp dụng [lược đồ 0001](../migrations/0001_initial.sql) lên DB trống đã xác nhận. DB đã có dữ liệu cần sao lưu và đối chiếu lịch sử, số phiên bản, FTS, hàng gửi và dự trù AI trước khi chuyển.
2. **Đúng danh tính.** Đối chiếu `BOT_ID`, `BOT_USERNAME`, `BOT_WEBHOOK_URL` và `BOT_ROUTE` nếu khai báo. Đặt `BOT_SECRET`, `BOT_TOKEN` và khóa nguồn trong kho Secrets. Xem [mẫu biến](../.env.example). Không dùng khóa của website.
3. **Đúng điểm nhận.** Kiểm DNS, TLS, POST, đường dẫn và header bí mật. So với [getWebhookInfo](https://core.telegram.org/bots/api#getwebhookinfo). Nếu khác đích, dừng. Không tự thay webhook, xóa update hay bật polling song song.
4. **Đúng người.** Người có trong `TRUSTED_ADMINS` khởi tạo nhóm bằng `/start`. Quản trị cấp vai trò bằng `/settings role ID member`, thay `member` bằng `editor` hoặc `admin` khi cần. Dùng `remove` để thu hồi tại nhóm. Kể cả với người trong danh sách khởi tạo, `/start` không tự khôi phục quyền đã thu hồi hay hạ xuống. Muốn cấp lại, chọn vai trò cụ thể. Với lượt xóa từ bản cũ, chạy lại `remove` để ghi nhận quyết định. Tin riêng và các nhóm khác độc lập.
5. **Đúng chế độ.** `preview` lưu ở D1, không phát Telegram. `mock` dùng hộp thư giả. `authorized` yêu cầu token đúng bot, `CONFIRMED_BOT` khớp và nhóm nằm trong `CONFIRMED_CHATS`. [Nguồn và AI](sources.md) có quyền riêng, cần kiểm độc lập.

Xác minh riêng bốn mốc gồm dựng cục bộ, nhận và trả lời đúng chủ đề Telegram, dữ liệu có thật của từng nguồn, bản tin dùng được dữ liệu đó. Một phản hồi HTTP thành công chưa chứng minh người nhận đã thấy tin.

## Lịch và giao nhận

| Việc cần làm | Lệnh trong nhóm | Tác động |
|---|---|---|
| Kiểm trước | `/calendar`, `/delivery check` | Xem ba mốc nếu có và điều kiện gửi. Không xếp tin. |
| Xem tác động | `/calendar preview daily 08:17` | Xem trước mốc và phần chờ có thể bị hủy. |
| Chỉ quét | `/calendar scan on` hoặc `/calendar scan off` | Không cần đích phát. Đặt `scanMinutes` bằng 0 để tắt quét nền. |
| Xác nhận đích | Quản trị vào đúng chủ đề, gửi `/settings target here` | Đổi đích thì phải bật phát lại. `/delivery send` thực sự xếp tin thử, chỉ dùng khi được phép. |
| Đặt mốc | `/calendar daily 08:17,16:00 1,3,5`, `/calendar weekly 08:30 1` hoặc `/calendar once 2027-01-01 09:30` | 1 là thứ Hai. Mốc hợp lệ áp dụng ngay. Lỗi giữ nháp, sửa hoặc bỏ bằng `/calendar discard`. |
| Chỉ thay phát | `/calendar send on` hoặc `/calendar send off` | Giữ trạng thái quét. `/calendar on` và `/calendar off` tác động cả hai. |
| Tạm dừng | `/pause`, `/pause all`, `/resume` | Dừng phát, dừng cả quét hoặc tiếp tục phần đã bật. Không bật lại lịch đã tắt. |
| Duyệt kỳ | `/delivery` → `/delivery show ID` → `/delivery approve ID` | Mặc định `review`. Cùng quản trị đọc đủ các phần rồi duyệt trong 5 phút. Nếu tin hay nút thay đổi, mở lại trước khi duyệt. `/delivery cancel ID` không thu hồi tin đã gửi. |

Khi bỏ dừng sớm hoặc rút ngắn ngày dừng, mốc quét bị đẩy lùi sẽ được tính lại theo chu kỳ. Nếu chưa đủ điều kiện phát thật, `/resume` vẫn tiếp tục phần quét đã bật và báo rõ phần phát còn tạm dừng.

Cron chạy mỗi phút UTC. Mốc theo múi giờ nhóm. Giờ im lặng có thể qua đêm. Hai đầu trùng nhau không áp dụng được, dữ liệu cũ trùng giờ có thể im cả ngày. Đặt `quiet` thành `""` để tắt. Xem [cách lưu và hoàn tác](ideas.md) trước khi đổi múi giờ, giờ im lặng, duyệt, bù hoặc gộp kỳ.

## Xử lý sự cố

| Dấu hiệu | Việc cần kiểm |
|---|---|
| Webhook 404 hoặc 403 | 404 kiểm phương thức, đường dẫn và query. 403 kiểm danh tính bot và Secret. Lỗi 403 lúc gửi cần kiểm quyền bot tại đích. |
| 400, 413, 415 hoặc 503 | Lần lượt kiểm JSON, ngưỡng 65.536 byte, Content-Type và khả năng truy cập D1. |
| 200 hoặc 204 nhưng chưa có tin | Kiểm update trùng, quyền người gửi, chế độ, nhóm và hàng đợi. Dùng `/status`, `/delivery`, `/recover`. |
| Lịch không tới | Kiểm chủ lịch, chủ đề, duyệt, thời gian bù, giờ im lặng, Cron và chế độ lúc tạo lịch. |
| 429 | Chờ theo `retry_after`. Không tạo thêm lượt để bù. |
| `sending` hoặc `unknown` | Không gửi lại tự động. Đối chiếu giờ và từng phần trên Telegram. Nếu đã nhận, dùng `/delivery received ID mã_tin`. Chỉ xác nhận gửi lại khi đã kiểm tra và chấp nhận nguy cơ trùng. |

**Khi có sự cố**, dùng `/pause all` nếu có quyền, khóa riêng nguồn, AI hoặc phát tin bị ảnh hưởng. Giữ lịch sử và hàng đợi để đối soát. Lùi Worker không tự lùi D1. Không xóa bảng để quay lui.

**Dọn dữ liệu** bằng `/retention` sau khi xem trước. Xác nhận có hạn 5 phút, tối đa 100 dòng mỗi loại. Bản xem trước và thân tin đã kết thúc đủ điều kiện sau 7 ngày, sự kiện nhật ký sau 90 ngày. Giữ nháp, phiên bản, bằng chứng, dự trù và tin chưa rõ. Dữ liệu đã chuyển sang Telegram cần xử lý riêng.
