# Đo chi phí quét Google Trends

Đây là số đo lịch sử trước khi dọn công cụ đo hiệu năng. Mỗi lượt ghi kết quả từng tải và kế hoạch SQLite cho tải cuối. Nhóm đã chạy hai lượt liên tiếp để quan sát độ dao động. Mỗi tải mở SQLite RAM riêng bằng [simulation.mjs](../scripts/simulation.mjs), chặn `fetch` và socket. Không đọc cấu hình kết nối cá nhân. Dữ liệu kiểm thử mất khi đóng tiến trình.

## Phương pháp

- Node 24.14.0 trên Windows. Hai lượt nền chạy bằng cùng bộ module Worker đã nạp trước thay đổi trên nhánh `feat/marketing-bot-admin`, HEAD `32ba82a` cùng WIP. DB nền chỉ có `0001_initial.sql`. Đo trên mã thực tế khi nhận việc vì WIP khác HEAD.
- Tạo 1, 10 hoặc 50 nhóm bằng lệnh Worker mô phỏng. Chọn riêng RSS, lưu chu kỳ 15 hoặc 60 phút rồi bật `/calendar scan on`. Không bật phát. Dùng lại [rss.xml](../fixtures/rss.xml) cho mỗi yêu cầu giả lập. Feed có ba tham chiếu khác nhau, một dòng trùng và một dòng thiếu tiêu đề.
- Mỗi tải chạy 24 mốc đồng thời cho mọi nhóm. Đồng hồ giả tiến 6 giờ ở chu kỳ 15 phút và 24 giờ ở chu kỳ 60 phút. Chỉ tính phần quét sau khi thiết lập. Mỗi mốc chạy `pump(env, true)` đến khi không còn lịch đến hạn. Nếu phải gọi tiếp, giữ cùng mốc giả. Lịch triển khai thật có thể phải đợi nhịp cron tiếp theo.
- Thời gian là tổng mili giây trong các lần gọi Worker cho một mốc, gồm cả lớp đếm SQL và phản hồi XML giả. p50 và p95 lấy mẫu thứ 12 và 23 sau khi xếp tăng dần 24 mẫu. Không tính thời gian khởi tạo, truy vấn giám sát ngoài Worker hoặc chờ giữa các mốc. Ghi cả hai lượt vì thời gian thay đổi theo tải máy.
- Một lượt DB là một lần gọi ứng dụng đến lớp mô phỏng D1. Một batch tính một lượt và có thể gồm nhiều câu SQL. Cột đọc đếm dòng trả về cho ứng dụng, kể cả `RETURNING`. Đây là chỉ báo tải đọc. SQLite đi kèm Node ở đây không bật `SQLITE_ENABLE_STMT_SCANSTATUS` nên số dòng nội bộ SQLite thực sự duyệt là **UNVERIFIED**. Cột ghi lấy chênh lệch `total_changes()`, gồm tác động trigger. Dung lượng dùng `page_count × page_size` trước mốc đầu và sau mốc cuối. Trang đã cấp phát có thể chứa thêm dữ liệu ngay cả khi kích thước DB không đổi.
- Kiểm tra từng mốc có đủ phản hồi RSS cho mọi nhóm, không còn lịch đến hạn, không tồn tin chờ. Cuối mỗi tải kiểm đúng ba bằng chứng mỗi nhóm, số yêu cầu RSS bằng nhóm nhân số mốc, không có ý tưởng, lượt AI hay quota mạng xã hội. Đây là tải quét, không bao gồm chi phí người dùng mở báo cáo hoặc tạo nháp.

## Bản hiện tại sau khi gộp migration và chuyển quyền kết nối sang giao diện

**PASS** một lượt cho mỗi tải, dùng [0001_initial.sql](../migrations/0001_initial.sql) và [0002_trend_statistics.sql](../migrations/0002_trend_statistics.sql). Kiểm thử trình duyệt của website chạy đồng thời. Thời gian dưới đây chỉ mô tả lượt chạy này. Chưa đủ căn cứ để kết luận phiên bản nào nhanh hơn.

### Quét theo lịch

| Nhóm | Phút | RSS giả | Lượt DB | SQL | Dòng đọc về | Ghi | KiB đầu + tăng | p50 / p95 ms |
|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| 1 | 15 | 24 | 432 | 552 | 287 | 258 | 628 + 20 | 16,56 / 38,30 |
| 1 | 60 | 24 | 432 | 552 | 287 | 258 | 628 + 20 | 11,04 / 13,80 |
| 10 | 15 | 240 | 3 216 | 4 416 | 2 870 | 2 614 | 668 + 248 | 103,40 / 227,98 |
| 10 | 60 | 240 | 3 216 | 4 416 | 2 870 | 2 614 | 668 + 248 | 78,20 / 216,06 |
| 50 | 15 | 1 200 | 15 768 | 21 768 | 14 350 | 13 228 | 956 + 1 296 | 613,18 / 3 215,95 |
| 50 | 60 | 1 200 | 15 768 | 21 768 | 14 350 | 13 228 | 956 + 1 296 | 1 125,86 / 1 906,92 |

So với bản đã có thống kê nhưng chưa chuyển quyền sang giao diện, cả sáu tải đều giữ nguyên số lần đọc RSS, lượt DB, câu SQL, dòng trả về, dòng ghi và dung lượng. Lịch lấy cấu hình kết nối cùng lần đọc cài đặt nhóm. Khi ghi lượt quét, SQL đối chiếu phiên bản `connectionModes`. `EXPLAIN QUERY PLAN` cho thấy truy vấn con này dùng chỉ mục `sqlite_autoindex_settings_versions_1` theo nhóm và trường. Phép đếm lượt DB chỉ đo lời gọi từ ứng dụng nên không phản ánh số dòng SQLite đọc thêm bên trong câu SQL.

Mỗi lần chạy Worker dùng tối đa 18, 134 và 341 lượt DB tương ứng với 1, 10 và 50 nhóm. Mốc của 50 nhóm cần hai lần chạy, còn 24 nhóm sau lần đầu. Mốc của 1 hoặc 10 nhóm cần một lần chạy. Cuối mỗi mốc, số nhóm đến hạn và số phần tin chờ đều bằng 0.

### Đọc báo cáo bảy ngày

Mỗi tải mô phỏng hai tuần, mỗi mốc có 25 chủ đề. Bảng tính cho 24 lần gửi cùng lệnh `/stats 7d` tới Worker. Hai tải đều trả văn bản ổn định, không tạo thêm mẫu, ý tưởng, lượt đọc nguồn hay lượt AI.

| Phút | Mẫu hai tuần | Lượt DB | SQL | Dòng đọc về | Ghi | KiB đầu + tăng | p50 / p95 ms |
|--:|--:|--:|--:|--:|--:|--:|--:|
| 15 | 33 600 | 768 | 840 | 33 216 | 192 | 4 256 + 104 | 308,02 / 554,28 |
| 60 | 8 400 | 768 | 840 | 9 024 | 192 | 1 532 + 104 | 65,29 / 142,11 |

So với bản có ba migration thống kê riêng, 24 lệnh tăng từ 720 lên 768 lượt DB và từ 792 lên 840 câu SQL. **Mỗi lệnh thêm hai lần đọc cấu hình nhóm**, một khi nhận việc trong [inbox.mjs](../src/inbox.mjs), một trước khi giao phần tin trong [outbox.mjs](../src/outbox.mjs). Mỗi lệnh trong phép đo này chỉ có một phần tin và nhóm chưa lưu lựa chọn kết nối riêng, nên số dòng trả về không tăng. Số ghi vẫn là 192 cho cả quá trình xử lý lệnh và phản hồi.

Riêng hàm tổng hợp dùng một batch bốn câu SQL, 0 dòng ghi. Hàm trả về 1 370 dòng ở chu kỳ 15 phút và 362 dòng ở chu kỳ 60 phút. Kế hoạch truy vấn vẫn dùng `trend_runs_window`, `trend_segments_window`, chỉ mục theo lượt của `trend_samples` và chỉ mục tham chiếu của `evidence`.

## Lịch sử đo trước khi có thống kê

**PASS** cả hai lượt nền. Số đếm trong mỗi dòng tính cho một lượt 24 mốc. Hai lượt trùng số đếm và dung lượng.

| Nhóm | Phút | RSS giả | Lượt DB | SQL | Dòng đọc về | Ghi | KiB đầu + tăng | p50/p95 ms lượt 1 | p50/p95 ms lượt 2 |
|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| 1 | 15 | 24 | 384 | 456 | 263 | 162 | 532 + 0 | 39,40 / 129,31 | 43,12 / 180,35 |
| 1 | 60 | 24 | 384 | 456 | 263 | 162 | 532 + 0 | 29,40 / 52,05 | 9,11 / 10,85 |
| 10 | 15 | 240 | 2 736 | 3 456 | 2 630 | 1 654 | 572 + 12 | 447,11 / 917,11 | 64,99 / 152,78 |
| 10 | 60 | 240 | 2 736 | 3 456 | 2 630 | 1 654 | 572 + 12 | 319,29 / 1 224,80 | 69,54 / 602,55 |
| 50 | 15 | 1 200 | 13 368 | 16 968 | 13 150 | 8 428 | 860 + 132 | 389,37 / 753,92 | 471,24 / 1 333,62 |
| 50 | 60 | 1 200 | 13 368 | 16 968 | 13 150 | 8 428 | 860 + 132 | 367,76 / 769,04 | 345,28 / 519,79 |

Ngưỡng mặc định là 320 lượt DB hoặc 12 giây trước khi nhận thêm việc. Worker hoàn thành lô đã nhận nên có thể vượt 320. Với 1, 10 và 50 nhóm, số lượt DB lớn nhất trong một lần chạy lần lượt là 16, 114 và 333. Hai tải đầu cần 24 lần chạy cho 24 mốc. Tải 50 nhóm cần 48 lần, còn tối đa 20 nhóm đến hạn sau lần đầu mỗi mốc. Kết thúc từng mốc còn 0 nhóm và 0 phần tin chờ.

`EXPLAIN QUERY PLAN` trên câu SQL thật lấy lịch đến hạn dùng `schedules_due` với `bot` và `due`, kèm B-tree tạm để xử lý thứ tự cuối. Tra `sources` theo nhóm dùng `sqlite_autoindex_sources_1`, ghép `rss_buffer` theo khóa chính gồm nhóm, vùng và chế độ.

## Chi phí ngoài mô phỏng

Không có yêu cầu mạng thật trong các phép đo. Nếu mọi mốc đều được phép quét, có phản hồi ngay và không phải xử lý lô tồn, ước tính 96 lần đọc mỗi nhóm mỗi ngày ở chu kỳ 15 phút hoặc 24 lần ở chu kỳ 60 phút. Với 50 nhóm tương ứng 4 800 hoặc 1 200 lần đọc mỗi ngày. Số lần thực tế còn tùy lỗi, chuyển hướng, tạm dừng, giới hạn và trễ lịch. **NOT RUN** với D1 thật, API thật và Telegram thật theo phạm vi được giao. Giá tiền và số dòng tính phí thực tế **UNVERIFIED**.

## Lịch sử đo khi ba migration thống kê còn tách riêng

**PASS** hai lượt cùng tải trên SQLite RAM ở bản cũ có ba tệp bổ sung riêng cho Google Trends, Mastodon và mẫu xã hội. Mỗi lượt dùng cùng XML, nhịp cron, bộ đếm và quy tắc đo như bảng nền. Bảng này dùng hai lượt đo lại sau khi bổ sung đối chiếu đích trong giao dịch ghi lịch quét. Chỉ RSS được chọn. Hai lượt trùng số đếm và dung lượng.

| Nhóm | Phút | RSS giả | Lượt DB | SQL | Dòng đọc về | Ghi | KiB đầu + tăng | p50/p95 ms lượt 1 | p50/p95 ms lượt 2 |
|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| 1 | 15 | 24 | 432 | 552 | 287 | 258 | 628 + 20 | 23,93 / 133,71 | 17,27 / 25,27 |
| 1 | 60 | 24 | 432 | 552 | 287 | 258 | 628 + 20 | 12,92 / 19,50 | 16,27 / 26,20 |
| 10 | 15 | 240 | 3 216 | 4 416 | 2 870 | 2 614 | 668 + 248 | 106,32 / 226,39 | 124,56 / 267,39 |
| 10 | 60 | 240 | 3 216 | 4 416 | 2 870 | 2 614 | 668 + 248 | 98,68 / 270,91 | 118,32 / 1 738,91 |
| 50 | 15 | 1 200 | 15 768 | 21 768 | 14 350 | 13 228 | 956 + 1 296 | 598,46 / 1 571,82 | 890,06 / 1 979,66 |
| 50 | 60 | 1 200 | 15 768 | 21 768 | 14 350 | 13 228 | 956 + 1 296 | 684,05 / 1 941,52 | 537,06 / 1 184,35 |

Mỗi phản hồi RSS trong fixture phát sinh thêm hai lượt DB, bốn câu SQL, một dòng trả về và bốn dòng ghi gồm một lượt quét và ba mẫu. Không có lần đọc nguồn bổ sung. Ở 50 nhóm, sau 24 mốc, DB tăng thêm 1 164 KiB so với mức tăng của tải nền. Dung lượng ban đầu tăng 96 KiB. Nếu giữ đúng mẫu ba mã và một URL, ngoại suy tuyến tính phần tăng sau 30 ngày cho 50 nhóm là khoảng 136 MiB ở chu kỳ 15 phút hoặc 34 MiB ở chu kỳ 60 phút. Đây là ước tính rất nhạy với số mã, độ dài tiêu đề, số liên kết và kích thước chỉ mục.

Số lượt DB lớn nhất trong một lần chạy với 1, 10 và 50 nhóm lần lượt là 18, 134 và 341. Ở tải 50 nhóm, số nhóm phải chờ sau lần đầu tăng từ 20 lên 24. Vẫn cần hai lần chạy cho mỗi mốc, tổng cộng 48 lần. Hai tải còn lại cần 24 lần. Tất cả đều kết thúc mỗi mốc với 0 nhóm và 0 phần tin chờ. Ở 50 nhóm, p95 tăng trong cả hai lượt tại cả hai chu kỳ. Thời gian máy cục bộ dao động mạnh, đặc biệt khi nhiều nhóm đến hạn cùng lúc. Cần số đo trên hạ tầng thật để đánh giá thời gian đáp ứng khi vận hành.

Kế hoạch truy vấn giữ các chỉ mục lấy lịch và đọc lô chờ như trước. Kiểm lược đồ dùng `SCAN sqlite_schema`. Tra lượt trùng và kiểm mã giao dịch dùng `sqlite_autoindex_trend_runs_1` theo nhóm, nguồn, phạm vi và công việc. Kiểm đích trong giao dịch dùng `sqlite_autoindex_groups_1`. Ghi mẫu đọc từng phần tử trong `json_each` của lô.

### Đọc báo cáo bảy ngày ở bản cũ

Phép đo riêng cho một nhóm dùng dữ liệu tổng hợp giả lập của hai tuần trọn vẹn và 25 chủ đề lặp lại mỗi mốc. Mỗi chủ đề có một tham chiếu, một mã URL mô phỏng và một tên miền. Đo hàm tổng hợp một lần rồi chạy 24 lệnh `/stats 7d` qua Worker với cùng mốc chốt, gồm nhận lệnh, kiểm quyền, lưu hàng chờ và trả lời mô phỏng. Chạy hai lượt. **PASS** cả hai chu kỳ. Kết quả văn bản không đổi khi lặp lại, 0 lần đọc nguồn, 0 lượt AI, 0 khoản trừ quota mạng xã hội, 0 ý tưởng và 0 phần tin tồn.

| Phút | Mốc mỗi tuần | Mẫu hai tuần | Dòng đọc về mỗi lần tổng hợp | Dòng đọc về 24 lệnh | KiB đầu + tăng | p50/p95 ms lượt 1 | p50/p95 ms lượt 2 |
|--:|--:|--:|--:|--:|--:|--:|--:|
| 15 | 672 | 33 600 | 1 370 | 33 216 | 4 256 + 104 | 238,63 / 642,38 | 379,75 / 916,73 |
| 60 | 168 | 8 400 | 362 | 9 024 | 1 532 + 104 | 67,57 / 122,66 | 89,39 / 197,99 |

Mỗi lần tổng hợp dùng một batch gồm bốn câu SQL và không ghi dòng nào. Toàn bộ 24 lệnh trên mỗi tải dùng 720 lượt DB, 792 câu SQL và 192 dòng ghi cho quá trình xử lý lệnh và phản hồi. Số lượt quét và mẫu không đổi.

`EXPLAIN QUERY PLAN` cho thấy SQLite lọc theo `trend_runs_window` và `trend_segments_window`, rồi tra mẫu theo `sqlite_autoindex_trend_samples_1` và tham chiếu theo `sqlite_autoindex_evidence_1`. SQLite lưu các tập trung gian và dùng B-tree tạm cho `GROUP BY` và `count(DISTINCT)`. Chi phí còn phụ thuộc số chủ đề khác nhau trong thực tế.
