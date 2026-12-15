# API Momevia

Các đường dẫn dưới đây tương đối với `/api` trên cùng origin với ứng dụng. Các cổng service riêng chỉ dùng cho topology legacy.

| Method | Endpoint | Quyền | Mô tả |
| --- | --- | --- | --- |
| GET | `/auth/providers` | Public | Trạng thái cấu hình OAuth |
| GET | `/auth/me` | Public | Người dùng hiện tại hoặc null |
| POST | `/auth/sessions/renew` | Cookie phiên còn hạn | Khi người dùng thao tác trên tab đang hiển thị, gửi `{ expectedUserId }` để kiểm tra tài khoản. Chỉ gia hạn phiên của cookie hiện tại lên 7 ngày, tối đa mỗi giờ một lần. Trả `renewAfterSeconds` và cập nhật cookie HttpOnly khi cần. |
| POST | `/auth/register` | Public | Đăng ký email: `name`,`email`,`password`,`confirmPassword`; 201 + session |
| POST | `/auth/login` | Public | Đăng nhập email: `email`,`password`; 200 + session |
| POST | `/auth/demo` | Dev only | Đăng nhập demo; body: `name`, `deviceId` |
| POST | `/auth/demo-admin` | Dev only | Admin demo; body: `code` |
| POST | `/auth/logout` | Login optional | Xóa cookie |
| GET | `/auth/admin/users` | Admin | Danh sách tài khoản công khai, không trả passwordHash |
| POST | `/auth/admin/users/:id/role` | Admin | Đổi role tài khoản đích: `sender` hoặc `admin` (role Creator đã gỡ, gửi `creator` trả 400) |
| GET | `/auth/google` | Public | Chuyển hướng OAuth Google |
| GET | `/auth/google/callback` | OAuth callback | Đổi authorization code |
| GET | `/auth/zalo` | Public | Chuyển hướng OAuth Zalo v4 |
| GET | `/auth/zalo/callback` | OAuth callback | Đổi code với PKCE |
| GET | `/gifts/gifts/mine` | Login | Món quà của bản thân |
| GET | `/gifts/gifts/:slug` | Public with secret slug | Xem quà |
| GET | `/gifts/gifts/:slug/photo` | Public with secret slug | Ảnh của quà |
| GET | `/gifts/gifts/:slug/replies` | Public with secret slug | Danh sách hồi đáp |
| POST | `/gifts/gifts/:slug/replies` | Public with secret slug | Gửi phản hồi: `name?`,`message` |

- Endpoint `/internal/...` chỉ được gọi từ service cùng máy kèm header `x-service-key`, không được proxy từ Gateway.
- Gateway chặn namespace nội bộ và bỏ `x-service-key` do client cung cấp trước khi proxy API công khai.
- Gateway ghi đè `X-Forwarded-For` bằng IP socket; Gifts/Support chỉ nhận một IP hợp lệ từ proxy loopback. Nếu thêm reverse proxy phía trước Gateway, cần cấu hình trust chain riêng để giữ IP người dùng cuối.
- Hạn mức theo tiến trình: 3 replies/quà/IP/phút, 5 phiếu hỗ trợ/IP/10 phút; tổng 300 replies/phút và 60 phiếu hỗ trợ/phút. Limiter dùng tối đa 10.000 shard hash có khóa, va chạm chia sẻ quota bảo thủ; không dùng LRU xóa quota còn hiệu lực. Đây không phải limiter phân tán.
- Xác thực: login 20 lần/IP/15 phút và 10 lần/email/15 phút; register 10 lần/IP/10 phút; demo-admin 3 lần/IP/15 phút khi demo được bật; demo 20 lần/IP/10 phút. Tổng 300 lần thử/phút/process; tính mọi lần thử, không riêng lần sai. Trả `429` và `Retry-After` khi vượt giới hạn.
- `POST /api/auth/logout` thu hồi phiên hiện tại tại Identity; token đã thu hồi không gọi được API cần đăng nhập ở service khác. Phiên khác trên cùng tài khoản vẫn còn hiệu lực. JWT cũ chưa được ghi nhận trong kho phiên yêu cầu đăng nhập lại.
- `POST /internal/session` chỉ cho service dùng khóa nội bộ; Gateway chặn namespace này. Trả trạng thái phiên cùng role hiện tại từ Identity, không sử dụng role JWT cũ làm nguồn quyết định duy nhất.
- Mỗi tài khoản có một role. Chỉ Admin được đổi role qua API quản trị. Khi còn duy nhất một Admin, thao tác trả 409 nếu thao tác làm mất Admin cuối. Khi còn Admin khác, Admin có thể tự hạ quyền. Request tiếp theo đọc role hiện hành. Đổi quyền tài khoản đích không cấp phiên của tài khoản đó.
- `GET /api/auth/admin/role-history` trả cho Admin hiện hành các lần thay đổi thành công trong 90 ngày gần nhất, gồm ID người thao tác, ID tài khoản đích, role trước/sau và thời gian UTC. Gọi lại cùng role không tạo thêm nhật ký. Lịch sử hết hạn bị loại khỏi kết quả ngay tại mốc 90 ngày và được dọn khi Identity khởi động, sau đó mỗi giờ.
- POST JSON yêu cầu `application/json`; riêng canvas image upload dùng binary `image/png|image/jpeg|image/webp` với giới hạn 2 MiB và `X-Mutation-Id`. Mọi POST giữ kiểm tra Origin nếu browser gửi Origin.

## Canvas Sender và payment v1.1

Các path dưới đây tương đối với `/api`. Methods vẫn GET/POST; error mới giữ `error` legacy, thêm `code`, `message`, `details` an toàn. `409` giữ local, không tự ghi chồng revision. List trả metadata allowlist, không trả draft/snapshot/storage metadata riêng.

| Method | Endpoint | Quyền / body chính |
| --- | --- | --- |
| GET | `/designs/health` | Readiness/capability/profile, không secrets |
| GET | `/designs/designs?offset=0&limit=50` | Owner list; limit1–100, trả designs/nextOffset |
| POST | `/designs/designs` | Owner; source blank/template, presetId?, title?, mutationId UUID; source/version/policy do server xác lập; replay theo owner/key/hash |
| GET | `/designs/designs/:id` | Owner detail, revision/documentHash/document/policy UI |
| POST | `/designs/designs/:id/save` | Owner; expectedRevision, mutationId, title, document; ACK designId/mutationId/savedRevision/documentHash/replayed |
| POST | `/designs/designs/:id/duplicate` | Owner; mutationId, giữ nguồn/quyền, remap IDs/targets |
| POST | `/designs/designs/:id/archive` | Owner; tombstone, không xóa quà/ảnh đã pin |
| POST | `/designs/designs/:id/assets` | Owner; raw binary image + X-Mutation-Id; asset DTO ready, không path/base64 |
| GET | `/designs/designs/:id/assets/:assetId` | Owner private bytes; guest/B trả401/404 |
| POST | `/designs/designs/:id/preflight` | Owner; expectedRevision; allowed/needs_template_license/denied hoặc unavailable503, node blockers/hash; không charge/publish |
| POST | `/gifts/gifts/from-design` | Owner; designId/expectedRevision/expectedDocumentHash/idempotencyKey và access.open/send/read; 201 mới/200 replay, request khác cùng key trả 409 |
| GET | `/gifts/gifts/:slug/assets/:assetId` | Public gift pin + TTL; không login; không phải endpoint owner library |
| POST | `/checkout/payments/webhooks/payos` | Chữ ký payOS; chỉ còn phục vụ Gói thiệp (giữ URL cũ đã đăng ký với payOS) |

Document/schema v1 và canonical hash giữ array order, sắp xếp object keys; `sha256:` digest UTF-8. `expectedDocumentHash` chỉ là điều kiện so khớp, không cấp quyền. Quy tắc data/source/budget và rollout tại [CANVAS_SENDER_GUIDE](CANVAS_SENDER_GUIDE.md).

## Admin và quản lý quà

| Method | Endpoint | Quyền / mô tả |
| --- | --- | --- |
| GET | `/gifts/gifts/:slug/status` | Người có quyền mở quà; 410 khi hết hạn hoặc thu hồi |
| GET | `/gifts/gifts/mine/:slug` và `/replies` | Chủ quà; link và hộp thư |
| POST | `/gifts/gifts/mine/:slug/revoke` | Chủ quà; thu hồi link, gọi lặp ổn định |
| POST | `/support/requests` | Báo cáo qua reportKind, reportId và invite nếu cần |
| GET | `/support/admin/requests` | Admin; xem trạng thái và người xử lý |
| POST | `/support/admin/requests/:id/resolve` | Admin; action claim hoặc resolve cùng resolution; dùng được cho báo cáo **và** ticket hỗ trợ thông thường, người nhận xử lý mới được đóng |

Quyền link mời được áp dụng cho quà, ảnh và hồi đáp. Admin xem ảnh demo theo phiên bản. Ảnh cá nhân của Sender dùng endpoint nháp riêng và chỉ xuất hiện trong quà được pin.
