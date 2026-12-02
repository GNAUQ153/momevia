# Giao diện Horizon theo mùa

Horizon là lớp giao diện dùng chung cho mọi trang **trừ Card Studio** (`body.is-designing`). Phong cách: thanh lịch (tiêu đề Fraunces), vintage (tem, dấu bưu điện, giấy kem), hiện đại (Bricolage, dải chữ chạy) và đường chân trời (bầu trời đổi theo dịp).

## Lịch mùa

`web/js/features/marketing/season-theme.js` đặt `html[data-festival]` theo giờ Việt Nam. Trong danh sách, dịp đứng trước được ưu tiên khi hai cửa sổ chồng nhau.

| Mùa (`data-festival`) | Cửa sổ |
| --- | --- |
| `valentine` | 12–15/2 |
| `womensDay` | 3–8/3 và 15–20/10 |
| `teachersDay` | 14–20/11 (thắng mùa Giáng sinh) |
| `christmas` | 10/11–26/12 |
| `newYear` | 27/12–7/1 |
| `tet` | theo năm âm lịch: 2027 (15/1–22/2), 2028 (8/1–10/2), 2029 (24/1–24/2) |
| `midAutumn` | 12 ngày trước rằm tháng Tám đến hết ngày sau rằm (2026–2029) |
| `everyday` | còn lại |

Sau năm 2029, thêm ngày Tết và rằm tháng Tám vào `lunarDays` và cửa sổ `tet` trong `campaigns`.

Xem trước một mùa trên máy phát triển: `http://localhost:4100/?seasonPreview=tet`. Tham số chỉ có hiệu lực trên `localhost`/`127.0.0.1`.

## Thành phần

- `web/css/horizon.css` được nạp sau cùng. Bảng màu mỗi mùa gồm:
  - bầu trời hero `--hz-sky-*`;
  - bầu trời dịu cho trang phụ `--hz-soft-*`;
  - bầu trời đêm cho trang đăng nhập và thẻ trích dẫn `--hz-night-*`;
  - giấy và mực `--hz-paper`, `--hz-ink`;
  - màu nhấn `--hz-accent`, `--hz-accent-2`;
  - họa tiết SVG data-URI `--hz-motif`.
- Token chung như `--color-primary` và `--app-accent` lấy theo mùa trong `body:not(.is-designing)`.
- `web/js/features/marketing/horizon.js` dựng các phần sau trên trang chủ:
  - bầu trời hero;
  - dải chữ chạy, có nút tạm dừng;
  - **Lịch của những lá thư**: 8 dịp, dịp gần nhất đứng đầu, có số ngày còn lại và liên kết tới bộ thiết kế phù hợp.
- Cách lịch dịp chuyển động:
  - Desktop từ 960 px, cho phép chuyển động: khối được ghim, cuộn dọc đổi thành trượt ngang.
  - Di động hoặc giảm chuyển động: cuộn ngang gốc có scroll-snap.
- Nội dung hero và dải chữ (`home.horizon.<mùa>.*`) đổi khi sang mùa mới mà không cần dựng lại trang. Lịch dịp được tính lại khi sang ngày mới.

## Truy cập

- Trang trí nằm trong `aria-hidden`. Bản sao thứ hai của dải chữ chạy ẩn khỏi trình đọc màn hình.
- Dải chữ có nút tạm dừng và dừng hẳn khi hệ thống bật giảm chuyển động.
- Ở chế độ ghim, khi focus vào một dịp, trang tự cuộn để dịp đó hiện trong khung nhìn.
