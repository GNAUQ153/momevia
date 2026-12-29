# Kiến trúc và API Momevia

[Mã nguồn theo chức năng](#mã-nguồn-theo-chức-năng) · [Hợp đồng HTTP](#hợp-đồng-http) · [Từ bản nháp đến thiệp đã gửi](#từ-bản-nháp-đến-thiệp-đã-gửi) · [Tra lỗi API](#tra-lỗi-api)

## Mã nguồn theo chức năng

### Tìm nơi xử lý một yêu cầu

Ví dụ, để tìm đoạn mã lưu bản nháp khi trình duyệt gửi `POST /api/designs/designs/:id/save`, hãy đi theo ba bước.

1. Tra tiền tố `/api/designs` trong [máy chủ HTTP](../src/server/app.mjs) để xác định module nhận yêu cầu.
2. Tìm phần còn lại, `/designs/:id/save`, trong [routes.mjs](../src/modules/designs/routes.mjs).
3. Theo lời gọi `service.save` để xem [quy tắc lưu nháp](../src/modules/designs/designs.service.mjs). Phần đọc, ghi dữ liệu nằm ở repository tương ứng với JSON hoặc MySQL.

### Tra thư mục theo tính năng

| Chức năng | Backend trong `src/modules/` | Giao diện trong `web/js/` |
| --- | --- | --- |
| Tài khoản, phiên và quyền | `identity/`, `admin-audit/` | `features/auth/`, `features/account/`, `features/privacy/` |
| Khám phá, danh mục và tài nguyên | `studio-catalog/`, `studio-featured/`, `studio-resources/` | `features/marketing/`, `features/catalog/` |
| Thiết kế và lưu nháp | `designs/`, `studio/` | `pages/designer.js`, `features/card-studio/` |
| Phát hành, mở thiệp và hồi đáp | `gifts/`, `designs/` | `app/reader-route.js`, `features/gifts/`, `features/replies/` |
| Cộng đồng sáng tạo | `creator/` | `features/creator/` |
| Gói thiệp và đối soát | `card-plans/`, `payments/` | `features/card-plan/`, `pages/admin-card-plan.js` |
| Hỗ trợ và báo cáo | `support/`, `analytics/`, `ops-reports/` | `features/support/`, `features/analytics/`, `app/admin-sections.js` |

Creator và Gói thiệp dùng chung tiền tố `/api/designs`. Riêng thao tác phát hành dùng tiền tố `/api/gifts` và được khai báo tại `designs/routes.mjs`.

### Khởi động, giao diện và tài nguyên

- `dev.mjs` gọi [bootstrap](../src/bootstrap/start.mjs) để khởi động một tiến trình Node.js. [Máy chủ HTTP](../src/server/app.mjs) xử lý API và chuyển yêu cầu giao diện cho [máy chủ tĩnh](../src/gateway/static.mjs).
- [Điều hướng](../web/js/app/main.js) quản lý vòng đời trang. VI/EN dùng chung khóa trong [locales](../web/assets/locales/). Kiểu giao diện nằm trong [web/css](../web/css/).
- [Engine](../web/js/engines/index.js) điều phối Web Animations, Moveable và hiệu ứng hạt PixiJS hoặc DOM. Khi rời cảnh, dừng chuyển động và giải phóng tài nguyên cảnh.
- [Quy trình build](../scripts/build/web.mjs) tạo thư viện cho trình duyệt và đóng gói giao diện vào `web/assets/app/`.

## Hợp đồng HTTP

Các bảng bên dưới lược bỏ tiền tố `/api`. Ví dụ, `GET /auth/me` tương ứng với `GET /api/auth/me` trên máy chủ.

[Client](../web/js/core/api.js) tự thêm tiền tố, gửi cookie cùng origin và header `X-Momevia-Locale`. Máy chủ kiểm tra phiên, vai trò và quyền đối với từng tài nguyên.

### Tài khoản và Studio

| API | Dùng để |
| --- | --- |
| `POST /auth/login` | Đăng nhập bằng email và mật khẩu |
| `GET /auth/me` | Đọc tài khoản của phiên hiện tại |
| `GET /auth/sessions` | Liệt kê phiên đăng nhập |
| `POST /auth/sessions/revoke` | Thu hồi một phiên khác |
| `POST /auth/logout` | Đăng xuất phiên hiện tại |
| `GET /studio/drafts` | Liệt kê bản nháp |
| `GET /studio/trash` | Liệt kê mục trong thùng rác |
| `GET /studio/gifts` | Liệt kê thiệp đã gửi |
| `GET /studio/card-plan-orders` | Xem lịch sử đơn Gói thiệp |

### Bản nháp, phát hành và mở thiệp

| API | Dùng để |
| --- | --- |
| `POST /designs/designs` | Tạo bản nháp |
| `GET /designs/designs/:id` | Mở bản nháp và đọc revision |
| `POST /designs/designs/:id/save` | Lưu nội dung theo revision |
| `POST /designs/designs/:id/preflight` | Kiểm tra điều kiện phát hành |
| `POST /gifts/gifts/from-design` | Xuất bản và nhận liên kết thiệp |
| `GET /gifts/gifts/:slug` | Mở thiệp theo quyền người nhận |
| `POST /gifts/gifts/:slug/unlock` | Mở khóa thiệp bằng mật khẩu |
| `POST /gifts/gifts/:slug/replies` | Gửi lời đáp |
| `POST /gifts/gifts/:slug/rsvp` | Gửi xác nhận tham dự |
| `GET /gifts/gifts/mine/:slug/replies` | Đọc lời đáp với quyền chủ thiệp |
| `POST /gifts/gifts/mine/:slug/revoke` | Thu hồi liên kết thiệp |

### Cộng đồng, thanh toán và hỗ trợ

| API | Dùng để |
| --- | --- |
| `GET /designs/creator/features` | Đọc các tính năng cộng đồng đang bật |
| `POST /designs/designs/:id/card-plan/orders` | Tạo đơn Gói thiệp |
| `GET /designs/card-plan/orders/:id` | Đọc trạng thái đơn Gói thiệp |
| `POST /checkout/payments/webhooks/payos` | Nhận webhook thanh toán payOS |
| `POST /support/requests` | Tạo yêu cầu hỗ trợ |
| `GET /support/inbox` | Mở hộp thư hỗ trợ |
| `GET /support/admin/work-items` | Mở hàng đợi hỗ trợ của quản trị viên |

## Từ bản nháp đến thiệp đã gửi

### Lưu bản nháp

Gửi `expectedRevision` (phiên bản đang sửa), `mutationId` (mã thao tác), `title` và `document`.

| Kết quả | Cách xử lý |
| --- | --- |
| Lưu thành công | Ghi nhận `savedRevision` và `documentHash` từ phản hồi `200`. |
| Mất kết nối khi lưu | Dùng lại `mutationId` nếu gửi lại đúng yêu cầu vừa rồi. |
| `REVISION_CONFLICT` | Giữ nội dung đang soạn và tải phiên bản trên máy chủ để đối chiếu. |

### Kiểm tra và phát hành

1. Gọi `preflight` trên phiên bản vừa lưu. Nếu `canPublish=false`, xem `blockers` để biết nội dung cần sửa hoặc điều kiện Gói thiệp còn thiếu.
2. Khi đủ điều kiện, đặt `expectedRevision` bằng phiên bản vừa lưu và `expectedDocumentHash` bằng `documentHash` do `preflight` trả về.
3. Gửi hai giá trị trên cùng `designId`, `idempotencyKey` và lựa chọn chia sẻ đến `POST /gifts/gifts/from-design`.

Máy chủ trả `201` khi tạo thiệp mới và `200` khi nhận lại cùng yêu cầu đã thành công.

### Mở hoặc sửa thiệp đã gửi

Liên kết mở bản nội dung đã phát hành cùng các tệp đính kèm của bản đó. Máy chủ kiểm tra quyền mở thiệp, đọc và gửi lời đáp, hạn dùng và trạng thái thu hồi.

Để thay nội dung trên liên kết đã gửi, dùng luồng cập nhật thiệp đã gửi. Lưu bản nháp riêng chỉ cập nhật nội dung đang soạn.

Xem xử lý tại [Designs](../src/modules/designs/designs.service.mjs), [Gifts](../src/modules/gifts/routes.mjs) và [Gói thiệp](../src/modules/card-plans/index.mjs).

## Tra lỗi API

| Phản hồi | Nơi kiểm tra |
| --- | --- |
| `401`, `403` | Kiểm tra phiên hiện tại, vai trò chủ tài nguyên và quyền của liên kết theo thao tác. |
| `404`, `410` | Đối chiếu tiền tố và ID. `410` ở luồng mở thiệp báo liên kết hết hạn hoặc đã thu hồi. |
| `409` | Đọc `code` để phân biệt xung đột revision và nội dung. Tải lại dữ liệu trước khi gửi một thao tác mới. |
| `422` | Đọc `details` nếu có để tìm dữ liệu sai hoặc điều kiện phát hành chưa đạt. |
| `429` | Đọc `Retry-After` nếu có để xác định thời điểm thử lại. |

Đối chiếu cách chuyển lỗi ở [máy chủ](../src/shared/http.mjs) và [client](../web/js/core/api.js). Xem [Vận hành](OPERATIONS.md) để cấu hình dữ liệu, sao lưu và phát hành.
