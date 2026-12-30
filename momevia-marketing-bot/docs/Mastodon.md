# Thống kê hashtag Mastodon

Chọn `npm run setup` → **4 → 3** để nhập máy chủ HTTPS, lượt trong ngày và thời hạn giữ. Quản trị chọn đúng máy chủ tại [bước Nguồn](THIET-LAP.md). Chỉ có tắt hoặc thống kê theo lịch. Không có nút đọc tay. Chọn **chỉ quét** nếu chưa muốn phát bản tin.

Mastodon mặc định tắt. Google Trends và bộ soạn bốn kênh hoạt động độc lập. Nguồn này chỉ cung cấp số liệu từ **một máy chủ**. Người xem không nên dùng số liệu này để mô tả xu hướng của cả Việt Nam.

## Quyền và cấu hình

Chỉ bật sau khi đã kiểm tra điều kiện sử dụng của máy chủ cho việc đọc tự động, lưu tạm, tổng hợp và chuyển kết quả tới đúng nhóm Telegram. Máy chủ phải cho phép truy cập [GET /api/v1/trends/tags](https://docs.joinmastodon.org/methods/trends/#tags) công khai. Bot không gửi cookie, token hay thông tin nhóm cho máy chủ.

Trong hồ sơ nhóm hiện có của `BOT_SOCIAL`, thêm mục `mastodon` đã được phê duyệt. Đây là ví dụ mô phỏng, dùng tên miền dành cho minh họa. Thay bằng máy chủ hợp lệ và hạn mức đã được cấp trước khi bật thật. Giữ nguyên các khóa nguồn khác.

```json
{
  "mastodon": {
    "server": "https://social.example",
    "daily": 24,
    "ttlMinutes": 120
  }
}
```

1. Khi nâng cấp, xác nhận đúng DB và bản sao lưu. [0002_trend_statistics.sql](../migrations/0002_trend_statistics.sql) đã gồm Mastodon. Thiếu bảng mới thì bot bỏ qua phần Mastodon.
2. Trong [Thiết lập kết nối](VAN-HANH.md#thiet-lap-ket-noi), chọn Mastodon trong danh sách nguồn, chọn **Thống kê hashtag** rồi xem trước và xác nhận. Danh sách nguồn cũng có thể sửa bằng `/settings source`, `/settings diff sources`, `/settings apply sources`.
3. Kiểm tra `/calendar`. Sau khi được cấp quyền, nếu muốn bật quét nền, dùng `/calendar scan on`. Lịch phát vẫn giữ trạng thái cũ.
4. Chờ mốc quét tiếp theo và mở `/stats mastodon`. Lệnh xem, nút Mastodon và `/trends refresh` đều không gọi API Mastodon.

## Đọc kết quả

Ví dụ Telegram mô phỏng

```text
MÔ PHỎNG · Mastodon · social.example
Thống kê của riêng máy chủ này. Tối đa 10 dòng theo ngày nguồn UTC.
Thu lúc 08:00 26/12/26 · Asia/Ho_Chi_Minh
2026-12-26 · #thiệp · lượt dùng 12 · tài khoản trong ngày 4
2026-12-25 · #thiệp · lượt dùng 0 · tài khoản trong ngày 0
Một tài khoản có thể xuất hiện nhiều ngày.
```

Mỗi dòng lấy từ `history.day`, `uses` và `accounts` của hashtag. Ngày nguồn theo UTC, giờ thu theo múi giờ nhóm. Các dòng mới nhất xếp trước, trong ngày ưu tiên số lượt dùng cao hơn. Quét lại chỉ cập nhật cùng hashtag và ngày. Không cộng số tài khoản của nhiều ngày để suy ra số người trong tuần. Trường thiếu được ghi là “thiếu”. Phản hồi rỗng hợp lệ được phân biệt với lỗi hoặc thiếu ngày nguồn.

## Hạn mức và quyền đã thay đổi

- Chỉ chấp nhận địa chỉ HTTPS gốc công khai, không có thông tin đăng nhập, đường dẫn riêng, truy vấn hoặc neo. Bot chặn chuyển hướng, giới hạn 5 giây và 256 KiB JSON, bỏ qua nội dung bài và URL trong kết quả.
- Các nhóm dùng cùng máy chủ chia sẻ sổ lượt 24 giờ. Bot so tổng lượt này với `daily` của nhóm đang quét, tối đa 10.000 lượt trong 24 giờ và cách nhau ít nhất một giây. Lỗi 429 áp dụng thời gian chờ của máy chủ. Lỗi 401 hoặc 403 cần kiểm tra lại chính sách truy cập công khai.
- `ttlMinutes` là số nguyên từ 1 đến 1.440. Cập nhật một dòng còn hạn không gia hạn dòng đó. Bot ngừng hiển thị khi hết hạn. Quản trị có thể xem trước và dọn các dòng hết hạn theo lô qua `/retention`.
- Đổi máy chủ, chế độ, phiên bản danh sách nguồn, vùng hoặc hạn mức sẽ tách phạm vi thống kê. Khi mất quyền, dữ liệu hết hạn hoặc có lượt quét mới thay thế, bản cũ đang chờ gửi lại sẽ bị chặn. Bot không thu hồi tin đã gửi.
- Để tắt riêng Mastodon, bỏ chọn trong `/settings source`, kiểm tra nháp và áp dụng. Nếu cần quay lui mã, tắt nguồn trước và giữ lại hai bảng `mastodon_scans`, `mastodon_days` để đối chiếu, xử lý hạn lưu trước khi quay lui. Không sửa 0001 hay xóa dữ liệu nguồn khác.

## Kiểm thử cục bộ

Trong thư mục bot chạy `node --test tests/mastodon.test.mjs`. Bộ thử dùng SQLite RAM, `SOCIAL_FIXTURES` và `SOURCE_FIXTURE` trong tiến trình mô phỏng có chặn mạng, gồm lệnh Telegram qua Worker, quét đồng thời, hai nhóm dùng chung hạn mức, lỗi HTTP, hết hạn và thu hồi quyền trước khi gửi lại.
