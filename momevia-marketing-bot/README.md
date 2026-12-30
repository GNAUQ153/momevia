# Momevia Marketing Bot

Trong thư mục bot, chạy **`npm run setup`**. Chọn theo nhu cầu.

| Việc cần làm | Chọn trong menu | Kết quả |
|---|---|---|
| [Thử ngay](docs/KHOI-CHAY-BOT.md#may) | **1 · Thử trên máy** | Bốn nháp trong RAM. Không cần tài khoản, token hay website. |
| [Kết nối lần đầu](docs/KHOI-CHAY-BOT.md#ket-noi) | **2 · Thiết lập bot lần đầu** | Chuẩn bị phiếu Telegram. Người vận hành xác minh hạ tầng, nhóm và liên kết trước khi cho phép trả lời. |
| [Thêm nhóm](docs/VAN-HANH.md#them-nhom) | **3 · Kết nối bot đã có hoặc thêm nhóm** | Chọn lại hồ sơ trên máy, xác nhận đúng người và quyền. |
| [Sửa lỗi](docs/KHOI-CHAY-BOT.md#loi) | **4 · Kiểm tra và sửa cấu hình** | Kiểm tệp, chọn phần cần sửa hoặc kiểm riêng webhook khi có quyền. |

Mục 5 kiểm khả năng cập nhật trên máy. Mục 0 thoát. [Xem ảnh và hướng dẫn quản trị](docs/THIET-LAP.md) · [Kết quả kiểm chứng](docs/KIEM-CHUNG-THIET-LAP.md).

<details>
<summary>Đường vào cũ và lệnh cho người vận hành</summary>

**[Quản trị → Marketing Bot → Thiết lập kết nối](docs/VAN-HANH.md#thiet-lap-ket-noi)** cho phép chọn chế độ Telegram, Google Trends, AI và mức sử dụng từng nguồn theo nhóm. Xem trước rồi xác nhận trên trang. Khóa truy cập vẫn ở Worker. Không cần chuyển từng biến bật/tắt trong mẫu mới.

| Nhu cầu | Bắt đầu ở đâu | Kết quả |
|---|---|---|
| Dùng website Momevia | `npm run dev` tại thư mục gốc website | Không cần chạy bot. Cổng Marketing trả 404 khi chưa có xác thực riêng. |
| Dùng bot trên Telegram | Thành viên đã được cấp vai trò → `/setup` → **Hồ sơ nhóm** hoặc **Kênh soạn** | Xem hồ sơ, kênh, nguồn và lịch của nhóm. Không cần cài Node trên máy người dùng. |
| Thử bot trên máy | Chạy các lệnh bên dưới | Tin nhắn và SQLite chỉ ở bộ nhớ. Không cần token, D1 thật, webhook hay AI. |
| Chuẩn bị kết nối Telegram | [Hướng dẫn vận hành](docs/VAN-HANH.md) | Tạo phiếu preview khi được yêu cầu. Không tự triển khai. |
| Kết nối cổng Marketing trên website | `npm run setup admin` trong thư mục bot | Thêm hoặc cập nhật quyền cho nhiều tài khoản trên cùng Worker. [Các bước cấu hình](docs/VAN-HANH.md#kết-nối-cổng-marketing-trên-website) |

## Thử bot trên máy

Dùng cùng phiên bản Node.js như website (22 từ 22.13 hoặc 24 trở lên). Trong PowerShell, từ thư mục gốc website, chạy các lệnh sau.

```powershell
Set-Location .\momevia-marketing-bot
npm run setup
```

Nếu các gói đã có, chạy thẳng `npm run local`. Khi thấy **MÔ PHỎNG**, nhập `/setup`, `/status` hoặc `/analyze Lời mời họp lớp`. Gõ số của nút để chọn. Gõ `exit` để bỏ dữ liệu tạm.

Trong terminal, chọn 1. Khi chạy tự động không tương tác, setup giữ cách cài gói còn thiếu và thử dựng Worker. Nếu thiếu công cụ dựng, vẫn có thể chạy cục bộ khi đã có thư viện đọc RSS.

| Khi cần | Chạy trong thư mục bot |
|---|---|
| Chuẩn bị Telegram cho một hay nhiều quản trị và nhóm | `npm run setup prepare` |
| Thêm hoặc sửa liên kết Admin website với nhóm Telegram | `npm run setup admin` |
| Xem mẫu cấu hình nguồn | `npm run setup social` |
| Kiểm tra khai báo Worker trên máy | `npm run diagnose` |
| Dựng Worker | `npm run build` |
| Chạy kiểm thử và demo ngoại tuyến | `npm test` |
| Dựng và kiểm thử | `npm run check` |

Các bước chuẩn bị kết nối là tùy chọn. Lệnh chỉ ghi tệp riêng trên máy sau khi bạn xác nhận. Xem [hướng dẫn vận hành](docs/VAN-HANH.md) khi cần kết nối dịch vụ.

</details>

## Tra cứu

- [Thống kê Google Trends, nguồn tùy chọn và soạn bốn kênh](docs/THONG-KE-XU-HUONG.md)
- [Viết nháp, xử lý xung đột và 42 trường cấu hình](docs/ideas.md)
- [Kiểm chứng từng ca](docs/KIEM-CHUNG-XU-HUONG.md) và [số đo SQLite trước và sau](docs/DO-LUONG-XU-HUONG.md)
- [Nguồn, quyền xem, AI và hạn mức](docs/sources.md)
- [Telegram, lịch, giao nhận và phục hồi](docs/VAN-HANH.md)
