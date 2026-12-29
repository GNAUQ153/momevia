# Vận hành Marketing Bot

**Chỉ chạy website** → dùng `npm run dev` tại gốc Momevia. Khi chưa cấu hình cổng Marketing, trang này trả 404. Quyền Admin website và quyền quản trị nhóm Telegram phải được nối qua một cấu hình cấp quyền.

**Chỉ thử bot** → xem [setup cục bộ](../README.md). Không cần thực hiện các bước kết nối thật.

## Chuẩn bị một nhóm

Trong thư mục bot, `npm run diagnose` kiểm khai báo gốc của `wrangler.jsonc`. Lệnh không xác minh DNS, Secrets, tài khoản, D1 hoặc webhook thật.

Khi cần chuẩn bị phiếu, chạy `npm run setup -- --prepare` trong PowerShell. Không dán token. Bước này chỉ tạo tệp cục bộ.

| Trường hợp | Cách xử lý |
|---|---|
| Chưa có phiếu | Dùng thông tin đã xác minh từ [getMe](https://core.telegram.org/bots/api#getme) gồm `id`, `is_bot`, `username`. Điền ID quản trị, ID nhóm có dấu âm và URL HTTPS khi được hỏi. |
| Đã khai báo đủ | Công cụ dùng lại bot đã xác nhận, một quản trị và một nhóm khi xác định được. Nếu có nhiều lựa chọn, nhập đúng giá trị đã khai báo. |
| Chỉ có tên miền Worker | Nhập URL gốc HTTPS. Công cụ dùng `BOT_ROUTE` đã có hoặc đường nhận mặc định. Kiểm lại đích trước khi đồng ý. |
| Phiếu cũ đúng nhóm | Dùng lại phiếu. Nếu thiếu mẫu nguồn, tạo bổ sung và giữ nguyên mẫu đã có. |
| Phiếu sai đích, trường lạ hoặc cấu hình lỗi | Dừng, giữ nguyên dữ liệu. Đối chiếu bot, quản trị, nhóm, URL và tệp khai báo. Không tự đổi đích. |
| Không có cửa sổ tương tác | Có thể dùng lại phiếu hợp lệ. Muốn tạo mới phải xác nhận trực tiếp. |

Chỉ gõ `DONG Y` sau khi đối chiếu. Phiếu `.local/telegram.vars.json` đặt gửi ở `preview`, tắt mạng nguồn và AI. Mẫu `.local/social.template.json` dành cho đúng nhóm. Không đưa hai tệp này vào Git hoặc chia sẻ cho nhóm khác.

## Kết nối cổng Marketing trên website

1. Đối chiếu tên miền HTTPS đang phục vụ đúng Worker và nhóm Telegram đã kết nối với bot đó. Lấy ID nhóm có dấu âm và ID thành viên Telegram đang có vai trò `admin` trong bot ở nhóm đó. Chuẩn bị ID chủ đề nếu dùng chủ đề riêng.
2. Đăng nhập website bằng tài khoản Admin đang hoạt động có email đã xác minh. Mở `/api/auth/me` trên cùng website và lấy `user.id` của chính tài khoản đó.
3. Trong thư mục bot, kiểm tra quyền đọc của `.local` trước khi tạo khóa, nhất là trên máy Windows dùng chung. Chỉ người vận hành được đọc tệp này. Chạy `npm run setup -- --admin`. Nhập URL gốc của Worker, `user.id`, bí danh và tên hiển thị của nhóm, rồi nhập ID nhóm, quản trị viên và chủ đề. Để trống chủ đề nếu dùng kênh chung. Kiểm lại đích rồi gõ `DONG Y`.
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

Lệnh chỉ chuẩn bị tệp tại máy. Người vận hành chép Secrets và áp dụng cấu hình trên từng dịch vụ. Chạy lại lệnh sẽ hiện đích đã lưu và dùng lại khóa. Nếu đích hoặc quyền cần thay đổi, đối chiếu cấu hình của cả hai dịch vụ trước khi thay bản lưu. Giữ tệp trong thư mục chỉ người vận hành có quyền đọc và tránh đưa nội dung tệp vào Git, log hoặc ảnh chụp.

## Trước khi mở thật

Các bước dưới đây cần quyền vận hành riêng. Setup cục bộ không đăng ký webhook, đổi binding, tạo tài khoản hay gửi tin.

1. **Đúng tài khoản và kho.** Dùng binding `BOT_DB` của bot. Mã toàn số 0 là mẫu. Đối chiếu `BOT_DB_TAG` khi có. Chỉ áp dụng [lược đồ 0001](../migrations/0001_initial.sql) lên DB trống đã xác nhận. DB đã có dữ liệu cần sao lưu và đối chiếu lịch sử, số phiên bản, FTS, hàng gửi và dự trù AI trước khi chuyển.
2. **Đúng danh tính.** Đối chiếu `BOT_ID`, `BOT_USERNAME`, `BOT_WEBHOOK_URL` và `BOT_ROUTE` nếu khai báo. Đặt `BOT_SECRET`, `BOT_TOKEN` và khóa nguồn trong kho Secrets. Xem [mẫu biến](../.env.example). Không dùng khóa của website.
3. **Đúng điểm nhận.** Kiểm DNS, TLS, POST, đường dẫn và header bí mật. So với [getWebhookInfo](https://core.telegram.org/bots/api#getwebhookinfo). Nếu khác đích, dừng. Không tự thay webhook, xóa update hay bật polling song song.
4. **Đúng người.** Chỉ người thuộc `TRUSTED_ADMINS` khởi tạo nhóm bằng `/start`. Cấp vai trò bằng `/settings role ID member`, thay `member` bằng `editor`, `admin` hoặc `remove` khi cần. Khi thu hồi, kiểm cả danh sách hạ tầng và từng nhóm. Tin riêng theo `PRIVATE_MEMBERS`.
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
| Duyệt kỳ | `/delivery` → `/delivery show ID` → `/delivery approve ID` | Mặc định `review`. Đọc đủ các phần trước khi duyệt cả kỳ. `/delivery cancel ID` không thu hồi tin đã gửi. |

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
