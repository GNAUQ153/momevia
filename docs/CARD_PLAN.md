# Gói thiệp

Gói thiệp là khoản trả một lần cho **một thiệp** (một bản thiết kế). Gói mở các tính năng mà Admin khóa và cho phép nhập danh sách người nhận. Mọi thiệp được gửi từ bản thiết kế đó dùng chung số chỗ người nhận đã mua.

## Giá mặc định

| Nội dung | Mặc định | Admin đổi được |
| --- | --- | --- |
| Gói cơ bản | 19.000đ cho 20 người nhận | Có |
| Thêm người | 9.000đ cho mỗi 10 người (từ người thứ 21) | Có |
| Người nhận tự điền tên, không mua gói | Tối đa 5 người | Có (0–100) |
| Trần mỗi thiệp | 1.000 người nhận, tối đa 100 lần thêm trong một đơn | Không |

Ví dụ: 30 người là 28.000đ, 50 người là 46.000đ, 100 người là 91.000đ.

## Tính năng bị khóa

- **Sticker**: Admin chọn từng sticker trong `/admin/card-plan`.
- **Hiệu ứng mở thiệp**: Admin chọn từng hiệu ứng.
- **Nhạc nền**: một công tắc. Công tắc này gồm nhạc nền, đĩa nhạc và khối nhạc trong trang chi tiết.
- **Nhập danh sách người nhận** (Excel/CSV): luôn cần gói.

Người gửi vẫn chọn và xem thử mọi thứ khi thiết kế. Những mục thuộc gói mang nhãn **Gói**. Gói chỉ được yêu cầu khi người gửi bấm **Gửi thiệp**.

Có ba cách điền tên người nhận:

- **Một người**: miễn phí.
- **Người nhận tự điền**: miễn phí cho 5 người đầu. Sau đó cần gói.
- **Nhập danh sách**: cần gói đủ chỗ cho cả danh sách.

## Khi nào khóa có hiệu lực

Khóa chỉ áp dụng khi **cả ba** điều kiện sau đều đúng. Nếu thiếu một điều kiện, mọi tính năng vẫn miễn phí như trước, và người gửi không bị chặn.

1. Admin đã bật **Thu phí Gói thiệp** và lưu.
2. Cơ sở dữ liệu đã có migration `031_card_plans`. Chạy bằng `npm run db:migrate`.
3. payOS đã được cấu hình trên máy chủ.

Banner ở đầu trang `/admin/card-plan` cho biết điều kiện nào còn thiếu.

## Cấu hình payOS (Railway)

Nhóm tự nhập các khóa trên Railway. Không gửi khóa qua chat hoặc lưu vào repo.

```
PAYMENT_ENABLED=true
PAYMENT_ENV=production
PAYMENT_LIVE_ENABLED=true
PAYOS_CLIENT_ID=...
PAYOS_API_KEY=...
PAYOS_CHECKSUM_KEY=...
PUBLIC_BASE_URL=https://momevia.io.vn
CHECKOUT_STORAGE=mysql
IDENTITY_STORAGE=mysql
CATALOG_STORAGE=mysql
```

Trong trang quản lý payOS, đặt Webhook URL là `https://momevia.io.vn/api/checkout/payments/webhooks/payos`. Trang `/admin/card-plan` cũng hiển thị địa chỉ này, kèm nút sao chép.

## Luồng thanh toán

1. Người gửi bấm **Gửi thiệp**. Nếu thiệp dùng mục thuộc gói, hộp **Mở khóa Gói thiệp** hiện danh sách mục đang dùng, số người nhận (nút −/+) và tổng tiền. Máy chủ tính lại số tiền khi tạo đơn.
2. Người gửi được chuyển sang payOS. Khi quay về `/studio/card-plan/<mã đơn>`, trang tự hỏi máy chủ trạng thái đơn. Máy chủ đối soát với payOS, nên trạng thái không phụ thuộc vào tham số trên URL.
3. Khi đơn đã thanh toán, nút **Tiếp tục gửi thiệp** quay lại thiệp và gửi tiếp.
4. Muốn thêm người nhận sau khi đã gửi, vào Studio › Thiệp đã gửi rồi chọn **Thêm người nhận**.

Một số trường hợp đặc biệt:

- Mỗi lần mở hộp thoại có một mã thao tác riêng, nên bấm thanh toán nhiều lần không tạo thêm đơn.
- Trong 15 phút, link payOS còn hiệu lực sẽ được dùng lại.
- Webhook đến muộn cho một đơn đã hủy vẫn được ghi nhận, nên không mất tiền của khách.

## Việc của Admin

- **Đơn gói thiệp** (`/admin/plan-orders`): lọc *Chờ thanh toán / Đã thanh toán / Cần xem lại / Đã hủy*. Nút **Đối soát** hỏi lại payOS cho đơn chưa thanh toán; mỗi đơn hỏi được một lần trong 8 giây. **Xuất CSV** xuất theo bộ lọc hiện tại, tối đa 1.000 dòng.
- **Cấp gói thủ công**: dùng khi hỗ trợ khách hoặc bù cho sự cố. Nhập mã thiết kế, số người và lý do. Lượt cấp được ghi vào nhật ký quản trị và không tính vào doanh thu.
- **Thiệp đã gửi** (`/admin/gifts`): xem mức dùng gói của từng thiệp, chặn hoặc mở lại link kèm lý do.
- Mọi lần lưu cài đặt cần chọn lý do và được ghi vào **Nhật ký quản trị**. Nếu hai Admin cùng sửa, người lưu sau được yêu cầu tải lại.

## Thử trên máy

Chạy server ở chế độ không phải production và đặt `CARD_PLAN_DEMO_PAYMENT=true` để dùng thanh toán thử. Thanh toán thử mở khóa ngay, không trừ tiền thật và được gắn nhãn *thử* trong danh sách đơn. Biến này bị bỏ qua trong môi trường production và trên Railway.
