# Giải conflict PR #34 — 29/11/2026

Hợp `main` tại `03ee86e` vào head PR `dcd564e` trong worktree cô lập. Đây là cập nhật nhánh PR, không merge PR vào main hoặc triển khai. Không đổi giá/ID/quyền, không ghi dữ liệu đang phục vụ; video và bằng chứng QA chỉ local.

## Các quyết định hợp mã

- Giữ 45 ID của main và thêm năm ID Drive mới: tổng 50 tài liệu mẫu, Garden Tea giữ bản cải thiện của PR. Giữ bộ 16 Originals và Signature, auth/registration consent, Christmas unboxing, các sửa responsive/type của main.
- Danh mục quảng bá 16 Originals cùng sáu mẫu Drive/Garden Tea; mẫu cũ còn lại giữ link trực tiếp và favorites. Không quảng bá Signature ngoài cờ QA. Cần recipe active theo guard thư viện; thư viện đang có dữ liệu cần bundle ID/revision được review, không tự ghi đè bản Admin khi merge source.
- Canvas có 325 card và 590 hàng thư viện mặc định. Giữ Signature, 13 khối Garden Tea và 13 khối Drive; optional video chỉ hiện khi bật local QA. Nhóm dịch giữ chỉ mục 27 Signature, 28 Garden Tea, 29 Drive để không lẫn tên nhóm.
- Schema/registry/Inspector/renderer hợp các thuộc tính opt-in: source gift, phong bì/bằng physical, camera/mũ/lịch dimensional, thư/album/vé tactile và video local. Reader cũ được giữ. Inspector không nhân đôi nhánh điều kiện hoặc làm mất nhãn/tiêu đề.
- Player kết hợp mở Signature/Christmas từ main với mở Source/Drive từ PR, giữ âm thanh chỉ sau thao tác, reset, giảm/tắt chuyển động, cleanup và fit một trang. Chữ dài giữ đủ nội dung và phần đang đọc khi đổi ngôn ngữ. RSVP inline dùng kiểm tra capability để tránh hiện hai form.
- Giá chữ nút filled dùng helper contrast của main; nút text giữ màu tác giả. Bìa/manifest được sinh lại từ thư viện đã hợp. Các notice/hash nguồn vật thể được bảo toàn.
- Kiểm MySQL chấp nhận đúng bootstrap append-only Originals/Signature đã có trên main, đồng thời so nguyên vẹn từng hàng hiện có trước bootstrap, idempotency và toàn bộ hàng ngoài scope sau rollout. Không bỏ kiểm Admin/CAS/snapshot để lấy PASS.
- Các proof mới dùng browser channel được cấu hình hoặc Chromium đã cài trong CI; bỏ lần gọi fit trùng, giữ một lần kiểm đầy đủ cho mọi mẫu và hai Canvas tự tạo dọc/ngang.

## Kiểm chứng local

Build/check đạt; 1.553 unit tests đạt. Template API kiểm đủ 50 mẫu, 22 mẫu hệ thống được liệt kê, tìm cả sáu mẫu bằng VI/EN, paid/free license gate, save/reload, nguồn và quyền media, initializer CAS/lost ACK. Mười hai bản ghi cũ giữ giá và link trực tiếp.

Canvas browser đầy đủ đạt: chèn/sửa/nhân bản/lưu/mở lại, các interaction/effect chung, public/owner/Creator, locale, retry/offline, fit mọi cảnh ở 320×568, 390×844, 1440×900 và 844×390; source/physical/dimensional/tactile motion, keyboard/touch, reset/reduced/off/dispose.

Đối chiếu exact object với source của hai parent ở VI/EN: 44 factory của main (ngoại trừ Garden Tea được nâng cấp) và sáu factory PR giống nguyên văn; mọi giá của cả hai phía được giữ.

MySQL QA Docker riêng đạt cho Garden Tea và cả rollout Drive 19 hàng / paper 10 hàng: receipt riêng, hai người trùng tên, RSVP/reply, party size/note, quá hạn, publication retry, CAS/conflict/rollback và snapshot. Không dùng `.env` của DB phục vụ.

Log, JSON, ảnh, baseline bất biến và bảng chọn từng hunk nằm trong `local/pr34-20261129/`. CI GitHub được theo dõi riêng sau push; kết quả local không thay cho trạng thái CI. Chưa xác minh Safari/điện thoại vật lý, screen reader, FPS thật, live payment hoặc rollout trên dữ liệu phục vụ.

## Hoàn nguyên

Merge commit có hai parent để giữ lịch sử. Nếu cần hoàn nguyên tích hợp, làm trên nhánh riêng và chọn mainline phù hợp sau review; không rewrite nhánh đã push hoặc xóa snapshot. Nếu đã có tài liệu dùng các enum mới, giữ reader/schema tương ứng và chỉ hoàn nguyên factory/rollout theo revision. Không xóa quà/nháp/media để thay ngoại hình.
