# Khởi chạy Momevia Marketing Bot và xử lý sự cố

| Bạn cần làm gì? | Bắt đầu ở đâu? | Khi nào đã xong? |
|---|---|---|
| Thử bot trên máy | [1. Chạy trong PowerShell](#may) | Nhập ghi chú và thấy lại trong `/ideas`. |
| Dùng bot mà nhóm đã kết nối | [2. Dùng trong nhóm Telegram](#nhom) | Bot trả lời và bạn mở được hồ sơ nhóm. |
| Xem thống kê hoặc viết bài cho nhiều kênh | [Thử /stats và /content](THONG-KE-XU-HUONG.md) | Có thể mở căn cứ hoặc xem bốn nháp độc lập ngay trong mô phỏng. |
| Đưa một bot mới lên Telegram | [3. Kết nối lần đầu](#ket-noi) | Bot trả lời trong đúng nhóm, đúng chủ đề sau khi đóng PowerShell. |
| Bot không chạy, im lặng hoặc không phát đúng lịch | [4. Xử lý sự cố](#loi) | Xác định được bước lỗi, sửa và kiểm lại ngay bước đó. |

**Nếu nhóm đã dùng bot, bắt đầu từ mục 2.** Không cần lấy token, tạo bot khác hay đăng ký lại webhook cho từng thành viên.

Khi gặp lỗi, đi thẳng đến [lỗi trên máy](#loi-may), [bot im lặng](#webhook) hoặc [bản tin không đến](#ban-tin).

<a id="may"></a>
## 1. Chạy trong PowerShell

### Lần đầu trên máy của bạn

Mở PowerShell tại thư mục gốc **momevia** đã tải về. Nếu đang ở trong `momevia-marketing-bot`, bỏ qua dòng đầu. Chạy từng dòng, đọc kết quả trước khi tiếp tục.

```powershell
Set-Location .\momevia-marketing-bot
node --version
npm --version
npm pkg get name
npm run setup
```

- Tên gói phải là `"momevia-marketing-bot"`. Dùng Node.js nhánh 22 từ 22.13 trở lên hoặc Node.js 24 trở lên. Nếu chưa có, cài [Node.js LTS](https://nodejs.org/en/download) rồi mở lại PowerShell.
- Chọn **1 · Thử trên máy**. Nếu máy mới thiếu phụ thuộc, kiểm Node và cài theo tệp khóa bằng `npm ci` trong thư mục bot khi được phép tải gói. Mở lại menu. Đường tắt `npm run local` vẫn dùng được. Trong phiên tự động không TTY, setup giữ cách chuẩn bị gói và thử dựng Worker.
- Khi thấy **MÔ PHỎNG** và **Momevia · bàn làm việc nội bộ**, bot đang chờ bạn nhập lệnh ngay trong cửa sổ đó. Không cần mở website, Docker, MySQL hay cấp khóa Telegram.

### Thử ngay

Gửi `/content Thiệp mời họp lớp | cả 4 kênh | 15 giây, 2 người, không lộ mặt, 0 đồng`. Chọn số cạnh **Xem lại yêu cầu**, **Tạo 4 nháp** rồi mở một kênh. Khi thấy **4/4** và nội dung của kênh, bạn đã thử xong. Không cần kết nối tài khoản xã hội. Các lệnh bên dưới là ví dụ khác.

Nhập từng dòng sau **trong màn hình MÔ PHỎNG**. Đợi bot trả lời trước khi nhập dòng tiếp theo.

```text
/setup
/status
/analyze Lời mời họp lớp
/ideas
```

Bạn sẽ thấy ý tưởng **Lời mời họp lớp**. Nhập số của nút đang hiển thị để mở lại. Muốn thử lịch quét, nhập `/calendar scan on`, xem `/calendar`, gõ `+60` rồi xem lại `/calendar`. Với chu kỳ mặc định, lượt quét kế tiếp tiến thêm một giờ. `+60` chỉ dùng trong mô phỏng.

**Thoát bằng `exit`.** Dữ liệu thử ở trong bộ nhớ và mất khi thoát. Nếu chỉ muốn kiểm tra tự động, chạy `npm run demo` ở PowerShell. Dòng cuối có `PASS` và chương trình tự thoát. Dùng `npm run check` để dựng Worker, chạy kiểm thử và demo.

<a id="nhom"></a>
## 2. Dùng trong nhóm Telegram đã kết nối

1. Mở đúng nhóm có bot. Gửi `/start`, rồi `/setup`. Nếu có nhiều bot, gửi `/start@TenBot` với username thực của bot. Dùng tài khoản cá nhân, tránh gửi với tư cách quản trị viên ẩn danh hoặc kênh.
2. Nếu bạn chưa có vai trò, quản trị viên bot trong nhóm gửi `/settings role ID_NGUOI_DUNG member`. Thay `ID_NGUOI_DUNG` bằng ID Telegram dạng số dương của bạn. Sau đó bạn gửi lại `/start`.
3. Chọn **Hồ sơ nhóm** hoặc **Kênh soạn**. Thử `/settings fields` để xem các trường được sửa. Muốn thử viết ngay, dùng `/analyze Lời mời họp lớp` rồi `/ideas`.

**Thành viên và biên tập viên** có thể sửa 16 trường hồ sơ và kênh. Chẳng hạn, `/settings set tone thân thiện` lưu nháp của bạn. Dùng `/settings diff tone` để xem, rồi chọn `/settings apply tone` để áp dụng **cho cả nhóm** hoặc `/settings cancel tone` để bỏ nháp. Tin nhắn trong nhóm vẫn có thể được người khác đọc.

**Quản trị viên bot** quản lý quyền, nguồn, lịch, đích phát và hạn mức AI. Vai trò quản trị nhóm của Telegram và vai trò trong bot được quản lý riêng. Xem [danh sách trường và cách xử lý xung đột](ideas.md).

<a id="ket-noi"></a>
## 3. Kết nối lần đầu để bot trả lời trên Telegram

Phần này dành cho người vận hành có quyền trên bot và tài khoản Cloudflare. Worker nhận lệnh qua một địa chỉ HTTPS gọi là **webhook**. D1 lưu dữ liệu. Sau khi triển khai, Cloudflare chạy bot kể cả khi máy cá nhân đã tắt.

> **Có bot hoặc D1 đang hoạt động?** Kiểm tra địa chỉ webhook, Worker, tên và ID cơ sở dữ liệu đang dùng trước khi thay đổi. Bỏ qua các bước tạo mới. Đăng ký nhầm webhook có thể chuyển toàn bộ tin của bot sang hệ thống khác.

### 3.1. Xác định bot, quản trị viên và nhóm

Dùng bot đã được giao hoặc tạo mới bằng `/newbot` trong [@BotFather](https://t.me/BotFather). Thêm bot vào nhóm được phép kiểm thử và cho phép gửi tin. Giữ token trong kho bí mật. Không đưa token vào mã nguồn, nhóm chat, ảnh chụp hoặc lệnh lưu trong lịch sử PowerShell.

Mở PowerShell riêng trong thư mục bot. Chạy nguyên khối dưới đây để nhập token ẩn và xem thông tin. **Giữ cửa sổ này** đến hết bước 3.5. Các lệnh này gọi [Telegram Bot API](https://core.telegram.org/bots/api#getme) thật.

```powershell
$botToken = Read-Host 'BOT_TOKEN tu BotFather' -AsSecureString
function Invoke-MomeviaTelegram {
    param(
        [ValidateSet('getMe','getWebhookInfo','getUpdates','setWebhook')]
        [string]$Method,
        [hashtable]$Body = @{}
    )
    $plain = [System.Net.NetworkCredential]::new('', $botToken).Password
    try {
        $uri = "https://api.telegram.org/bot$plain/$Method"
        $json = ConvertTo-Json -InputObject $Body -Depth 5 -Compress
        $reply = Invoke-RestMethod -Method Post -Uri $uri -ContentType 'application/json' -Body $json -ErrorAction Stop
    } catch {
        $code = $_.Exception.Response.StatusCode
        throw "Telegram $Method that bai ($code). Kiem tra token, mang va tham so."
    }
    if (-not $reply.ok) { throw "Telegram $Method that bai." }
    $reply.result
}
$me = Invoke-MomeviaTelegram getMe
$me | Select-Object id, is_bot, username | ConvertTo-Json -Compress
$hook = Invoke-MomeviaTelegram getWebhookInfo
$hook | Select-Object url, pending_update_count, last_error_message
```

Giữ dòng JSON có `id`, `is_bot`, `username` để nhập ở bước 3.3. Nếu `url` đã có giá trị, đối chiếu với người đang vận hành trước khi thay đổi.

| Giá trị | Lấy ở đâu? |
|---|---|
| `BOT_ID`, `BOT_USERNAME` | `id` và `username` từ `getMe`. |
| `TRUSTED_ADMINS` | `message.from.id` của người được phép khởi tạo nhóm. Đây là số dương. |
| `CONFIRMED_CHATS` | `message.chat.id` của nhóm, giữ nguyên dấu âm. |
| `BOT_SECRET` | Tạo chuỗi ngẫu nhiên riêng bằng trình quản lý mật khẩu, ví dụ 32 ký tự gồm chữ Latin, số, `_` hoặc `-`. Bot nhận 16–256 ký tự. Dùng cùng giá trị ở Worker và `setWebhook`. |

**Nếu thiếu ID**, chỉ dùng khối dưới cho bot mới khi chưa có webhook và không có tiến trình khác đang nhận tin. Yêu cầu quản trị viên gửi `/start@TenBot` trong nhóm thử, thay `TenBot` bằng username vừa nhận. Chạy khối sau để xem ID rồi chọn đúng người và nhóm. Khi đã có webhook, lấy ID từ thông tin nhóm đã xác minh hoặc dữ liệu quản trị hiện có. Telegram không hỗ trợ [getUpdates](https://core.telegram.org/bots/api#getupdates) đồng thời với webhook.

```powershell
if ((Invoke-MomeviaTelegram getWebhookInfo).url) {
    throw 'Webhook dang hoat dong.'
} else {
    Invoke-MomeviaTelegram getUpdates | Where-Object {
        $_.message.chat.id -lt 0 -and $_.message.text -eq "/start@$($me.username)" -and -not $_.message.sender_chat
    } | ForEach-Object {
        [pscustomobject]@{ AdminId = $_.message.from.id; ChatId = $_.message.chat.id; Group = $_.message.chat.title }
    }
}
```

### 3.2. Chuẩn bị Worker và D1

Trong cửa sổ PowerShell thứ hai, tại thư mục bot, chạy `npm run check`. Sau khi kiểm thử đạt, kiểm tài khoản Cloudflare. [Wrangler](https://developers.cloudflare.com/workers/wrangler/install-and-update/) là công cụ triển khai, `npx` có thể hỏi tải gói ở lần đầu.

```powershell
npx wrangler whoami
```

Nếu chưa đăng nhập, dùng `npx wrangler login` rồi kiểm lại `whoami`. Trong trang quản trị Cloudflare, chọn đúng tài khoản và [tạo D1](https://developers.cloudflare.com/d1/get-started/) nếu chưa có. Ghi nhận tên và UUID.

Mở [wrangler.jsonc](../wrangler.jsonc) trong thư mục bot. Cấu hình mẫu có ID D1 toàn số 0, tắt `workers_dev` và chưa có tên miền. Khi triển khai lần đầu, điền giá trị của chính Worker cần chạy.

| Mục | Thiết lập |
|---|---|
| `name`, `main` | Chọn tên Worker đúng tài khoản, tránh trùng dịch vụ khác. Giữ `main` là `src/worker.mjs`. |
| `d1_databases` | Giữ `binding` là `BOT_DB`, `migrations_dir` là `migrations`. Thay `database_name` và `database_id` bằng tên và UUID vừa xác nhận. |
| Địa chỉ HTTPS | Dùng [tên miền riêng](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) đã gắn với Worker hoặc bật [`workers_dev`](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) nếu được phép mở địa chỉ đó. Chọn một cách. |
| `triggers.crons` | Giữ `["* * * * *"]` để xử lý lịch và hàng đợi mỗi phút. |
| `vars` | Dùng phiếu nhận dạng bot ở bước 3.3. Chọn chế độ theo nhóm trong [Thiết lập kết nối](VAN-HANH.md#thiet-lap-ket-noi). |

Các lệnh có `--remote` sau đây truy cập **D1 thật**. Đọc danh sách bảng và [lịch sử migration](https://developers.cloudflare.com/d1/cli-commands/) trước.

```powershell
npx wrangler d1 execute BOT_DB --remote --command "SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name"
npx wrangler d1 migrations list BOT_DB --remote
```

**Chỉ với D1 mới, trống và đúng đích**, áp dụng [0001_initial.sql](../migrations/0001_initial.sql) rồi [0002_trend_statistics.sql](../migrations/0002_trend_statistics.sql) và kiểm lại. Nếu đã có dữ liệu, sao lưu và đối chiếu [hướng dẫn nâng cấp](THONG-KE-XU-HUONG.md#nang-cap). Không chạy lại toàn bộ tệp khởi tạo để xử lý lỗi thiếu bảng.

```powershell
npx wrangler d1 migrations apply BOT_DB --remote
npx wrangler d1 migrations list BOT_DB --remote
npx wrangler d1 execute BOT_DB --remote --command "SELECT COUNT(*) AS ready FROM database_identity WHERE singleton=1"
```

Kết quả mong đợi là không còn migration chờ và `ready = 1`. Nếu đã khai báo `BOT_DB_TAG`, đối chiếu riêng với cột `tag` của dòng này.

### 3.3. Triển khai lần đầu ở chế độ xem trước

Tại thư mục bot trong cửa sổ thứ hai, kiểm lại đúng tên Worker và tài khoản rồi [triển khai](https://developers.cloudflare.com/workers/wrangler/commands/workers/). Lệnh này cập nhật dịch vụ trên Cloudflare.

```powershell
npx wrangler deploy
```

Lấy URL HTTPS của Worker đã triển khai. Chọn thêm đường nhận, ví dụ `/telegram/hook`. Nếu đã có URL thì dùng đúng URL đã được thống nhất. Đường nhận chỉ dùng chữ Latin, số, `/`, `_`, `-`, tránh `//` trong đường dẫn, không gắn query hoặc fragment. Không dùng `/internal/momevia-admin` vì đây là đường quản trị.

```powershell
npm run setup prepare
```

1. Dán **một dòng JSON** từ `getMe` ở bước 3.1. Không dán token.
2. Nhập các ID quản trị cách nhau bằng dấu phẩy, tiếp theo là các ID nhóm, giữ dấu âm. Lần chạy đầu nên chọn đúng nhóm thử.
3. Nhập URL webhook đầy đủ, ví dụ minh họa `https://bot.example.org/telegram/hook`. Thay tên miền bằng tên miền thật.
4. Đối chiếu thông tin rồi nhập `y` để lưu. Khi nhập sai, sửa ngay trường đang hỏi. Chạy lại lệnh để thay đổi, nhấn Enter để giữ gợi ý phù hợp.

**Lệnh vừa chạy chỉ tạo phiếu trên máy.** Mở riêng `.local/telegram.vars.json`. Chuyển các cặp tên và giá trị từ phiếu vào `vars` của cấu hình Worker dùng để triển khai. Giữ ID dưới dạng **chuỗi**, gồm cả `BOT_ID` và `CONFIRMED_BOT`. Nhóm mới mặc định chỉ xem trước. `BOT_ROUTE` có thể bỏ qua, nếu khai báo thì phải khớp chính xác đường dẫn của `BOT_WEBHOOK_URL`.

Chạy lại `npm run diagnose`, đọc từng dòng rồi triển khai cấu hình. Nhập hai [Secrets của Worker](https://developers.cloudflare.com/workers/configuration/secrets/) khi công cụ hỏi. Mỗi lệnh `secret put` có thể phát hành phiên bản mới ngay.

```powershell
npm run diagnose
npx wrangler deploy
npx wrangler secret put BOT_TOKEN
npx wrangler secret put BOT_SECRET
```

`BOT_TOKEN` lấy từ BotFather. `BOT_SECRET` là giá trị riêng đã tạo ở bước 3.1. Không đặt hai khóa này trong `vars`, không đưa tệp riêng, bản sao `.bak` hay cấu hình cá nhân vào Git. Khi cập nhật Worker đã có sẵn, đối chiếu biến trên Dashboard trước khi deploy để tránh ghi đè cấu hình dùng chung.

### 3.4. Nối webhook và kiểm tra chiều nhận

**Chỉ thao tác với dịch vụ thật khi được phép.** Nếu đã có kết nối trong tiến trình vận hành, chọn **4 → 2** để kiểm riêng danh tính và webhook. Chưa có webhook mới xem xét đăng ký sau khi đối chiếu đích và xác nhận riêng. Khi URL đã khớp, giữ nguyên. Khi sai hoặc chưa rõ, dừng và làm việc với chủ bot. Với bot mới, mục **g** tại bước chọn nhóm đọc một lần khi đã xác nhận chưa có webhook và không có tiến trình khác đang nhận. Gợi ý từ lệnh của quản trị đã duyệt chưa cấp quyền trong Worker.

Quay về cửa sổ PowerShell đầu tiên, vẫn ở thư mục bot. Khối sau kiểm tra đúng bot trước khi [đăng ký webhook](https://core.telegram.org/bots/api#setwebhook). Nếu đã có URL khác, dừng để xác nhận với người vận hành. Không xóa webhook hay xóa tin chờ chỉ để thử.

```powershell
$cfg = Get-Content -LiteralPath .local/telegram.vars.json -Raw -Encoding UTF8 | ConvertFrom-Json
$hook = Invoke-MomeviaTelegram getWebhookInfo
if ([string]$me.id -ne $cfg.BOT_ID) {
    throw 'Token va phieu thuoc hai bot khac nhau.'
} elseif ($hook.url -and $hook.url -cne $cfg.BOT_WEBHOOK_URL) {
    throw 'Bot dang dung webhook khac. Kiem tra lai dich.'
} elseif ($hook.url) {
    Write-Output 'Da co webhook dung dich. Giu nguyen.'
} elseif ($null -eq $hook -or $null -eq $hook.url -or (Read-Host 'Xac nhan dang ky dung dich da duyet (yes)') -cne 'yes') {
    throw 'Chua xac nhan dang ky webhook.'
} else {
    $secret = Read-Host 'Nhap lai BOT_SECRET da dat tren Worker' -AsSecureString
    if ([System.Net.NetworkCredential]::new('', $secret).Password -notmatch '^[A-Za-z0-9_-]{16,256}$') {
        throw 'BOT_SECRET sai dinh dang. Chua thay doi webhook.'
    }
    $again = Invoke-MomeviaTelegram getWebhookInfo
    if ($null -eq $again -or $again.url -cne '') { throw 'Kiem tra lai webhook. Chua dang ky.' }
    Invoke-MomeviaTelegram setWebhook @{
        url = $cfg.BOT_WEBHOOK_URL
        secret_token = [System.Net.NetworkCredential]::new('', $secret).Password
        allowed_updates = @('message','callback_query')
        drop_pending_updates = $false
    }
}
Invoke-MomeviaTelegram getWebhookInfo | Select-Object url, pending_update_count, last_error_date, last_error_message
```

Khi đăng ký mới, kiểm `True` và URL đúng. Nhờ một người thuộc `TRUSTED_ADMINS` gửi **lệnh mới** `/start@TenBot` trong nhóm thử. Ở `preview`, Telegram **chưa có lời đáp**. Sau khi liên kết ở mục 3.5, kiểm thời điểm nhận và trạng thái tại bước Telegram trong [trình hướng dẫn](THIET-LAP.md). Nếu chưa mở được cổng, người vận hành kiểm riêng theo nhóm, thành viên và chủ đề bằng `diagnose` của Worker. Các truy vấn dưới đây chỉ dành cho đối soát nâng cao tại đúng D1.

```sql
SELECT id, state, attempts, datetime(created/1000,'unixepoch') AS utc
FROM updates ORDER BY created DESC LIMIT 5;

SELECT datetime(at/1000,'unixepoch') AS utc
FROM previews ORDER BY at DESC LIMIT 5;
```

Lệnh vừa gửi cần chuyển sang `done` và có bản xem trước mới tương ứng. Với DB dùng cho nhiều nhóm, lọc thêm theo `g` của bot và nhóm cần kiểm tra. Không cần in nội dung tin hoặc khóa. Nếu thiếu một trong hai kết quả, xem [bảng lỗi webhook](#webhook).

### 3.5. Bật trả lời và xác nhận đúng nhóm

**Liên kết trước khi mở cổng.** Người quản trị Telegram đã được duyệt gửi `/start@TenBot`. Nếu dùng chủ đề riêng, gửi `/settings target here` ngay tại chủ đề đó trước khi liên kết. Kiểm lịch và tin chờ trước khi đổi đích cũ. Người vận hành [nối tài khoản Admin với nhóm](VAN-HANH.md#kết-nối-cổng-marketing-trên-website), kiểm đúng Worker, cấu hình hai phía và dịch vụ gửi mã. Tài khoản phải có email đã xác minh và quyền `open,status,content,schedule` cho nhóm này. Quyền xem tổng quan chưa đủ để bật trả lời.

Admin vào **Quản trị → Marketing Bot**, nhận mã qua email rồi mở đúng nhóm. Không thấy mục Marketing thì nhờ người vận hành kiểm tra liên kết, quyền quản trị và chủ đề. Không dùng trang này để tự cấp quyền.

1. Đối chiếu lại `CONFIRMED_BOT` trùng `BOT_ID` và `CONFIRMED_CHATS` chứa đúng ID nhóm âm. Khi được phép gửi thật, mở [Thiết lập kết nối](VAN-HANH.md#thiet-lap-ket-noi) cho đúng nhóm. Chọn **Telegram → Cho phép gửi** rồi xem trước và xác nhận. Không cần bật mạng nguồn hoặc AI để bot trả lời.
2. Quản trị viên gửi lại `/start@TenBot` rồi `/status`. Kiểm tra có lời đáp thật trong nhóm. Nhấn **Thiết lập** để thử nút bấm. Tin đã lưu ở `preview` không tự chuyển thành tin gửi thật.
3. Nếu muốn phát theo lịch, vào đúng chủ đề nhận tin. Gửi `/delivery check` trước. Nếu chưa xác nhận đích, dùng `/settings target here` rồi kiểm lại `/delivery check`. Đổi đích của nhóm đang hoạt động có thể làm mất hiệu lực lịch và các phần tin chờ ở đích cũ.
4. Khi được phép gửi một tin kiểm tra, dùng `/delivery send` **một lần**. Mở `/delivery` ở cùng chủ đề. Đối chiếu phần tin loại `test` có trạng thái **đã gửi**, mã tin và dòng **Tin thử nội bộ · Momevia** trên Telegram.
5. Đóng cửa sổ PowerShell đã nhập token khi kiểm tra xong. Bot vẫn nhận lệnh trên Worker. Cấp vai trò và thử thao tác thành viên theo [mục 2](#nhom).

**Chỉ cần trả lời theo lệnh?** Dừng ở đây. Các phần dưới là tùy chọn.

| Nhu cầu | Thao tác |
|---|---|
| Quét nền | `/calendar scan on` rồi `/calendar`. Kiểm **Lượt quét kế**. Nguồn mạng cần quyền riêng, xem [cấu hình nguồn](sources.md). |
| Phát bản tin | Xem `/calendar` và `/calendar preview daily 08:00` trước. Nếu phù hợp, đặt `/calendar daily 08:00`, kiểm cả lịch tuần rồi dùng `/calendar send on` tại đúng đích. Mặc định bản tin chờ duyệt. |
| Tạm dừng | `/pause` dừng phát theo lịch. `/pause all` dừng cả quét nền. `/resume` tiếp tục phần đã bật. Xem lại mốc bằng `/calendar`. Bot vẫn có thể trả lời lệnh và gửi tin thử. |
| Thêm quản trị viên sau khi đã liên kết | Dùng `npm run setup admin` để cập nhật `.local/marketing-admin.json`. Giữ các liên kết khác và đối chiếu cả website lẫn Worker theo [hướng dẫn cổng Marketing](VAN-HANH.md#kết-nối-cổng-marketing-trên-website). |

<a id="loi"></a>
## 4. Xử lý sự cố

<a id="loi-may"></a>
### 4.1. Lỗi trên máy hoặc khi nhập cấu hình

| Dấu hiệu | Cách xử lý và kiểm lại |
|---|---|
| Không nhận `node`, `npm` hoặc báo thiếu `node:sqlite` | Kiểm `Get-Command node -All` và `node --version`. Chọn bản Node phù hợp ở mục 1, mở lại terminal. Nếu chỉ có `ExperimentalWarning: SQLite` và chương trình vẫn chạy thì đây là cảnh báo. |
| PowerShell chặn `npm.ps1` | Dùng `npm.cmd run setup`, `npm.cmd run local` và `npx.cmd` thay cho `npx` trên Windows. Không cần đổi chính sách của cả máy. |
| `ENOENT`, thiếu `package.json`, `Missing script: local` | Kiểm `Get-Location` và `npm pkg get name`. Nếu ra tên gói website, chuyển vào `momevia-marketing-bot` rồi chạy lại. |
| Setup chỉ dựng Worker, không hỏi thông tin | Dùng đúng `npm run setup prepare` cho Telegram hoặc `npm run setup admin` cho website. Một số cách gọi PowerShell làm mất đối số bắt đầu bằng `--`. |
| `ENOTFOUND`, `ETIMEDOUT`, lỗi proxy hoặc chứng chỉ | Kiểm `npm config get registry`, chạy `npm ping` khi có mạng. Sửa mạng, proxy hoặc chứng chỉ theo cấu hình của tổ chức, rồi chạy lại setup. |
| `ERR_MODULE_NOT_FOUND`, lỗi `fast-xml-parser` hoặc `esbuild` | Kiểm `npm ls fast-xml-parser esbuild`. Chạy `npm run setup`. Nếu thiếu riêng công cụ dựng, dùng `npm install --no-save --include=dev` rồi `npm run build`. Khi cần cài lại từ lockfile, `npm ci --include=dev` thay toàn bộ `node_modules` trong thư mục bot. |
| `EPERM`, `EACCES`, không lưu được `.local` | Đóng tiến trình đang giữ tệp và kiểm quyền ghi của chính tài khoản đang chạy. Nếu tệp thay đổi lúc bạn nhập, mở lại lệnh để đọc bản mới. Không xóa khóa của người khác. |
| Dữ liệu nhập không hợp lệ hoặc trùng | Kiểm JSON `getMe` một dòng, ID người dương, nhóm âm, URL HTTPS đủ đường dẫn. Với cổng web, kiểm bí danh duy nhất theo tài khoản và chủ đề `0` nếu dùng kênh chung. |
| Thoát là mất ý tưởng hoặc không thấy tin trên điện thoại | `npm run local` dùng SQLite trong RAM và hộp tin giả. Muốn lưu bền và nhận trên Telegram, cần Worker và D1 ở mục 3. |
| `diagnose` chạy xong nhưng vẫn báo thiếu cấu hình | Đọc từng cảnh báo. Lệnh chỉ kiểm khai báo gốc trong `wrangler.jsonc`. Nó không nạp phiếu `.local`, không kiểm tra Secrets, DNS, D1 hoặc webhook thật. |
| Wrangler báo sai tài khoản, thiếu quyền hoặc không tìm thấy D1 | Dùng `npx wrangler whoami` rồi đối chiếu tài khoản đang sở hữu Worker và D1. Kiểm quyền triển khai, quyền D1 và UUID. Nếu chưa đúng, dừng trước bước ghi và nhờ người quản lý tài khoản kiểm tra. |
| `getMe` thất bại hoặc `getUpdates` không trả ID | Nhập lại token từ đúng bot. Với bot mới chưa có webhook, gửi lệnh có `@username` của bot từ tài khoản cá nhân trong nhóm và xem lại bước 3.1. Nếu có tiến trình nhận tin khác, dùng thông tin từ hệ thống đó. |

<a id="webhook"></a>
### 4.2. Bot im lặng trên Telegram

Kiểm theo thứ tự dưới đây. Sau mỗi lần sửa, gửi **một lệnh mới** từ tài khoản có quyền. Dùng [getWebhookInfo](https://core.telegram.org/bots/api#getwebhookinfo) và `npx wrangler tail` trên đúng Worker để đối chiếu thời điểm lỗi. Dừng xem log bằng Ctrl+C.

| Dấu hiệu | Cách xử lý và kiểm lại |
|---|---|
| URL trống, sai, hàng chờ tăng hoặc báo DNS/TLS | Xác nhận route HTTPS công khai đúng Worker, chứng chỉ hợp lệ và đường dẫn khớp. Kiểm tra webhook cũ trước khi thực hiện lại bước 3.4. |
| Mở bằng trình duyệt thấy 404 | Trình duyệt gửi GET. Bot nhận POST. Nếu **POST của Telegram** cũng 404, kiểm đúng đường dẫn, không có query và không trùng đường quản trị. |
| Webhook 403 | Kiểm `BOT_SECRET` trùng `secret_token`, token thuộc đúng `BOT_ID`. Khi đổi secret, cập nhật cả hai phía. |
| Webhook 400, 413 hoặc 415 | Lần lượt kiểm JSON lỗi, nội dung vượt 65.536 byte hoặc thiếu `Content-Type: application/json`. Kiểm tra proxy có làm đổi yêu cầu hay không. |
| Webhook 503, `no such table`, `already exists` | Kiểm tài khoản, binding `BOT_DB`, UUID, `BOT_DB_TAG` nếu có và migration trên DB thật. Nếu đã có bảng, đối chiếu lịch sử trước khi ghi tiếp. Không xóa DB để thử lại. |
| HTTP 204, không có dòng mới trong `updates` | Kiểm tài khoản gửi, tên bot sau `@`, quyền nhóm, tin ẩn danh. Lần đầu dùng ID thuộc `TRUSTED_ADMINS`. Tin thường trong nhóm cần trả lời tin của bot. Tin riêng cần quyền riêng và đúng đích được phép gửi. |
| HTTP 200 nhưng không có lời đáp | Kiểm `updates`, `previews` và `deliveries`. Bản cập nhật trùng ID không chạy lại. Nếu chỉ có preview, kiểm chế độ Telegram của nhóm, token, `CONFIRMED_BOT` dạng chuỗi và danh sách `CONFIRMED_CHATS`. |
| Gõ lệnh được nhưng bấm nút không chạy | Kiểm webhook nhận cả `callback_query`. Nếu nút đã cũ, mở lại `/setup` hoặc `/settings diff` để lấy nút mới. |
| Thành viên bị từ chối | Kiểm vai trò trong đúng nhóm. Quản trị cấp lại bằng `/settings role ID member` khi phù hợp. `/start` không khôi phục quyền đã thu hồi. Với lượt xóa từ phiên bản cũ, quản trị chạy lại `remove` nếu cần duy trì thu hồi. |
| Website không hiện Marketing hoặc trả 404 | Kiểm tài khoản Admin có email xác minh, khóa riêng hai phía, liên kết tài khoản–nhóm, vai trò admin trong bot và đúng chủ đề. Việc chạy riêng website không khởi động bot Telegram. |

<a id="ban-tin"></a>
### 4.3. Có lời đáp nhưng bản tin không đến

Quản trị viên vào đúng chủ đề, mở `/calendar`, `/delivery` rồi `/delivery show ID`. Thay `ID` bằng số sau dấu `#` của **phần tin**. Nếu bot hoàn toàn im lặng, dùng D1 Console để xem trạng thái mà không in nội dung tin.

```sql
SELECT id, kind, part, total, mode, state, reason, attempts, message_id
FROM deliveries ORDER BY updated DESC LIMIT 10;
```

| Dấu hiệu | Cách xử lý |
|---|---|
| Lệnh xử lý thất bại (`updates.state = failed`) | Dùng `/recover` trong cuộc trò chuyện gốc. Kiểm quyền, chế độ và lỗi trước khi thử lại lệnh. Hàng gửi được xử lý riêng trong `/delivery`. |
| Chờ duyệt (`review`) | Đọc đủ các phần trong kỳ. Khi được phép, dùng nút **Duyệt kỳ này**. Kiểm giờ im lặng, mặc định 22:00–07:00 theo múi giờ nhóm. |
| Cần sửa (`blocked`) | Xem lý do. Telegram 400 thường liên quan nội dung hoặc tham số, 401 kiểm token, 403 kiểm quyền bot trong nhóm, 404 kiểm đích gọi. Sửa nguyên nhân trước khi xác nhận gửi lại. |
| Telegram 429 hoặc `retry` | Đợi mốc thử lại. Bot tự lùi theo hạn Telegram, tối đa 5 lần thử trước khi chuyển sang `blocked`. Tránh tạo thêm kỳ để bù. |
| Đang gửi (`sending`) hoặc chưa rõ (`unknown`) | **Không bấm gửi lại ngay.** Kiểm tra tin trong Telegram trước. Nếu trạng thái là `unknown` và đã thấy đúng tin, dùng `/delivery received ID MA_TIN` với mã tin Telegram thực. Nếu chưa nhận, đối chiếu kỹ trước khi dùng nút gửi lại. |
| Lịch không chạy hoặc không quét | Kiểm [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/), múi giờ, chủ lịch còn quyền admin, mốc kế tiếp và trạng thái tạm dừng. Cron vừa đổi có thể cần tới 15 phút để có hiệu lực. `scanMinutes = 0` tắt quét nền. Lịch tạo lúc preview cần được bật phát lại khi đã cho phép gửi thật. |
| Không có dữ liệu mới | Xem `/status details`, `/setup sources` và `/browse`. Kiểm nguồn, vùng, bộ lọc và quyền đọc mạng. Thử ghi chú bằng `/analyze` để kiểm tra bot độc lập với nguồn và AI. |

**Khi cần báo lỗi**, gửi cho người phụ trách bước vừa làm, giờ và múi giờ, mã lỗi, trạng thái, ID phần tin nếu có và ảnh đã che thông tin riêng. Không gửi token, khóa webhook, mã OTP, tệp `.local` hoặc log thô. Xem thêm [vận hành và phục hồi](VAN-HANH.md).

<a id="social"></a>
## 5. Kết nối mạng xã hội

**Để kiểm tra nhóm đã kết nối nguồn nào, gửi `/setup social` trong Telegram.** Menu chỉ hiển thị cấu hình và lịch sử. Bấm **Kiểm** hoặc gửi `/trend` kèm tên nguồn mới có thể gọi API và tiêu hao hạn mức. Nếu nguồn đã sẵn sàng, đi thẳng đến [bước 5.4](#thu-social).

Bot đọc dữ liệu từ năm nguồn dưới đây. Kết quả xuất hiện trong cuộc trò chuyện nơi bạn gọi lệnh. **Người khác trong nhóm có thể đọc được.** Bot chưa tự đăng bài lên mạng xã hội hoặc tự đưa kết quả này vào `/browse`, bản tin hay AI. Muốn phát triển một ý tưởng, viết ghi chú của đội rồi gửi `/analyze` kèm mô tả.

| Muốn xem | Lệnh thử một lần | Kết quả mong đợi |
|---|---|---|
| Threads | `/trend threads 1` | Bài gần đây theo từ khóa đã duyệt |
| Instagram | `/trend instagram 1` | Bài gần đây mang hashtag đã chọn |
| Facebook | `/trend facebook 1` | Bài do Page thứ nhất trong danh sách đăng |
| TikTok | `/trend tiktok` | Hashtag thịnh hành theo vùng trong 7 ngày |
| YouTube | `/trend youtube 1` | Video mới theo từ khóa và vùng xem |

Chọn TikTok trong **Kênh soạn** chỉ thay đổi cách viết. Muốn đọc TikTok, cần kết nối **Nguồn xã hội** theo các bước sau.

### 5.1. Lấy thông tin từ nền tảng

Bắt đầu với **một nguồn** mà đội được phép sử dụng. Người vận hành chuẩn bị kết nối trên Worker. Quản trị viên bot chọn nguồn và bộ lọc cho nhóm. Thành viên đã có vai trò trong nhóm có thể xem nguồn đã kết nối.

**Threads**

1. Trong ứng dụng Meta có Threads API, cấp quyền cho tài khoản sẽ truy vấn. Lấy access token của tài khoản Threads. Kiểm tra `threads_basic` và `threads_keyword_search`. Khi quyền tìm kiếm chưa được duyệt, Meta có thể chỉ trả bài của chính tài khoản.
2. Tại `threads`, điền `account` bằng ID tài khoản dạng chuỗi, `token` bằng token vừa lấy và `queries` bằng danh sách từ khóa được duyệt. Giữ `purpose` là `manage_business_presence` nếu đúng mục đích đã được cấp phép. Xem [Threads Keyword Search](https://developers.facebook.com/docs/threads/keyword-search/).

**Instagram**

1. Dùng tài khoản Instagram Business hoặc Creator. Với luồng Facebook Login mà bot dùng, xác định Page liên kết, lấy ID Instagram và token có quyền đọc phù hợp. Trong [Hashtag Search](https://developers.facebook.com/docs/instagram-api/guides/hashtag-search/), kiểm tra quyền `instagram_basic` và tính năng **Instagram Public Content Access** đã được duyệt.
2. Tại `instagram`, điền `account` bằng ID Instagram dạng chuỗi, tránh nhầm với ID Page. Điền `token` và `queries`, ví dụ `["thiepmoi"]`. Đặt `defaults.instagram.graphVersion` đúng phiên bản Graph API đã kiểm tra với ứng dụng. Giữ hai nhãn `instagram_basic` và `instagram_public_content_access` trong mẫu của bot.

**Facebook Page**

1. Theo [hướng dẫn Pages API](https://developers.facebook.com/docs/pages-api/getting-started/), dùng tài khoản quản lý Page và truy vấn `GET /me/accounts` trong Graph API Explorer để xác định đúng Page và lấy Page access token. Đối chiếu quyền đọc [Page Feed](https://developers.facebook.com/docs/graph-api/reference/page/feed/) gồm `pages_read_engagement` và `pages_read_user_content`.
2. Điền `defaults.facebook.graphVersion`. Mỗi Page có một đối tượng trong `facebook.pages` với `account` là ID Page dạng chuỗi, `token` là token **của Page đó**, các quyền và hạn mức riêng. Muốn thêm Page thứ hai, thêm một đối tượng vào danh sách rồi dùng `/trend facebook 2`.

**TikTok**

1. Dùng ứng dụng [TikTok API for Business](https://business-api.tiktok.com/portal/docs), xác nhận tài khoản quảng cáo được phép dùng [Discovery Trending List](https://github.com/tiktok/tiktok-business-api-sdk/blob/main/python_sdk/docs/CreativeManagementApi.md#discovery_trending_list). Lấy access token đã được tài khoản đó ủy quyền.
2. Tại `tiktok`, dùng `advertiser_id` dạng chuỗi số cho `account`, điền `token`, giữ nhãn `discovery` và khai báo `regions` theo vùng được phép, ví dụ `["VN"]`. Nguồn này tra hashtag thịnh hành, không yêu cầu danh sách từ khóa.

**YouTube**

1. Trong [Google Cloud](https://developers.google.com/youtube/v3/getting-started), chọn dự án, bật **YouTube Data API v3**, mở **Credentials** để tạo hoặc lấy API key được phép gọi [search.list](https://developers.google.com/youtube/v3/docs/search/list).
2. Tại `youtube`, điền `account` bằng mã dự án ổn định để bot gộp hạn mức, `token` bằng API key, `queries` bằng các từ khóa được duyệt. Chỉ xác nhận mức sử dụng khi được phép lưu và chuyển tiếp theo [chính sách YouTube](https://developers.google.com/youtube/terms/developer-policies). Muốn thống kê cần thêm quyền tính chỉ số dẫn xuất.

### 5.2. Chuẩn bị cấu hình cho đúng nhóm

Trong `npm run setup`, chọn **4 → 3**, chọn nhóm và một nguồn. Điền các trường theo hướng dẫn. Với Facebook chọn từng Page hoặc thêm Page mới. Kiểm nhãn, phiên bản, vùng, truy vấn, hạn mức và thời hạn trước khi đồng ý lưu mẫu. Nhập bí mật riêng tại hạ tầng theo mục 5.3. Không đưa dữ liệu có khóa trở lại tệp mẫu. Phần sau mô tả định dạng để người vận hành đối chiếu.

Trong thư mục `momevia-marketing-bot`, chạy lệnh sau để **in mẫu JSON trống** cho năm nguồn và [Mastodon](Mastodon.md). Lệnh không hỏi token và không thay đổi Worker.

```powershell
npm run --silent setup social
```

Nếu đã chạy `npm run setup prepare`, bạn có thể mở `.local/social.template.json`. Công cụ giữ lại mẫu cũ khi tệp đã tồn tại. Kiểm tra khóa nhóm, nhất là khi vừa đổi bot.

- **Khóa nhóm** có dạng `<bot_id>:<chat_id>`. Ví dụ giả định bot `123456`, nhóm `-987654` thì khóa là `"123456:-987654"`. Không thêm ID chủ đề. Nếu có nhiều nhóm, mỗi nhóm là một khóa riêng ở cấp ngoài cùng, cùng cấp với `defaults`.
- **Thông tin dùng chung** nằm ở `defaults`. Mẫu mới tự dùng chung các trường kỹ thuật như `scopes`, `purpose` và `graphVersion` tùy nguồn. Giá trị riêng ghi đè giá trị chung, kể cả chuỗi rỗng. Với Instagram và Facebook, phiên bản có dạng `vSỐ.SỐ`, thay bằng phiên bản ứng dụng thực sự hỗ trợ.
- **Thông tin riêng** gồm `account`, `token`, danh sách truy vấn, quyền và hạn mức. Nhập token nguyên giá trị, không thêm tiền tố `Bearer`. Mỗi mục Facebook đặt các trường này bên trong `pages`.
- **Quyền** được xác nhận theo từng kết nối tại [Thiết lập kết nối](VAN-HANH.md#thiet-lap-ket-noi). Lựa chọn trên giao diện không cấp quyền tại nhà cung cấp.
- **Hạn mức** dùng `daily` là số nguyên dương, tính theo số lần gọi HTTP trong 24 giờ gần nhất. Các nhóm dùng chung nguồn và `account` dùng chung số lượt đã tiêu thụ. `daily: 0` ngừng truy vấn mới. Chọn **Xem theo yêu cầu** khi thử bằng tay.

Ví dụ cấu trúc cho **một nhóm chỉ dùng Threads** sau khi đã có đủ quyền. Thay các giá trị trong dấu `< >`, từ khóa và hạn mức bằng thông tin đã duyệt. Nếu Worker đã có nhóm khác, chỉ ghép phần cần thêm vào cấu hình hiện hành.

```json
{
  "<bot_id>:<chat_id>": {
    "threads": {
      "account": "<ID_TAI_KHOAN_THREADS>",
      "token": "<TOKEN_THREADS>",
      "purpose": "manage_business_presence",
      "scopes": ["threads_basic", "threads_keyword_search"],
      "queries": ["thiệp mời"],
      "daily": 5
    }
  }
}
```

### 5.3. Đặt Secret trên Worker và chọn mức truy cập trong Quản trị

1. Mở đúng tài khoản Cloudflare và Worker đã kết nối với nhóm ở mục 3. Lấy bản cấu hình hiện hành từ nơi đội lưu bí mật trước khi cập nhật. **Ghi `BOT_SOCIAL` sẽ thay toàn bộ giá trị cũ.** Giữ các nhóm, Page và nguồn khác đang hoạt động.
2. Trong **Settings → Variables and Secrets** của Worker, tạo hoặc cập nhật một **Secret** tên `BOT_SOCIAL`. Giá trị là toàn bộ đối tượng JSON đã điền, không bọc thêm dấu nháy. Có thể dùng `npx wrangler secret put BOT_SOCIAL` và nhập JSON một dòng khi công cụ hỏi. [Cloudflare lưu ý](https://developers.cloudflare.com/workers/configuration/secrets/) lệnh này có thể triển khai ngay phiên bản mới.
3. Trong **Quản trị → Marketing Bot → Thiết lập kết nối**, chọn nhóm và mức dùng cho đúng nguồn, kiểm tra thay đổi rồi xác nhận. Quyền đọc RSS, Telegram và AI độc lập.
4. Dùng `/setup social` trong nhóm. Nếu hiện **Chưa chọn nguồn**, làm bước 5.4. Nếu hiện **Chưa đủ điều kiện kiểm tay**, đọc chi tiết ngay sau tên nguồn.

Không dán token vào Telegram, `wrangler.jsonc`, mã nguồn hoặc ảnh chụp. `npm run local` dùng dữ liệu giả. Worker ở `preview` vẫn có thể gọi API thật khi đã mở mạng, nhưng phản hồi lưu ở D1. Muốn xem kết quả trong Telegram, cần hoàn tất [kết nối và bật trả lời](#ket-noi).

<a id="thu-social"></a>
### 5.4. Chọn nguồn và kiểm tra từ Telegram

Quản trị viên vào đúng nhóm, gửi `/settings source`, chọn **Thêm** cạnh nguồn cần dùng, kiểm tra `/settings diff sources` rồi gửi `/settings apply sources`. Nếu nguồn đã được chọn, giữ nguyên. Dùng menu này để tránh vô tình thay toàn bộ danh sách nguồn của nhóm.

Với Threads hoặc YouTube, dùng `keywords`. Với Instagram, dùng `hashtags`. TikTok và YouTube dùng `region`. Facebook lấy danh sách Page từ Secret. Xem giá trị đang dùng bằng `/settings show keywords`, `/settings show hashtags` hoặc `/settings show region`.

Ví dụ cho **nhóm mới** dùng Threads và Instagram, mỗi dòng là một tin. Chỉ nhập các trường cần thiết. Lệnh `set` tạo nháp chứa **toàn bộ danh sách mới**, nên giữ lại những mục cũ còn dùng.

```text
/settings set keywords ["thiệp mời"]
/settings diff keywords
/settings apply keywords
/settings set hashtags ["thiepmoi"]
/settings diff hashtags
/settings apply hashtags
/setup social
```

- Từ khóa hoặc hashtag phải khớp mục trong `queries` của đúng nguồn. Bot bỏ dấu `#` ở đầu và khoảng trắng hai đầu, vẫn phân biệt hoa thường. Threads và YouTube dùng chung danh sách `keywords` của nhóm.
- Khi xem tay bot có thể dùng `queries` nếu nhóm chưa từng áp dụng trường tương ứng và không có chiến dịch hiệu lực. Đã lưu `[]` nghĩa là chủ động tắt kế thừa. Kiểm tra cả bộ lọc của chiến dịch khi kết quả khác dự kiến.
- Nếu cần đổi vùng đã duyệt, ví dụ Việt Nam, gửi `/settings set region VN`, xem `/settings diff region` rồi `/settings apply region`. Vùng này cũng ảnh hưởng RSS.

**Kiểm thành công qua ba dấu hiệu**

1. `/setup social` báo có lựa chọn **đủ cấu hình kiểm tay**. Mốc này mới kiểm tra cấu hình.
2. Bấm **Kiểm** hoặc dùng một lệnh ở bảng đầu mục 5. Phản hồi có tên nguồn và **Thu lúc** cho biết bot đã đọc được phản hồi hợp lệ. Dòng **Trang này chưa có mục phù hợp** nghĩa là lần đọc trả về 0 mục sau lọc.
3. Khi cần xác nhận có dữ liệu thực, đối chiếu một kết quả với bài gốc hoặc mã hashtag. Kiểm tra `/status details` để xem lượt trước. Với nguồn có phân trang, chỉ dùng `/trend threads 1 next` khi bot gợi ý. Thay tên nguồn và số thứ tự theo lệnh trên màn hình.

### 5.5. Quét định kỳ, xem bản lưu và tắt nguồn

- Khi đã được phép quét tự động, chọn **Quét theo lịch** hoặc **Quét và thống kê** cho đúng nguồn hoặc Page. Với Threads, Instagram và YouTube, áp dụng danh sách từ khóa hoặc hashtag của nhóm. Danh sách kế thừa chỉ dùng để xem tay.
- Quản trị kiểm `/settings show scanMinutes` lớn hơn 0, dùng `/calendar scan on` rồi xem **Lượt quét kế** trong `/calendar`. Không cần bật lịch phát. Mỗi lượt, bot chọn luân phiên một mục cho mỗi nguồn. Chủ lịch phải còn quyền quản trị. Lệnh `/trends refresh` cũng dùng quy tắc `auto` cho mạng xã hội và có thể quét các nguồn khác. Dùng `/trend` kèm tên nguồn khi chỉ muốn kiểm tra một kết nối.
- Sau lượt quét, mở `/setup social` để xem lựa chọn nào còn bản tự động. Ví dụ `/trend threads 1 saved` đọc bản quét tự động của mục 1, không gọi lại API. Bản lưu có hạn bằng chu kỳ quét cộng 15 phút, tối đa 24 giờ. Phiên xem tay để chuyển trang có hạn 15 phút.
- Muốn dừng quét nền của riêng một nguồn, chuyển về **Xem theo yêu cầu** hoặc **Tắt**. Muốn bỏ nguồn khỏi nhóm, dùng `/settings source` → **Bỏ** → `/settings diff sources` → `/settings apply sources`. Khi thu hồi kết nối, gỡ đúng hồ sơ hoặc token và thu hồi quyền ở nhà cung cấp nếu cần. Tin đã chuyển vào Telegram vẫn còn.

### 5.6. Lỗi thường gặp khi kết nối mạng xã hội

| Dấu hiệu | Cách xử lý và kiểm lại |
|---|---|
| Báo thiếu `SOURCE_FIXTURE` hoặc `SOCIAL_FIXTURES` | Đang ở chế độ mô phỏng. Kiểm tra bằng Worker thật đã cấu hình. Không nhập token thật vào bộ mô phỏng. |
| Mạng nguồn đang tắt, thiếu `BOT_SOCIAL` hoặc JSON sai | Kiểm tra đúng Worker, mức quyền nguồn, Secret và cấu trúc JSON. Không gửi JSON có khóa lên trang kiểm tra công khai. |
| Chưa có hồ sơ riêng hoặc nguồn đang tắt | Kiểm chính xác dấu âm của ID nhóm, khóa `bot_id:chat_id`, tên nguồn viết thường và danh sách đã áp dụng trong `/settings show sources`. |
| Thiếu `scopes`, `graphVersion`, `purpose` hoặc quyền lưu | Đối chiếu quyền tài khoản thực và bước 5.1. Kiểm thông số dùng chung, giá trị trống ghi đè và từng phần tử trong `facebook.pages`. |
| Không khớp `queries` hoặc không đúng vùng | Kiểm từ khóa đang áp dụng, chiến dịch, thứ tự mục, chữ hoa thường, `region` và `tiktok.regions`. Mở lại `/setup social` sau khi đổi cấu hình. |
| 401, 403 hoặc yêu cầu cấp lại quyền | Xác minh token chưa hết hạn, đúng ứng dụng, đúng tài khoản hoặc Page. Cấp lại ở nền tảng, cập nhật Secret rồi thử một lần. |
| 429, hết lượt hoặc vừa truy vấn | Đợi đến mốc bot báo. Instagram có thể dùng hai lượt cho một trang để tra ID hashtag rồi đọc bài. Kiểm cả giới hạn 30 hashtag khác nhau trong 7 ngày và lượt dùng chung giữa các nhóm. |
| Bị chuyển hướng hoặc sai định dạng phản hồi | Kiểm phiên bản API và địa chỉ mà [bộ kết nối](../src/sources/providers.mjs) đang gọi. Chẳng hạn, mã Threads đang gọi `graph.threads.net/keyword_search` trong khi [ví dụ của Meta](https://developers.facebook.com/docs/threads/keyword-search/) dùng `graph.threads.com/v1.0/keyword_search`. Bot từ chối chuyển hướng. Nếu gặp lỗi này, báo người phụ trách mã nguồn kiểm tra trước khi đổi token. |
| Xem tay được nhưng `saved` trống | Kiểm quyền quét theo lịch, danh sách nhóm đã áp dụng, lịch quét, `/pause all`, thời hạn và đúng số lựa chọn. Lượt xem tay không tạo bản `saved`. |
| Nguồn có kết quả nhưng `/today` không đưa vào bản tin | Đây là phạm vi hiện tại của bot. Dùng `/trend` để xem và `/analyze` với ghi chú do đội tự viết. Xem thêm [nguồn, quyền và hạn mức](sources.md). |

<a id="xu-huong"></a>
## 6. Đọc xu hướng mới nhất qua hình minh họa

**Muốn biết người Việt đang tìm gì?** Bắt đầu với [Google Trends RSS Việt Nam](https://trends.google.com/trending/rss?geo=VN). Bot đọc trực tiếp nguồn công khai này mà không cần đăng nhập Google, tạo API key hay bật AI. Đường dẫn trên mở ra dữ liệu XML. Nếu muốn xem trên trình duyệt, mở [Google Trends Việt Nam](https://trends.google.com/trending?geo=VN).

**Muốn xem bài mới trên một mạng xã hội?** Người vận hành thiết lập quyền API một lần cho nguồn và nhóm tương ứng theo [mục 5](#social). Thành viên đã có vai trò trong bot dùng ngay lệnh Telegram, không cần cung cấp mật khẩu hoặc tài khoản mạng xã hội cá nhân.

| Bạn cần xem | Cần chuẩn bị cho bot | Cách đọc kết quả |
|---|---|---|
| Tìm kiếm đang tăng ở Việt Nam | Chọn `rss`, vùng `VN`, bật quyền đọc mạng | `/setup check rss` rồi `/browse` |
| Bài mới trên Threads hoặc Instagram | Tài khoản và ứng dụng Meta có quyền tìm từ khóa hoặc hashtag | `/trend threads` hoặc `/trend instagram` |
| Bài của Facebook Page do đội quản lý | Token và quyền đọc đúng Page | `/trend facebook` |
| Hashtag TikTok thịnh hành theo vùng trong 7 ngày | Tài khoản quảng cáo có quyền Discovery | `/trend tiktok` |
| Video YouTube mới theo từ khóa | Dự án Google Cloud có YouTube Data API, API key và quyền lưu, chuyển tiếp phù hợp | `/trend youtube` |

Các hình bên dưới dùng trích đoạn từ phiên chạy thử với dữ liệu mẫu. Giao diện Telegram được minh họa lại để làm nổi bật nút cần chọn. Thời gian, từ khóa và số lượng trong hình chỉ dùng làm ví dụ.

### 6.1. Phân biệt dữ liệu mẫu trên máy

Nếu thấy **MÔ PHỎNG** trong PowerShell, bot đọc [tệp RSS mẫu](../fixtures/rss.xml). Dù quét lại nhiều lần, danh sách này vẫn là dữ liệu thử. Để đọc nguồn thật trong nhóm, dùng Worker đã kết nối ở [mục 3](#ket-noi).

![PowerShell chạy npm run local. Dòng MÔ PHỎNG và các nhãn mô phỏng trong kho cho biết bot đang đọc dữ liệu mẫu.](hinh/01-mo-phong.png)

<a id="quet-ngay"></a>
### 6.2. Quét Google Trends Việt Nam ngay trên Telegram

1. **Quản trị** chọn **Google Trends RSS → Đọc RSS** trong [Thiết lập kết nối](VAN-HANH.md#thiet-lap-ket-noi). Không cần điền `BOT_SOCIAL` nếu chỉ đọc Google Trends.
2. **Quản trị viên bot** dùng `/settings show sources` và `/settings show region`. Nếu đã có `rss` và `VN`, chuyển thẳng đến bước 3. Nếu thiếu RSS, mở `/settings source`, chọn **Thêm rss** rồi `/settings apply sources`. Nếu cần đổi vùng, dùng `/settings set region VN` rồi `/settings apply region`. Thay đổi vùng cũng ảnh hưởng TikTok và YouTube.
3. **Thành viên nhóm** mở `/setup sources` và nhấn **Quét Google Trends**. Hoặc gửi ba lệnh sau, mỗi dòng một tin. Chỉ cần chọn một trong hai cách quét.

```text
/setup check rss
/status details
/browse
```

![Trong menu Nguồn dùng cho bản tin, kiểm tra vùng VN, chọn Quét Google Trends rồi mở Xem kho nguồn.](hinh/02-quet-google-trends.png)

**Cách biết bot vừa đọc được dữ liệu mới**

- Sau `/setup check rss`, tìm dòng **vừa đọc … mục từ nguồn HTTP**. Đây là số mục nguồn trả về. Một mục đã lưu cũng có thể xuất hiện lại trong lần đọc mới.
- Trong `/status details`, đối chiếu **vùng VN**, **HTTP thật**, trạng thái lượt trước, thời gian kiểm tra và lần thành công gần nhất. Nếu có lỗi hoặc báo đang xử lý lô cũ, kho vẫn có thể hiển thị dữ liệu từ lần trước.
- `/browse` hiển thị tối đa 10 mục trong kho, có thể gồm ghi chú và lịch dịp. Tìm các dòng **Google Trends**. Muốn tạo gợi ý riêng từ dữ liệu RSS đã lưu, dùng `/trend rss`. Gợi ý được xếp theo độ phù hợp, không bảo đảm mới nhất đứng đầu.
- Dùng `/trends refresh` khi muốn quét nhiều nguồn và tạo gợi ý trong cùng một lệnh. Lệnh này có thể dùng hạn mức của nguồn xã hội đã cho phép tự động và AI nếu đã bật.

### 6.3. Theo dõi tự động mà không bật phát bản tin

[Google cho biết](https://support.google.com/trends/answer/3076011?hl=vi) trang Đang thịnh hành làm mới trung bình khoảng 10 phút một lần. Feed RSS có thể trả lại cùng danh sách ở nhiều lần đọc. **Khoảng cách giữa các lượt quét không phải giới hạn tuổi của tin.**

Bot mặc định dùng chu kỳ 60 phút khi bật quét nền. Muốn thử chu kỳ 15 phút, quản trị viên gửi lần lượt các lệnh dưới đây. Chu kỳ này áp dụng cho các nguồn được chọn và đủ quyền quét tự động của cả nhóm.

```text
/settings set scanMinutes 15
/settings apply scanMinutes
/calendar scan on
/calendar
```

![Ví dụ quản trị viên đặt chu kỳ 15 phút, áp dụng, bật quét nền rồi kiểm tra mốc kế tiếp chuyển từ 07 giờ 15 sang 07 giờ 30.](hinh/03-lich-quet.png)

- Đến mốc tiếp theo, dùng `/status details` để kiểm tra lượt quét có thành công hay không. `/calendar` cho biết lịch, không xác nhận Google đã trả dữ liệu.
- Nếu chỉ muốn xem tin gần đây, quản trị viên có thể đặt `lookbackHours` thành `24` và `allowStale` thành `false` bằng `/settings set` rồi `/settings apply` cho từng trường. Kiểm tra trước khi đổi vì bộ lọc áp dụng cho kho chung. Mặc định là 72 giờ và vẫn hiển thị mục cũ có nhãn.
- Muốn dừng quét nền, dùng `/calendar scan off`. Muốn bot tự gửi bản tin vào nhóm, xem [bước 3.5](#ket-noi) về xác nhận đích và bật lịch phát riêng.

### 6.4. Kiểm tra một mạng xã hội đã kết nối chưa

Gửi `/setup social`. Ví dụ bên trái cho thấy nhóm đã chọn Threads nhưng Worker thiếu cấu hình. Bên phải cho thấy bot đã có đủ trường để thử gọi API. Chỉ sau khi bấm **Kiểm Threads** hoặc gửi `/trend threads` và đọc kết quả, bạn mới biết lần gọi thực tế có thành công hay không.

![So sánh hai trạng thái Threads trong menu Nguồn mạng xã hội. Khi thiếu BOT_SOCIAL cần cấu hình trên Worker, khi đủ điều kiện sẽ có nút Kiểm Threads.](hinh/04-kiem-tra-social.png)

**Nếu bot không hiện xu hướng như mong đợi**

| Hiện tượng | Cách xử lý |
|---|---|
| Không có nút **Quét Google Trends** | Xem lại nguồn `rss` và quyền đọc mạng ở [bước 6.2](#quet-ngay). Nếu nút ghi **Thử RSS mô phỏng**, bạn đang dùng dữ liệu mẫu. |
| Google yêu cầu đăng nhập, xác nhận hoặc giới hạn lượt đọc | Bot dừng lượt đọc đó. Không gửi mật khẩu hoặc cookie vào Telegram. Xem thời gian thử lại và lần thành công gần nhất trong `/status details`. Trong lúc chờ, có thể xem trang Google Trends và dùng `/analyze` với ghi chú của đội. |
| Quét thành công nhưng kho không có mục mới | Kiểm tra xem nguồn có trả lại mục cũ, có mục đang chờ xử lý hay bị lọc theo vùng, độ mới và danh sách loại trừ. Xem `/status details`. |
| Có bài ở `/trend threads` nhưng không thấy trong bản tin | Nguồn mạng xã hội có luồng xem riêng. Bot hiện dùng Google Trends, lịch dịp và ghi chú cho kho bản tin. Xem [cách kiểm tra từng kết nối](#thu-social). |
