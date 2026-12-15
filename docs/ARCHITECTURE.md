# Kiến trúc Momevia

`npm start` nối các module trong một backend Node.js. Static server phục vụ HTML/CSS/ES modules và API qua cùng origin. Topology nhiều service cũ được giữ để kiểm tra tương thích.

| Phần | Nơi tra mã |
| --- | --- |
| Điều phối HTTP, Origin, phiên và route | `src/server/app.mjs`, `src/gateway/static.mjs` |
| Tài khoản, session, cấp vai trò | `src/modules/identity/` |
| Card Studio: kho chất liệu/sticker, tài nguyên, thiệp nổi bật | `src/modules/studio/`, `src/modules/studio-catalog/`, `src/modules/studio-resources/`, `src/modules/studio-featured/` |
| Nháp Sender, save/CAS, asset và xuất bản | `src/modules/designs/` |
| Gói thiệp: báo giá, đơn, đối soát, hoàn tiền | `src/modules/card-plans/` |
| payOS: provider, webhook (`/api/checkout/payments/webhooks/payos`), giới hạn merchant | `src/modules/payments/` |
| Link, quyền quà, hồi đáp, thu hồi và Support | `src/modules/gifts/`, `src/modules/support/` |
| Điều hướng, editor, player và schema | `web/js/app/`, `web/js/pages/`, `web/js/features/`, `web/js/shared/canvas/` |

## Dữ liệu và quyền

- Sender soạn thiệp Card Studio trong nháp của mình. Gift giữ snapshot và tham chiếu ảnh đã pin khi xuất bản. Kho mẫu, role Creator và mua mẫu đã gỡ (migration `032`, `042`).
- Identity kiểm tra phiên và role hiện tại ở request cần đăng nhập, gồm sau khi Admin đổi role. API tài nguyên kiểm chủ sở hữu hoặc quyền link quà ở từng endpoint.
- Editor dùng revision, ACK và phục hồi cục bộ cho nháp.
- JSON dùng một tiến trình, ghi vào `services/*/data/`. Canvas commit aggregate bằng atomic rename. MySQL dùng transaction và khóa cho xuất bản. Ảnh nằm ngoài DB.
- Public API chặn `/internal`. Server bỏ header chuyển tiếp do client tự khai khi nhận trực tiếp. Static assets, logo và CSS dùng chung nằm trong `web/`. Build tạo QR cục bộ và thumbnail từ lockfile và preset.

[Frontend và Studio](FRONTEND.md) · [Hợp đồng API](ENDPOINTS.md) · [Lưu trữ, khôi phục và CI/CD](OPERATIONS.md) · [Giấy phép](THIRD_PARTY_NOTICES.md)
