# Kiểm chứng thiết lập Momevia Marketing Bot

**29/12/2026 · Kiểm cục bộ trên Windows, Node 24.14.0, npm 11.9.0**

Biên bản ghi lại lần nghiệm thu trước khi dọn test. Các số đo bên dưới là dữ liệu lịch sử. Ngày 30/12, nhóm đã bỏ hai script đo tải, phần bấm giờ lặp của K07 và ca S01 dùng danh sách Git giả. Bài kiểm thêm nhóm vẫn đối chiếu số thao tác và dữ liệu của cả hai nhánh.

**S01–S53 PASS. S54 FAIL ở phép kiểm Git toàn repo.** Bot đạt 291/291. Chromium riêng và bộ website mặc định đều hoàn thành. Kiểm Git theo phạm vi đạt. Lỗi còn lại là ký tự kết thúc dòng trong 6 dòng WIP Creator đã có trước lần sửa, không thuộc thiết lập bot.

[Xem hướng dẫn và ảnh Chromium](THIET-LAP.md) · [Các ca nghiệm thu](#ma-tran) · [Số đo](#so-do) · [Tái hiện](#tai-hien)

## Phạm vi và kết quả theo phase

| Phase | Kết quả và bằng chứng | Hợp đồng giữ lại và quay lui |
|---|---|---|
| 0 | Đọc hai tài liệu, mã, WIP và script trước sửa. Gốc Momevia, nhánh `feat/marketing-bot-admin`, HEAD `32ba82a6b5735e331a69fe86f12e15360709f814`. Nền có 83 tracked sửa, 51 untracked và 0 staged. Bot 138/138, demo, diagnose, JSON mẫu và Chromium cũ đạt. | Lấy SHA-256 của 154 tệp có sẵn gồm WIP và các tệp liên quan. Dữ liệu thử ở RAM và tệp tạm. Không đọc khóa thật. |
| 1 | Một điểm vào tương tác. Menu có thử, cài lần đầu, thêm nhóm, chẩn đoán, xem kế hoạch cập nhật và thoát. Chạy được demo bằng terminal thật. | Giữ local, demo, setup prepare/admin/social/force, diagnose, CI. Dùng lại lệnh con khi bỏ menu. Cài gói chỉ theo luồng cũ được phép. |
| 2 | Phân biệt trạng thái tệp, webhook, D1 và nhận lệnh. Đối chiếu getMe, bốn tình trạng webhook, người gửi, đích, chủ đề, thời điểm và chế độ. | Không lấy webhook đang dùng. `inspection.mjs` dựng schema tham chiếu trong RAM. `inspectBinding` cần adapter cung cấp danh tính đã xác minh. Không coi tệp mẫu là bằng chứng dịch vụ. |
| 3 | Sao chép định danh Admin đã xác thực, hồ sơ cùng đích, sáu mẫu và tùy chỉnh, cấp quyền trước cổng. OTP, thu hồi giữa chừng, grant động và ca từ kho trắng đến lệnh mới đã kiểm. | Không đổi nguồn cấp quyền hoặc định danh từ phiên. Chỉ người vận hành đối chiếu và cập nhật hai phía khi được phép. Dùng bản sao đúng đích nếu cần phục hồi tệp. |
| 4 | Trình hướng dẫn 6 bước, đường Telegram 3 màn hình và nội dung 4 màn hình. Tách nháp, lô, xem trước, chọn lại và đối soát. | Giữ các mục chi tiết. Chưa lưu thì chỉ giữ trong phiên. Khi mất phản hồi, sessionStorage chỉ giữ bí danh nhóm, mục và mã thao tác để tra kết quả. Không lưu nội dung, token hoặc OTP. |
| 5 | Biểu mẫu thông số nguồn trong CLI, lý do theo nguồn và AI, thử đích đơn có xác nhận, giữ hạn mức chung. Ví dụ web chưa lưu. Tạo và mở lại nháp nội dung qua Telegram. | Cache xã hội dùng phạm vi social-v3, bản cũ thiếu dấu đối chiếu cần đọc mới khi có quyền. Không đổi trần, model, chế độ miễn phí hoặc dùng mạng khi chỉ xem. |
| 6 | Dùng chung parser, nextRuns, giao dịch lịch, hàng đợi và phiếu 5 phút. Telegram xác nhận, web chốt. Kiểm lại phiên, quyền, owner, phiên bản nháp và tác động. | Tái sử dụng previews, operations, audit, settings_drafts và lịch. Không đổi schema. Hủy hoặc hết hạn không xóa nháp. Các kỳ duyệt cũ thiếu dấu đối chiếu cần kiểm và duyệt lại. Không tự gửi unknown. |
| 7 | Chạy lại Bot, Chromium, website, kiểm Git, D1 mô phỏng và đo tải. Kết quả chi tiết bên dưới. | Không stage, commit, push, merge hoặc deploy. Không thay DB chung, cấu hình dịch vụ thật, lịch thật, webhook hay Secrets. |

**Cách kiểm.** Worker chạy mã thật trong Node với SQLite `:memory:`. Fixture khóa Socket và fetch. Các adapter thay thế chỉ nhận đích đã chốt cho ca thử. Chromium dùng context offline, chặn service worker, chuyển yêu cầu trực tiếp qua cổng và Worker với hộp mail giả. Bộ website dùng harness của repo, cổng loopback tạm, JSON và dữ liệu giả. Không có phép đo D1 Cloudflare, thiết bị vật lý, hộp thư ngoài, Telegram thật, dịch vụ nguồn thật hay AI thật. Phiên thử không phải triển khai vận hành.

**Rà soát độc lập PASS cục bộ.** Agent review không triển khai. Kiểm lại 42/42 ca quyền, nguồn, nháp và hàng đợi, 14 tập dữ liệu quay lui, bốn đường tái hiện riêng và quyền chỉ theo dõi trên UI. Đã khắc phục OTP sau thu hồi, ACK sai chế độ, lô bật AI khi bỏ RSS, kết quả nguồn sau mất quyền, hồ sơ cũ thiếu đích, tin thiếu phần, lịch trùng, thay nội dung sau duyệt và đọc chéo chế độ. Chốt bằng lượt chạy lại của agent chính.

**Phân công.** Agent chính Codex GPT-6 phụ trách tích hợp, cổng, quyền, API nguồn, AI, lịch, phiếu, đo và kiểm cuối. Biến thể cụ thể của agent chính UNVERIFIED. Bốn agent phụ luân phiên theo số chỗ chạy. CLI và hàng đợi do `cli` thực hiện với `gpt-6.3-astra` high. Giao diện và Chromium do `wizard` thực hiện với `gpt-6.2-sol` high. Nguồn và ma trận nhà cung cấp do `sources` thực hiện với `gpt-6.3-astra` high. Rà soát độc lập do `review` thực hiện với `gpt-6.3-astra` xhigh.

<a id="so-do"></a>
## K01–K08

| Mã | Mốc trước → sau | Kết quả |
|---|---|---|
| K01 | Các đường setup, local, prepare, admin, social, diagnose → 1 điểm vào `npm run setup` với lệnh cũ vẫn hoạt động. | PASS |
| K02 | Trong luồng cùng hồ sơ, nhập lại actor, chat, member → 0 lần gõ lại. Chọn theo số nếu có nhiều giá trị. Lần đầu dùng phiếu chưa gắn bot cần xác nhận bổ sung. | PASS |
| K03 | Khi đã có gói, đường tắt cũ gồm 1 lệnh local, 1 yêu cầu, xem lại, tạo và mở nháp. Đường mới gồm 1 lệnh setup, 1 lựa chọn, 1 yêu cầu, xem lại, tạo và mở. Cả hai dùng 0 tài khoản mới, 0 mạng ngoài. | PASS |
| K04 | Trước đây vào từng mục từ tổng quan, chưa có trình hướng dẫn. Nay tối đa 6 màn hình, chỉ trả lời đi 1 → 2 → 6, chỉ soạn đi 1 → 2 → 4 → 6. Không tính OTP hoặc trang tổng quan. | PASS |
| K05 | Nhóm đã liên kết có thể sửa kênh tại mục hồ sơ cũ và bước nội dung mới. Số lượt mở terminal, sửa JSON, mở D1 Console cho thao tác này đều 0 → 0. | PASS |
| K06 | Nền gộp lỗi hồ sơ chưa sẵn sàng thành missing hoặc locked. Trong 21 tổ hợp thiếu điều kiện ở provider-matrix, 21/21 trả nguyên nhân cụ thể, 0 chỉ còn báo thiếu chung, gồm tài khoản, khóa, phiên bản, hạn lưu, vùng, truy vấn, hạn mức, chính sách AI. Bảy tình huống trước cổng có hướng xử lý riêng. | PASS trong các ca đã kiểm |
| K07 | Nhóm đã có trong phiếu Telegram 10 → 7 thao tác, giảm 30%. Thêm cả hai phiếu 16 → 8, giảm 50%. Mỗi nhánh 5 lượt, 0 lỗi. | PASS theo số thao tác |
| K08 | 0 → 0 tác dụng ngoài ý muốn khi mở, đổi mục, lưu nháp, xem trước, bỏ qua hoặc hủy. Không cấp grant, bật lịch, thay webhook, gửi tin, quét nguồn hay gọi AI ở các bước này. OTP, thử nguồn có xác nhận và lệnh Telegram mới được đếm riêng. | PASS |

### Cách đếm và phạm vi so sánh

Mỗi lần chọn, bấm, hoàn tất một trường, Enter dùng gợi ý hoặc gửi lệnh tính một thao tác. Bảng CLI dùng hồ sơ giả có sẵn trên cùng máy, cùng bot, Worker và một quản trị. Không tính tạo fixture, tải phụ thuộc, chờ OTP hoặc bước đưa cấu hình lên hạ tầng. Với hồ sơ cũ, xác nhận nhận diện bot một lần có thể tăng thêm một thao tác.

| Nhu cầu | Nền | Bản mới | Chuyển công cụ và xác nhận |
|---|---|---|---|
| Thử soạn | 5 thao tác theo local khi đủ gói | 6 theo setup, vẫn 5 theo local | 0 chuyển, 1 lần tạo sau xem lại. Phép đo Worker dừng ở 4/4, terminal kiểm thêm mở nháp. |
| Liên kết nhóm đã có trong phiếu | 1 lệnh + 8 câu + 1 xác nhận. Gõ 6 trường. | 1 lệnh + 1 chọn menu + 1 chọn nhóm + tên + chủ đề + mẫu + xác nhận. Gõ 1 trường. | 0 chuyển, 1 xác nhận lưu. |
| Thêm vào cả hai phiếu | 2 lệnh + 12 câu + 2 xác nhận. Gõ 7 trường. | 1 lệnh + chọn menu, nhóm mới, tên, chủ đề, mẫu và 2 xác nhận. Gõ 2 trường. | 0 chuyển, giữ 2 xác nhận. |
| Trả lời lần đầu | CLI cũ 4 + 8 câu. Web đã liên kết có mục kết nối. | CLI dùng lại hồ sơ. Web 3 bước, 1 lựa chọn cho phép gửi, xem thay đổi, xác nhận và áp dụng. | Từ Telegram sang web và trở về Telegram là 2 lần chuyển sau khi đã nối hạ tầng. Xác thực email riêng. |
| Chọn kênh cho nhóm đã liên kết | Mục hồ sơ trên web | Đường nội dung 4 màn hình hoặc mục cũ | 0 chuyển khi cấu hình. Tạo bài qua Telegram là tác vụ riêng. |

Số thao tác là đối chiếu đường đi và lời hỏi trong mã, terminal và Chromium. Thời gian bên dưới là đo tự động 5 lượt trên Worker hoặc hàm CLI, không phải thời gian người thật. Các bước cấp hạ tầng, chờ thư thật và thao tác người dùng từ đầu đến cuối **UNVERIFIED**. Không suy ra mức tăng tốc từ thời gian máy.

### Đo tự động trên cùng bộ dữ liệu

Sử dụng Node 24.14.0 và SQLite RAM, cùng mã đo, số nhóm, số mốc, mẫu RSS, cấu hình và thiết bị. Đo riêng thời gian xử lý trong tiến trình, đơn vị ms. Một batch là một lượt DB nhưng gồm nhiều câu SQL. Dòng trả về là số dòng đến ứng dụng. Số ghi là chênh lệch total_changes gồm cả trigger. Đây không phải số dòng quét hoặc chi phí tính tiền của D1.

| Luồng | Lượt | Lượt DB | SQL | Trả về | Ghi | KiB đầu + tăng | p50 / p95 trước | p50 / p95 sau | RSS giả | Chờ tối đa sau lượt đầu / tồn cuối |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Tạo bốn nháp | 5 | 99 | 124 → 128 | 41 | 76 | 628 + 16 | 469.08 / 1206.76 | 165.24 / 334.6 | 0 | 0 / 0 |
| Liên kết và lệnh mới | 5 | 75 | 80 → 81 | 34 | 20 | 628 + 0 | 417.97 / 730.49 | 208.49 / 678.83 | 0 | 0 / 0 |
| Kênh của nhóm | 5 | 43 → 45 | 45 → 47 | 25 | 3 | 628 + 0 | 346.4 / 386.76 | 151.27 / 218.79 | 0 | 0 / 0 |
| 1 nhóm, 15 phút | 24 | 432 | 552 | 287 | 258 | 628 + 20 | 11.82 / 18.9 | 25.28 / 58.78 | 24 | 0 / 0 |
| 1 nhóm, 60 phút | 24 | 432 | 552 | 287 | 258 | 628 + 20 | 18.05 / 50.43 | 69.33 / 181.42 | 24 | 0 / 0 |
| 10 nhóm, 15 phút | 24 | 3216 | 4416 | 2870 | 2614 | 668 + 248 | 105.61 / 237.04 | 236.9 / 397.93 | 240 | 0 / 0 |
| 10 nhóm, 60 phút | 24 | 3216 | 4416 | 2870 | 2614 | 668 + 248 | 41.46 / 1083.35 | 267.65 / 454.57 | 240 | 0 / 0 |
| 50 nhóm, 15 phút | 24 | 15768 | 21768 | 14350 | 13228 | 956 + 1296 | 399.38 / 2735.13 | 977.04 / 4851.1 | 1200 | 24 / 0 |
| 50 nhóm, 60 phút | 24 | 15768 | 21768 | 14350 | 13228 | 956 + 1296 | 509.1 / 1431.92 | 691.27 / 1956.93 | 1200 | 24 / 0 |
| Báo cáo 7 ngày, 15 phút | 24 | 768 | 840 → 864 | 33216 | 192 | 4256 + 104 | 956.73 / 2042.28 | 471.29 / 1078.01 | 0 | 0 / 0 |
| Báo cáo 7 ngày, 60 phút | 24 | 768 | 840 → 864 | 9024 | 192 | 1532 + 104 | 237.13 / 470.14 | 61.79 / 170.71 | 0 | 0 / 0 |

Cột một số là giá trị giống nhau trước và sau. Với ba luồng đầu, các số đếm là trung vị 5 lượt. Với lịch và báo cáo, các số đếm tổng hợp 24 vòng. Tải 50 nhóm cần 48 lần gọi pump, tối đa 341 lượt DB trong một lần, tối đa 24 lịch còn đến hạn sau lượt đầu, cuối mỗi vòng còn 0. Ở tải 1 và 10 nhóm cần 24 lần gọi, tối đa 18 và 134 lượt DB. Không có lần gọi AI hoặc lượt mạng xã hội bị tính quota trong các tải đo.

| Phần đo riêng | Số lần API nội bộ mỗi lượt | p50 / p95 trước (ms) | p50 / p95 sau (ms) |
|---|---:|---:|---:|
| Tạo bốn nháp | 0 | 0 / 0 | 0 / 0 |
| Liên kết và lệnh mới | 4 | 256.35 / 316.65 | 165.27 / 382.34 |
| Kênh của nhóm | 4 | 346 / 386.38 | 150.92 / 218.32 |
| CLI, nhóm đã có trong phiếu | 0 | 58,855 / 74,571 | 16,097 / 21,108 |
| CLI, thêm cả hai phiếu | 0 | 34,225 / 76,005 | 26,320 / 31,676 |

**Diễn giải.** Phép đo trả lời gồm 4 yêu cầu quản trị, một preview Telegram và một lần gửi qua adapter giả. Kênh nhóm có 4 yêu cầu quản trị. Công cụ đo không cộng thời gian mở trình duyệt hay OTP. Một lần ghi phản hồi thêm câu SQL kiểm đủ phần trong cùng batch, nên 24 lần mở báo cáo tăng từ 840 lên 864 SQL, vẫn 768 lượt DB. Hồ sơ tăng 2 lượt đọc do tra phiếu còn hiệu lực ở hai lần đọc. Truy vấn báo cáo thuần dùng 1 lượt DB và 4 câu, trả 1.370 hoặc 362 dòng ở hai nhịp. Script xuất cả EXPLAIN QUERY PLAN của truy vấn kho và chỉ mục thời gian.

Thời gian quét sau sửa tăng trong các lượt đo, nhất là nhịp 15 phút ở 50 nhóm. Không thấy tăng số truy vấn, số dòng hoặc số lần gọi ở luồng quét đó. Một lượt đo đồng thời với Chromium có p95 11.758,97 ms cho 50 nhóm, 15 phút. Bảng dùng lượt đo lại khi tách tải này. Tải nền của máy thay đổi, nguyên nhân chênh lệch thời gian **UNVERIFIED**. Không dùng những thời gian này làm cam kết về D1 hay tốc độ của người vận hành.

<a id="ma-tran"></a>
## Ma trận S01–S54

Mỗi dòng dùng một trạng thái cho yêu cầu trong phạm vi cục bộ. Cột chứng cứ ghi tên rút gọn của `tests/<tên>.test.mjs` hoặc `scripts/<tên>.mjs` trong bot. Chromium dùng `scripts/check-connections-ui.mjs`, `scripts/check-account-ui.mjs` và `scripts/wizard-ui.mjs`. TTY là thao tác trực tiếp trong terminal. Các ca nhà cung cấp, web, SQL và Telegram đều dùng danh tính giả.

| Ca | Kết quả | Điều kiện | Phép kiểm và quan sát | Chứng cứ |
|---|---|---|---|---|
| S01 | PASS | Git có WIP và mô hình staged | Đọc status cùng hash WIP. Mô hình có MM, M, A, ?? tách được phần đã có. Không stage thật. | isolation |
| S02 | PASS | DB chưa biết hoặc mạng chưa khóa | Guard từ chối file và DB gắn thêm, kiểm tổng ghi không đổi. Các ca khác dùng main trong RAM. | isolation |
| S03 | PASS | Bốn điểm xuất phát | Đo mới 5 lượt cho từng luồng. Xem bảng K và số liệu cơ sở bên dưới. | benchmark-setup, setup-grants |
| S04 | PASS | Terminal có phụ thuộc | Chạy setup, chọn 1, gửi chủ đề, xác nhận và mở Threads. Đã thấy 4/4, không hỏi khóa. | setup-menu, compose, TTY |
| S05 | PASS | Không TTY | setup, force thoát 0, social phân tích được JSON, prepare và admin giữ luồng hủy/EOF. demo và check không mở menu. | setup, setup-menu, npm |
| S06 | PASS | Runtime không hỗ trợ hoặc thiếu gói | Fixture báo gói/Node, cho xem kế hoạch và kiểm tệp. Không cài toàn cục. | setup-menu |
| S07 | PASS | Sai trường, hủy hoặc EOF | Chỉ hỏi lại trường sai, không đổi dữ liệu đã có trước xác nhận. | setup |
| S08 | PASS | JSON hỏng hoặc có người sửa đồng thời | So byte trước và sau hủy, thay có backup, từ chối bản đã đổi, kiểm lại cả hai phiếu. | setup, setup-grants |
| S09 | PASS | Không có Worker thật | Chẩn đoán chỉ rõ mã D1 mẫu, không xác minh đích. Mục cập nhật dựng schema RAM, không triển khai. | setup-menu, inspection, diagnose |
| S10 | PASS | getMe qua adapter | Đúng bot được nhận. Từ chối ID sai kiểu, bot khác, không phải bot hoặc thiếu tên. Không in khóa. | setup-telegram |
| S11 | PASS | Webhook trống, khớp, lệch, timeout | Tách bốn nhánh. Khi trống phải xác nhận và kiểm lại, giữ cập nhật đang chờ. Đổi giữa chừng dừng ghi. | setup-telegram |
| S12 | PASS | Đã có webhook | Chỉ đọc trạng thái, không getUpdates và không thay đích. Nhánh chưa có đọc một lần khi được phép. | setup-telegram |
| S13 | PASS | Nhiều nhóm, admin hoặc tên trùng | Chọn theo số, bí danh và dấu nhận diện. Bỏ sự kiện lạ, không tự ghép khi có nhiều ứng viên. | setup-grants, setup-telegram |
| S14 | PASS | Kho trống và quản trị được duyệt | Webhook giả nhận /start, tạo admin đúng nhóm, có preview, không tạo delivery thật. | inspection, gate |
| S15 | PASS | Chưa cấp, thu hồi, hạ vai trò, chat riêng, gửi ẩn danh | Kiểm trước nhận và khi xử lý, không lấy lại admin từ /start. Phân biệt người gửi với kênh. | roles, setup-telegram, inspection |
| S16 | PASS | Chủ đề NULL, 0, riêng và lệch | NULL và 0 mở đúng grant chung. Chủ đề riêng chỉ mở sau xác nhận đích. Sai chủ đề bị từ chối. | inspection, admin-access, gate |
| S17 | PASS | Kho rỗng, 0001, 0002, ledger tách cũ, sai tag, thiếu cấu trúc | Đọc schema thực, trigger, chỉ mục, FTS, integrity, FK và UUID. Không hạ DB. Nâng cấp RAM giữ dữ liệu cũ. | inspection, trend-integration |
| S18 | PASS | Liên kết sau khi đã có phiếu | Cùng đích không gõ lại bot, Worker, nhóm, quản trị. Khác bot bỏ gợi ý và ngăn dùng lại binding. | setup-grants |
| S19 | PASS | Thêm/sửa trên nhiều nhóm | So khóa Worker, liên kết còn lại và mẫu Page. Tệp lỗi bị chặn trước khi ghi. | setup, setup-grants, setup-sources |
| S20 | PASS | Thiếu nhóm, SMTP hoặc Worker | Tra cứu nguyên nhân theo triệu chứng trên máy. Cổng không hiện nhóm, không gửi mã khi chưa đủ điều kiện. | gate, setup-grants |
| S21 | PASS | Admin chưa xác minh, test account, ngoài quyền, không grant | Kiểm status, trang, asset, action. Chromium kiểm sao chép chính chủ và menu riêng. Người ngoài không xem lý do. | gate, check-account-ui |
| S22 | PASS | Sai OTP, nhập 5 lần, quá 2 phút, cấp lại, đổi phiên, mất grant | OTP đúng còn hạn dùng một lần. Thu hồi trước xác minh khóa truy cập. Hết 15 phút không hoạt động phải mở lại. | gate, roles của website |
| S23 | PASS | Sáu mẫu, tùy chỉnh, chỉ content hoặc schedule | Đối chiếu ma trận quyền. API chỉ cấp điều khiển gửi khi có cả hai quyền ngoài quyền nền. Kiểm giao diện chỉ theo dõi. | setup-grants, gate, Chromium |
| S24 | PASS | Thay role, grant hoặc topic sau preview | Hạ quyền trước batch, đổi grant trong khi chờ và thay đích. Từ chối ghi, không tăng phiên bản. | gate, admin-access, connections, Chromium |
| S25 | PASS | Từ DB trắng qua OTP tới lệnh mới | Hộp giả nhận đúng một tin đúng đích sau khi bật. Không phát preview, mở lịch, nguồn hay AI. Tin mock hoặc thiếu phần không thành ACK. | gate |
| S26 | PASS | Một và nhiều nhóm, đang gõ | Tự chọn duy nhất. Nhiều nhóm chờ chọn. Thử ở lại hoặc rời đi, xóa dữ liệu nhóm cũ. | Chromium |
| S27 | PASS | Telegram và nội dung riêng | Kiểm đường ngắn, không bắt buộc nguồn, lịch hoặc AI. | Chromium |
| S28 | PASS | Nháp riêng, bỏ qua, quay lại, hết phiên | Thay đổi chưa lưu chỉ ở phiên, dữ liệu đã lưu hiện lại cho đúng người, bỏ qua không ghi. | Chromium, wizard-api |
| S29 | PASS | Sửa sau preview, bỏ chọn, thay context | Xóa xác nhận cũ. Worker trả 409 với context đọc hoặc nội dung khác ở connections. | Chromium, wizard-api |
| S30 | PASS | 13 trường và lô lẫn nháp | Chặn 13, chọn lại 12. Chỉ áp dụng lô đã chọn, lịch còn ở nháp. Không tự tách lô. | Chromium, wizard-api |
| S31 | PASS | Double click, mất ACK và tải lại | Tra result cùng operation trước và sau xác thực lại. Một lần ghi, giữ nháp. | Chromium, wizard-api |
| S32 | PASS | VI/EN, sáng/tối, 320/375/768/1280 | Chromium kiểm đổi ngôn ngữ, theme, bàn phím, độ tràn và lựa chọn. Các chiều rộng là viewport giả lập. | Chromium |
| S33 | PASS | Nguồn thiếu, profile legacy bị khóa | Mã lý do và mức truy cập đúng phạm vi. Không nâng quyền legacy. Mẫu CLI giữ Page và giới hạn. | provider-matrix, source-access, setup-sources, Chromium |
| S34 | PASS | RSS chưa đọc, có dữ liệu, trống, lỗi, cũ | Mở không tự gọi. Chủ động kiểm đúng vùng, mất ACK không gọi lần hai. Không trả số mẫu đã hết hạn hoặc mất quyền. | provider-matrix, probe, Chromium |
| S35 | PASS | 6 nguồn × 8 tình huống và 2 biến thể bổ sung | Threads, Instagram, Facebook Page, TikTok, YouTube, Mastodon đều chạy ok, denied, empty, malformed, 401, 403, 429, timeout, thu hồi và quá hạn. Mastodon theo lịch. | provider-matrix |
| S36 | PASS | Hạn mức chung và Instagram hai lượt | Hai nhóm chung một tài khoản, tài khoản khác độc lập. Không gọi lượt hai khi mất quyền hoặc hết quota. | provider-matrix, source-access |
| S37 | PASS | Hai Page đổi thứ tự và thay cấu hình | Đổi tài khoản, máy chủ, vùng, phạm vi hoặc phiên bản không chuyển nhầm quyền. Cache cũ không khớp được giữ ngoài kết quả. | provider-matrix, source-access |
| S38 | PASS | Danh sách rỗng, kế thừa, chiến dịch | Tôn trọng danh sách rỗng và chiến dịch còn hoặc hết hiệu lực. Không lấy từ khóa kế thừa cho tự động. | provider-matrix, source-access |
| S39 | PASS | Chỉ đọc tay, quyền dẫn xuất và trùng ngày | Không thêm mẫu tự động sai quyền, YouTube giữ giới hạn, Mastodon không cộng hai lần cùng ngày. | provider-matrix, mastodon, social-stats |
| S40 | PASS | Thiệp họp lớp, 15 giây, 2 người, không lộ mặt, 0 đồng | AI tắt, không BOT_SOCIAL. Chỉ sau xem lại và xác nhận mới tạo bốn nháp, tách hướng dẫn dựng khỏi lời đăng. | compose, TTY |
| S41 | PASS | Nguồn Threads, đích FB, IG, Instagram, carousel, Reels | Đúng định dạng, chèn lỗi ghi một kênh rồi thử lại, không mất sửa tay hoặc lịch sử. | compose, Chromium |
| S42 | PASS | Thiếu binding, model, giá, RSS, chỉ miễn phí, hạn mức tài khoản/nhóm | Không gọi AI, không nâng trần. Tính đủ dự trù, từ chối lô bật AI cùng lúc gỡ RSS. | probe, connections, Chromium |
| S43 | PASS | Chưa có đích và chỉ quét | Chỉ bật quét sau chốt. Thiếu đích không cho bật phát. Cấu hình cũ có token nhưng thiếu đúng nhóm bị chặn. | handoff, Chromium |
| S44 | PASS | Chu kỳ 0, giờ im lặng, gộp ngày/tuần, dừng vô hạn, rút hạn | Đối chiếu nextRuns, 3 mốc, múi giờ và hàng chờ. Xem trước không tạo lịch hoặc đổi hạn. | handoff, schedule, Chromium |
| S45 | PASS | Nháp Telegram và web cùng trường | Chuyển phiếu, xác nhận ở Telegram, chốt trên web. Giữ nháp bên Telegram và người khác. | handoff, wizard-api, Chromium |
| S46 | PASS | Sai người, nhóm, topic, hết hạn, hủy, từ chối hoặc đã dùng | Không áp dụng, bảo toàn nháp chưa chốt. Không trả nội dung web riêng qua Telegram. | handoff |
| S47 | PASS | Đổi owner, role, grant, mode, nháp, phiên, hai lần chốt | Chặn xung đột, kiểm một phiên bản và đối soát một kết quả. Phiên khác không dùng lại được phiếu. | handoff, Chromium |
| S48 | PASS | Phản hồi nhiều phần hoặc cache, thu hồi, retry/recover | Chặn phần sai quyền, giao dịch thiếu phần lùi và giữ reply. Không chuyển nội dung giữa các chế độ. | queue-integrity, connections, social-stats, trend-integration |
| S49 | PASS | Mất ACK, đang chờ duyệt hoặc thay nội dung/nút | Giữ unknown. So toàn bộ kỳ trước và sau duyệt, chặn lô thiếu và không nhân kỳ trùng. | queue-integrity, stats |
| S50 | PASS | 25 mã RSS và 3 dòng trùng | Đúng 25, lần đầu ghi 20, còn 5 chờ. Xả lô không sinh lượt quét giả. | trend-integration, trend-store |
| S51 | PASS | 3/4 trong 6 mốc, hai kỳ có 54 và 36 lần | 75% hiện diện, 66,7% phủ và ẩn so sánh ở ca đầu. Đủ 90/96 mốc, tăng 20 điểm phần trăm. Không gọi AI. | stats, trend-store |
| S52 | PASS | Cùng tải trên SQLite RAM | 1/10/50 nhóm, 15/60 phút, báo cáo 7 ngày, ba luồng Worker và thêm nhóm. Xem bảng chi tiết. | benchmark-trends, benchmark-setup, setup-grants |
| S53 | PASS | Quay về mã cũ trong RAM và trở lại | Tắt khởi tạo, lịch và phát khi quay lui. So 14 tập dữ liệu, hai nháp, vai trò, review, unknown, không phát lại và hủy tin cũ hết hạn. | check-rollback, queue-integrity |
| S54 | FAIL | Kiểm cuối và bàn giao | Các bộ chức năng, ảnh, tài liệu, review và diff trong phạm vi đạt. Lệnh git diff --check toàn repo trả 2 tại CHANGELOG.md đã có từ đầu. Không stage hoặc phát hành. | Tổng hợp bên dưới |

<a id="tai-hien"></a>
## Kết quả lần kiểm trước và các lệnh còn áp dụng

| Kiểm tra | Trạng thái | Kết quả |
|---|---|---|
| Bot `npm run check` | PASS | Build, 291/291 bài kiểm, không bỏ qua, demo hoàn thành. |
| CLI | PASS | `npm run diagnose` báo chưa có đích D1 đã xác minh và còn giá trị mẫu. `npm run --silent setup social` trả JSON thuần. setup và setup force không TTY thoát 0. |
| Chromium riêng | PASS | Chạy toàn bộ harness với `--capture`, gồm mục chi tiết cũ, S21, S23, S26–S32, S33–34, S40, S42, S43–47. Trình duyệt gọi API qua cổng thật trong tiến trình thử. |
| Website build và check | PASS | `npm run build` và `npm run check` thoát 0. |
| Website unit | PASS | `npm test` có 1.174 bài, 1.166 đạt, 0 lỗi, 8 bỏ qua theo runner. Các bài bỏ qua là NOT RUN. |
| Website kiến trúc | PASS | `npm run test:architecture` thoát 0 trên JSON fixture. |
| Website Chromium chung | PASS | `npm run test:browser` với Chromium mặc định thoát 0. Hai lần trước khi chọn riêng kênh chromium dừng ở `tests/browser/gifts/packaging.mjs` dòng 272 (chiều rộng sách) và 709 (hết thời gian chờ sparkles). Không sửa mã hay kiểm thử Card Studio. Nguyên nhân của hai lần đầu UNVERIFIED. |
| Website kiểm hẹp lần cuối | PASS | 11/11 trong roles, release và changelog-check. |
| Git theo phạm vi | PASS | Diff phần việc hiện tại sạch. Kiểm cả UTF-8, tệp mới, ảnh, liên kết nội bộ, locale và trạng thái staged. |
| Git toàn repo | FAIL | `git diff --check` trả 2 ở `CHANGELOG.md:1–6`, ký tự cuối dòng trong WIP Creator. SHA-256 trùng mốc trước sửa. `git -c core.whitespace=cr-at-eol diff --check` thoát 0. Không đổi cấu hình Git hay tệp WIP. |
| Dịch vụ và D1 thật | NOT RUN | Không được phép kết nối, không có kết luận vận hành thật. |

Từ thư mục bot, sau khi có phụ thuộc cục bộ, chạy riêng từng lệnh. Với ca quay lui, chỉ dùng SHA của mã cũ đã rà soát và có sẵn trong Git cục bộ. Lệnh nạp mã vào RAM, không checkout.

```powershell
npm run check
npm run diagnose
npm run --silent setup social
node --test tests/setup-grants.test.mjs
node --test tests/gate.test.mjs tests/probe.test.mjs tests/handoff.test.mjs tests/queue-integrity.test.mjs
node scripts/check-connections-ui.mjs --capture
node scripts/check-rollback.mjs 32ba82a6b5735e331a69fe86f12e15360709f814
```

Có thể chọn `--wizard`, `--probe` hoặc `--handoff` để tái hiện từng đoạn Chromium. Tệp PNG kiểm lại lưu trong thư mục con mới dưới `dist`. Từ gốc website, chạy build, check, test, test:architecture và test:browser bằng npm theo [điều kiện vận hành](../../docs/OPERATIONS.md). Không cần khởi chạy thêm website để kiểm cổng. Phiên thử riêng của repo tự dùng loopback, tệp JSON tạm, tắt gửi thư và thanh toán thật.

### Dấu vết tệp

So với nội dung WIP lúc bắt đầu, 43 tệp có sẵn được chỉnh đúng phần liên quan, 31 tệp mới gồm 5 ảnh. Kết thúc có 87 tracked đã sửa, 82 untracked, 0 staged. Danh sách chỉ tính phần việc này, không nhận thay đổi WIP làm phần mới. Hai migration, ảnh 01–05, Creator, thanh toán và phần còn lại ngoài phạm vi khớp mốc gốc. Dòng mới trong hai locale cộng thêm vào bộ khóa hiện tại. Khi bỏ đúng ba khóa đó, byte khớp bản trước sửa.

- `docs/` gồm `ADMIN_WORKSPACE.md`, `OPERATIONS.md`.
- `momevia-marketing-bot/` gồm `README.md`.
- `momevia-marketing-bot/docs/` gồm `KHOI-CHAY-BOT.md`, `KIEM-CHUNG-THIET-LAP.md`, `KIEM-CHUNG-XU-HUONG.md`, `Mastodon.md`, `THIET-LAP.md`, `THONG-KE-XU-HUONG.md`, `VAN-HANH.md`, `ideas.md`, `sources.md`.
- `momevia-marketing-bot/docs/hinh/` gồm `06-thieu-quyen.png`, `07-xem-truoc.png`, `08-noi-dung-mobile.png`, `09-phieu.png`, `10-hoan-tat.png`.
- `momevia-marketing-bot/scripts/` gồm `check-account-ui.mjs`, `check-connections-ui.mjs`, `check-rollback.mjs`, `connections.mjs`, `inspection.mjs`, `local.mjs`, `setup-grants.mjs`, `setup-sources.mjs`, `setup-telegram.mjs`, `simulation.mjs`, `wizard-ui.mjs`.
- `momevia-marketing-bot/src/` gồm `admin-grants.mjs`, `administration-calendar.mjs`, `administration-connections.mjs`, `administration-handoff.mjs`, `administration-http.mjs`, `administration-read.mjs`, `administration-sources.mjs`, `administration-write.mjs`, `administration.mjs`, `ai.mjs`, `delivery.mjs`, `diagnostics.mjs`, `outbox.mjs`, `schedule.mjs`, `source-access.mjs`, `worker.mjs`.
- `momevia-marketing-bot/src/sources/` gồm `index.mjs`, `io.mjs`, `providers.mjs`, `social.mjs`.
- `momevia-marketing-bot/tests/` gồm `gate-fixture.mjs`, `gate.test.mjs`, `handoff.test.mjs`, `inspection.test.mjs`, `isolation.test.mjs`, `probe.test.mjs`, `provider-matrix.test.mjs`, `queue-integrity.test.mjs`, `setup-grants.test.mjs`, `setup-menu.test.mjs`, `setup-sources.test.mjs`, `setup-telegram.test.mjs`, `wizard-api.test.mjs`.
- `private-console/` gồm `http.mjs`.
- `private-console/ui/` gồm `app.js`, `editor.js`, `fields.js`, `status.js`, `style.css`, `wizard.js`.
- `src/shared/access/` gồm `private-document.mjs`.
- `web/assets/locales/` gồm `en.json`, `vi.json`.
- `web/js/pages/admin/` gồm `admin-workspace.js`.

### Điều kiện trước vận hành

Kiểm riêng D1, quyền và Secrets trên đúng hạ tầng, origin quản trị, webhook, email OTP, vai trò, nhóm và chủ đề. Với nhiều nhóm, đối chiếu toàn bộ grant và profile trước khi cập nhật. Sau khi cho phép trả lời, chỉ dùng lệnh mới để xác nhận đúng đích. Không lấy kết quả RAM thay cho tín hiệu thật. [Hướng dẫn xử lý sự cố, nháp và quay lui](THIET-LAP.md#xử-lý-lỗi-và-quay-lui).
