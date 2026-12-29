# Momevia Marketing Bot

Chọn đúng việc cần làm trước khi chạy lệnh.

| Nhu cầu | Bắt đầu ở đâu | Kết quả |
|---|---|---|
| Dùng website Momevia | `npm run dev` tại thư mục gốc website | Không cần chạy bot. Cổng Marketing trả 404 khi chưa có xác thực riêng. |
| Dùng bot trên Telegram | Nhóm đã kết nối → quản trị gửi `/start` → `/setup` | Xem hồ sơ, kênh, nguồn và lịch của nhóm. Không cần cài Node trên máy người dùng. |
| Thử bot trên máy | Chạy các lệnh bên dưới | Tin nhắn và SQLite chỉ ở bộ nhớ. Không cần token, D1 thật, webhook hay AI. |
| Chuẩn bị kết nối một nhóm | [Hướng dẫn vận hành](docs/VAN-HANH.md) | Tạo phiếu preview khi được yêu cầu. Không tự triển khai. |
| Kết nối cổng Marketing trên website | `npm run setup -- --admin` trong thư mục bot | Chuẩn bị một khóa riêng và quyền của một Admin cho đúng Worker và nhóm. [Các bước cấu hình](docs/VAN-HANH.md#kết-nối-cổng-marketing-trên-website) |

## Thử bot trên máy

Dùng Node.js từ 24.14.0. Từ thư mục gốc website, chạy trong PowerShell.

```powershell
Set-Location .\momevia-marketing-bot
npm run setup
npm run local
```

Khi thấy **MÔ PHỎNG**, nhập `/setup`, `/status` hoặc `/analyze Lời mời họp lớp`. Gõ số của nút để chọn. Gõ `exit` để thoát và bỏ dữ liệu tạm. Lần sau chỉ cần `npm run local` nếu gói đã đủ. Không cần đặt biến môi trường.

## Khi setup gặp vấn đề

| Tình huống | Xử lý |
|---|---|
| Đã dựng hoặc dùng lại kết quả cũ | Có thể mở `npm run local`. Dùng `npm run setup -- --force` khi cần dựng lại. |
| Chưa có `node_modules` | Setup thử cài ngoại tuyến từ bộ nhớ đệm npm. Nếu thiếu cache, cần chuẩn bị đúng các gói trong lockfile. |
| Có thư mục gói nhưng sai phiên bản | Dùng `npm ls fast-xml-parser esbuild`. Setup giữ nguyên thư mục và báo gói cần sửa. |
| Chỉ thiếu `esbuild` | Có thể thử nếu nạp được mã nguồn. Chưa có bản dựng mới. CI và `--force` vẫn yêu cầu công cụ dựng. |
| Thiếu thư viện đọc RSS hoặc lược đồ | Kiểm `fast-xml-parser` và `migrations/0001_initial.sql`. Khôi phục đúng thành phần trước khi chạy lại. |
| Chưa có cấu hình Cloudflare hợp lệ | Có thể thử cục bộ. Dùng `npm run diagnose` để xem phần còn thiếu trước khi kết nối. |

**Kiểm theo nhu cầu.** `npm run build` dựng Worker. `npm run demo` hoặc `npm test` chạy một kịch bản mẫu ngoại tuyến. `npm run check` dựng rồi chạy demo. Các lệnh này không kiểm giao nhận thật hoặc chạy bộ hồi quy cũ.

## Tra cứu

- [Viết nháp, xử lý xung đột và 41 trường cấu hình](docs/ideas.md)
- [Nguồn, quyền xem, AI và hạn mức](docs/sources.md)
- [Telegram, lịch, giao nhận và phục hồi](docs/VAN-HANH.md)
