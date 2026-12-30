# Viết nháp và cấu hình nhóm

**Soạn không cần tài khoản nguồn.** Trong [hướng dẫn thiết lập](THIET-LAP.md), bước Nội dung cho xem ví dụ chưa lưu. Chọn kênh, đối tượng, giọng văn và mục tiêu. Mở Telegram để tạo nháp bằng `/content` rồi xem lại bằng `/ideas`. Khi một kênh gặp lỗi, chỉ thử lại phần thiếu để giữ phần đã sửa tay.

Nháp **thiết lập** trên web thuộc chính tài khoản đã đăng nhập. Lệnh `/settings apply` chỉ xử lý nháp của Telegram. Với thay đổi cần xác nhận riêng, giữ nháp trên web, tạo phiếu rồi xác nhận ở đúng chủ đề và chốt lại trên web trong 5 phút.

## Chọn cách viết

| Tình huống | Thao tác trên Telegram | Kết quả |
|---|---|---|
| Chưa có nguồn | `/start` → **Tạo nháp theo hồ sơ** | Dùng hồ sơ hoặc chiến dịch. Nháp ghi rõ chưa có căn cứ xu hướng. |
| Có chủ đề riêng | `/analyze Lời mời họp lớp` → **Lưu** | Chuyển bản xem trước thành nháp. Bot không tự mở URL trong ghi chú. |
| Viết cho nhiều kênh | `/content Thiệp mời họp lớp \| cả 4 kênh` → **Xem lại yêu cầu** → **Tạo 4 nháp** | Mỗi kênh có bản riêng. [Chọn định dạng, lấy lời đăng và thử lại phần thiếu](THONG-KE-XU-HUONG.md). |
| Chỉ muốn tìm lại | `/browse thiệp` tìm nguồn, `/ideas find thiệp` tìm ý tưởng | Đọc kho đã có. `/today` và `/search` có thể tạo ý tưởng và xét AI. |
| Đổi kênh hoặc sửa CTA | Chọn **Mở và sửa**, kiểm phần viết tay trước khi đổi | Dùng **Lịch sử** để so sánh và khôi phục thành phiên bản mới. |
| Cần đánh giá | Chọn **Phân tích sâu** hoặc **Mốc chỉ số** | Điểm phù hợp dựa trên căn cứ hiện có. Mốc RSS xấp xỉ không chứng minh tăng trưởng. |
| Đã duyệt nội dung | Biên tập viên hoặc quản trị chọn **Giao việc** | Người nhận xem `/tasks`, gửi `/tasks done mã_việc phiên_bản kết_quả`. Duyệt ý tưởng không phát bản tin. |

Ví dụ yêu cầu cho riêng một lần viết

```text
/content Lời cảm ơn sau hội nghị | Threads | giọng ngắn gọn
/analyze Họp lớp | đăng Reels | 15 giây, 2 người | không lộ mặt
```

Thứ tự ưu tiên từ cao xuống thấp là yêu cầu lần này, chiến dịch còn hạn, nhóm, mặc định. Thông tin chưa rõ giữ giá trị đang có. Mẫu nội bộ hiện viết tiếng Việt.

**Mở lại.** Dùng `/ideas mine`, `/ideas unread`, `/ideas recent`, `/ideas pinned` hoặc `/ideas later`. Dùng `/ideas compare mã_ý_tưởng 1 3` để so hai phiên bản. Dấu đọc theo người và phiên bản. Ghim và để sau theo ý tưởng.

**Nhập dở.** Trả lời đúng tin hỏi mới nhất trong cùng chủ đề. Sau 30 phút, dùng lại lệnh đầy đủ. `/ideas memory` xem bước chờ, `/cancel` dừng nhập, `/ideas forget` bỏ bộ lọc tìm. Nháp tách theo người nhưng tin trong nhóm vẫn hiển thị cho thành viên.

## Thay đổi cấu hình nhóm

Thành viên và biên tập viên đã có vai trò trong nhóm có thể mở `/setup`, chọn **Hồ sơ nhóm** hoặc **Kênh soạn** và tự chỉnh 16 trường trong `/settings fields`. Các trường này gồm `language` và các trường đánh dấu ★ bên dưới, ngoại trừ `exclude`. Nháp thuộc riêng người nhập. Khi áp dụng, thay đổi có hiệu lực cho cả nhóm, kể cả các bản tin tiếp theo.

Quản trị viên quản lý thêm bộ lọc loại trừ, nguồn, chiến dịch, lịch, quyền, đích phát và AI. Chưa cần chọn đích phát để chỉnh hồ sơ.

| Cần làm gì | Lệnh mẫu | Lưu ý |
|---|---|---|
| Xem nhóm | `/settings fields`, `/settings show tone` | Kiểm giá trị và phiên bản trước khi sửa. |
| Lưu ngay | `/settings save tone ấm áp` | Dùng với trường hồ sơ hoặc với `exclude` nếu bạn là quản trị viên. Thay nháp của chính bạn ở trường đó. |
| Lưu dở | `/settings set tone ngắn gọn` → `/settings diff tone` | Chưa thay cấu hình nhóm. Mục sai định dạng có thể nằm trong nháp. |
| Chốt | `/settings apply tone` hoặc `/settings apply` | Tối đa 12 mục hợp lệ mỗi lượt. Mục lỗi còn trong nháp. Kiểm tác động tới [lịch chờ](VAN-HANH.md) trước khi áp dụng. |
| Hai người sửa cùng mục | Xem `/settings diff tone` → **Giữ nhóm** hoặc **Giữ nháp** | Giữ nháp cập nhật mốc gốc. Xem lại rồi áp dụng. |
| Bỏ hoặc quay lui | `/settings cancel tone`, `/settings history tone`, `/settings undo tone` hoặc `/settings restore tone 2` | Hủy chỉ bỏ nháp trường đó. Khôi phục đưa bản cũ vào nháp. Bản 0 là mặc định. |
| Chọn chiến dịch | `/campaign show Tet` → `/settings set campaign Tet` → `/settings apply campaign` | Hết hạn theo múi giờ nhóm. Đặt `""` rồi áp dụng để bỏ chọn. |

Tạo chiến dịch bằng `/campaign save Tet 2027-02-10 0 {"tone":"ấm áp"}`. Số 0 dành cho tên mới. Khi sửa, dùng phiên bản hiện tại. Chỉ dùng `save-use` khi muốn vừa lưu vừa chọn.

<a id="tra-cứu-41-trường"></a>
## Tra cứu 42 trường

Tên trường phân biệt hoa thường. Danh sách nhận JSON hoặc các mục cách nhau bằng dấu phẩy. `[]` xóa danh sách, `""` xóa văn bản. Giữ nguyên ý nghĩa của `0`, `false` và `null`.

| Trường | Cách nhập và tác động |
|---|---|
| ★ `industry`, `brand`, `audience`, `goal`, `tone`, `resources` | Ngành, thương hiệu, người xem, mục tiêu, giọng văn và nguồn lực. |
| ★ `channels` | `tiktok,reels,threads,facebook,shorts,design,development`, thêm `instagram` cho bài ảnh và `carousel` cho bộ ảnh. Kênh đầu là mặc định. `[]` dùng nháp chung. Không cấp quyền API. |
| ★ `templates`, `competitors`, `exclude` | Danh sách mẫu, đối thủ tìm trong kho và chủ đề loại trừ. |
| ★ `seconds`, `people`, `face`, `budgetVnd` | 0–86.400 giây, 0–10.000 người, cho lộ mặt bằng `true` hoặc `false`, 0–1.000 tỷ đồng sản xuất. `null` nếu chưa chốt. |
| ★ `deadline`, `weights` | Ngày YYYY-MM-DD hoặc trống. Sáu trọng số nguyên 0–100 gồm product, audience, timing, goal, feasibility, novelty. Tổng 0 vẫn viết được. |
| `language`, `campaign` | Mã ngôn ngữ như `vi`, tên chiến dịch còn hạn. |
| `sources`, `region`, `keywords`, `hashtags`, `holidays` | Xem [nguồn và lịch dịp](sources.md). Vùng gồm hai chữ hoa. |
| `lookbackHours`, `dedupHours`, `allowStale` | Cửa sổ nhìn lại và tránh trùng 0–8.760 giờ, cho xem dữ liệu cũ bằng `true`. |
| `limit`, `empty` | 0–20 ý. Đặt 0 không tắt quét. Kho rỗng chọn `silent`, `short` hoặc `seasonal`. |
| `scanMinutes`, `timezone`, `quiet` | Chu kỳ 0–525.600 phút, 0 tắt quét nền. Múi giờ IANA và giờ im lặng như `22:00-07:00`. |
| `approval`, `catchupMinutes`, `mergeWeekly` | `review` hoặc `auto`, bù 0–10.080 phút, gộp ngày và tuần trùng giờ bằng `true`. |
| `trendSummary` | Quản trị chọn `off` (mặc định), `daily`, `weekly` hoặc `both`. Chỉ ghép vào cuối bản tin của lịch đã bật. |
| `ai`, `aiModel`, `aiBudgetMicros`, `aiCalls`, `freeOnly` | `off`, `mock` hoặc `workers`, model đã duyệt, trần micro USD, lượt mới tháng UTC, giới hạn miễn phí. |
| `alertPercent`, `alertsPerDay` | Ngưỡng 0–100%, số cảnh báo 0–1.000 mỗi ngày UTC. Đặt 0 để tắt cảnh báo. |
