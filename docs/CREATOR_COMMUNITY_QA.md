# Cộng đồng Creator và Sender — nghiệm thu cục bộ ngày 17–18/12/2026

## Cập nhật ngày 18/12 theo phản hồi về Card Studio và Khám phá

Trên máy Windows này, mở [Xem-thu.cmd](../local/creator-unified-20261218/Xem-thu.cmd) hoặc dùng lệnh dưới đây để thử ngay với một Creator đã duyệt và một mẫu có sẵn. Bản dựng dùng dữ liệu giả lập hoàn toàn mới. Không thay đổi dịch vụ của người dùng ở cổng 4100.

```powershell
node local/creator-community-qa-20261217/run.cjs --sample --port 45445
```

| Vị trí | Thao tác và kết quả cần quan sát |
|---|---|
| [Sticker](../local/creator-unified-20261218/actual-sticker.png) | Tải sticker, cắt theo tỉ lệ, xoay, chỉnh vị trí và thu phóng. Chọn chỉ dùng trong thiết kế hoặc thư viện riêng. [Nút vẫn hiện khi cuộn trên điện thoại](../local/creator-unified-20261218/creator-media-sticker-sticky-mobile.png). |
| [Phong thư → Giấy](../local/creator-unified-20261218/actual-envelope.png) | Tải ảnh hoặc chọn ảnh của tôi. Chỉnh vị trí, thu phóng, độ mờ trên giấy, lớp lót, phông nền, trang thiệp và trang phụ. |
| [Vật phẩm](../local/creator-unified-20261218/actual-items.png) và [Hiệu ứng](../local/creator-unified-20261218/actual-effects.png) | Thêm ảnh đính kèm hoặc sticker. Cho ảnh chuyển động theo chế độ có sẵn. Thử lưu, mở lại, xem trước và xem ở [phía người nhận](../local/creator-unified-20261218/creator-media-recipient-mobile.png). |
| [Tác phẩm của tôi → Ảnh đi kèm mẫu](../local/creator-unified-20261218/artwork-choices.png) | Chọn bản nháp được thiết kế từ thiệp trống. Xác nhận quyền từng ảnh, gửi duyệt. [Admin → Tác phẩm và báo cáo](../local/creator-unified-20261218/artwork-review.png) duyệt ảnh. Creator tải lại trạng thái, tích chọn ảnh, lưu tác phẩm và gửi duyệt phiên bản. |
| [Khám phá](../local/creator-unified-20261218/actual-explore.png) | Mẫu Momevia và mẫu Creator dùng chung kết quả, bộ lọc và phân trang. Chọn nguồn, tìm tên tác giả, xem một mẫu rồi quay lại. Đường dẫn cũ `/community` dẫn về bộ lọc Cộng đồng của `/explore`. |
| [Hồ sơ](../local/creator-unified-20261218/avatar-qa.png) và [Admin](../local/creator-unified-20261218/admin-works-full.png) | Tải ảnh đại diện hoặc chọn hình sẵn. Admin có bốn mục, một nút làm mới cho mục đang xem. Danh sách và nhật ký hiển thị trực tiếp. |

### D06 và ranh giới dữ liệu

Ảnh mặc định riêng tư. Phê duyệt một ảnh chỉ cho phép tác giả chọn ảnh đó đi kèm mẫu. Ảnh không tự vào kho sticker công khai. API lấy ảnh xét duyệt giới hạn ở chủ sở hữu và Admin có quyền. Máy chủ kiểm tra nguồn nháp, chủ, phiên bản, ảnh thực sự được dùng và bằng chứng duyệt. Chỉ vị trí hợp lệ được khôi phục sau khi làm sạch. Ảnh giữ nguyên kích thước, bỏ metadata và màu ẩn trong pixel trong suốt. Giới hạn thử là 20 ảnh cho mỗi mẫu, 2 MiB mỗi PNG, 16 MP và 32 MiB cho kho ảnh gửi duyệt. Bìa là ảnh minh họa trang đầu, không diễn lại toàn bộ hiệu ứng.

Sender nhận mã tệp riêng. Thiết kế khác không thể tự gắn mã được cấp. Hai kho duyệt đối chiếu ảnh trùng theo mã băm cả trước và sau chuẩn hóa sticker. Không thể dùng cách này để chứng minh bản quyền khi ảnh bị sửa hoặc chụp lại. Quyền đã cấp được giữ khi tắt bán. Hạn mức 50 MiB của Designs được kiểm tra trong khóa ghi. Mất phản hồi chưa rõ kết quả tiếp tục chặn hoàn tiền cho tới khi thử lại cùng mã. Lỗi chắc chắn hết dung lượng trước khi ghi được ghi nhật ký và giải phóng lượt giữ chỗ tương ứng.

**Phục hồi.** Giữ bản sao đồng bộ của dữ liệu và các thư mục media, gồm `designs/creator-artwork`, `designs/creator-assets`, ảnh đại diện và ảnh của Designs. Phiên bản này bổ sung mảng `artworks` trong trạng thái JSON của migration 052 hiện có. Không có migration hoặc biến môi trường mới cho D06. Khi tắt công bố, giữ dữ liệu và trình đọc hỗ trợ ảnh đi kèm để bảo vệ các bản đã cấp.

### Bằng chứng bổ sung ngày 18/12

- PASS [kịch bản Creator G1–G5 cuối trên Chromium](../local/creator-unified-20261218/browser-art.log) ở bản sao trùng khớp 86 tệp mã nguồn, migration và kiểm thử của working tree. Đã sửa dữ liệu kiểm thử gửi lại tiêu đề V1 thay vì giữ V2 khi thêm ảnh cho mẫu tính phí. Bìa PNG dùng bảng màu nên kiểm tra sai số tối đa 2 mức mỗi kênh. Đã đo tràn ngang ở bảy kích thước cho hồ sơ, Khám phá và Admin. [Khám phá 390 px](../local/creator-unified-20261218/community-390.png) và [kết quả xem mẫu](../local/creator-unified-20261218/publication-preview-mobile-vi.png).
- PASS [74 kiểm thử Creator](../local/creator-unified-20261218/units-final.log), [API trên JSON](../local/creator-unified-20261218/api-final.log), [duyệt và chọn ảnh bằng Chromium](../local/creator-unified-20261218/d4.log) và [Khám phá với 105 bản ghi giả lập, phân trang, lỗi 503 và quay lại](../local/creator-unified-20261218/exploretest.log).
- Ghi chú 19/12/2026: migration Creator đổi số từ 051 thành `052_creator_community` khi gộp `main`, vì 051 là `051_card_plan_vouchers` đã chạy trên production. Các kết quả chạy trước ngày này ghi theo số cũ 051.
- PASS [MySQL 8.4](../local/creator-unified-20261218/quota-mysql.log) trên container tạm, pool một kết nối, chạy lại migration 051. Giả lập đầy kho bằng cách thay số byte của một ảnh fixture, hai lần dùng đồng thời trả 413, không kẹt giữ chỗ, có nhật ký. Khôi phục số byte rồi thử lại thành công. Không giao dịch thật.
- PASS rà soát độc lập D06 sau khi sửa cấp mã, kiểm tra dùng chéo, chống trùng giữa hàng duyệt, hạn mức, giữ ảnh khi cờ tắt và xử lý giữ chỗ. A (profiles, GPT-6.3 Astra) phụ trách ghép ảnh, B (creator_ui, GPT-6.2 Sol) phụ trách giao diện chọn và duyệt, R (review, GPT-6.3 Astra) chỉ đọc kiểm tra, I (Codex, GPT-6) tích hợp API, Designer, Khám phá và QA.
- PASS [build ở gốc](../local/creator-unified-20261218/root-build.log) và kiểm tra mã băm bản dựng khớp nguồn. Trình chạy thử với `--check` mở đủ bốn phiên. Cổng 4100 trả về `profiles=false`, `assets=false`, `publish=false` tại lúc kiểm tra. Không thay đổi .env hoặc tiến trình đó.
- PASS [check](../local/creator-unified-20261218/post-4.log), [check:architecture](../local/creator-unified-20261218/post-3.log), [npm test](../local/creator-unified-20261218/post-5.log) với 1.051 ca đạt, 5 bỏ qua gồm 2 MySQL Admin, 2 PHP và 1 Git trong bản sao cô lập. PASS [kiến trúc](../local/creator-unified-20261218/post-6.log), [legacy](../local/creator-unified-20261218/post-7.log), [Admin](../local/creator-unified-20261218/gate-9.log) và [trình duyệt chung](../local/creator-unified-20261218/final-2.log). Bài carousel từng trượt ngưỡng di chuyển rồi đạt khi chạy lại, không sửa mã lễ hội. Bộ trình duyệt chung chạy với Creator tắt, trước hai chỉnh sửa cuối trong mã cấp ảnh và giữ chỗ. Các chỉnh sửa đó được thử riêng trên JSON, MySQL và bộ Creator.
- PASS [tắt và bật lại công bố](../local/creator-unified-20261218/artflags.log) trên fixture riêng. Không nhận yêu cầu duyệt mới, vẫn sửa tiêu đề được và giữ ảnh đã ghim.
- [Danh sách file cùng SHA-256](../local/creator-unified-20261218/sha256.txt) gồm cả thay đổi ở các lượt triển khai trước, loại trừ WIP .gitignore và kế hoạch gốc. Thư mục local được Git bỏ qua.
- Các mục sau ghi lại đợt 17/12. Số liệu và ma trận cũ chỉ áp dụng cho những ca đã chạy ở đợt đó.

**Chưa đủ điều kiện mở thật.** Nhánh `feat/creator-community` tại `ae5e4aa36868a26d71b5511b9684cbbf79eb5ab4`. Thay đổi nằm ở working tree. Không stage, commit, push, merge hay deploy. Không thu, chuyển, trả tiền hoặc gửi email thật. G7 ngoài phạm vi.

## Thử trên máy này

Đã kiểm tra trên Windows với Node 24.14.0, npm 11.9.0, các dependency đã có trong `node_modules`, Chromium 159.0.8154.6 của Playwright. Từ PowerShell tại gốc dự án, chạy lệnh sau.

```powershell
node local/creator-community-qa-20261217/run.cjs
```

Trình chạy nằm trong thư mục local được Git bỏ qua. Nó dựng bản sao tạm, dùng JSON mới, khóa ngẫu nhiên, không chép .env hay thư mục dữ liệu của services. Mỗi lần mở tạo fixture mới trên 127.0.0.1 cổng 45444. Cổng 4100 có tiến trình sẵn nên không dùng. Các cửa sổ trình duyệt có phiên độc lập. Nhấn Ctrl+C trong terminal khi xong. Không nhập dữ liệu cá nhân. Không chuyển cấu hình này sang môi trường chia sẻ.

- **Mây QA** mở Không gian Creator, chọn bút danh và tên đường dẫn, đồng ý điều khoản, gửi hồ sơ. Admin duyệt. Trong Studio tạo thiệp trống, thêm khung ảnh và ô chữ gắn với lời nhắn. Nếu chọn tên người gửi hoặc nhận, thêm ô chữ tương ứng. Thử Vẽ → Lưu nét vẽ thành sticker và chọn lại trong Sticker của tôi.
- **Tác phẩm của tôi** chọn nháp, nhập tiêu đề công khai riêng, chủ đề, phong cách và bộ sưu tập. Xác nhận quyền, lưu và xem bìa. Gửi duyệt bản đã lưu. Sau khi Admin duyệt, mở lại tác phẩm và bấm chia sẻ. Sửa V2 không thay V1 đã phát hành.
- **Admin** vào `/admin/community` để duyệt hồ sơ, sticker, phiên bản, xem lý do và nhật ký, xử lý báo cáo. Kho hệ thống giữ quy trình riêng. Một bản được duyệt chưa tự công bố. Riêng sticker gửi kèm đồng ý chia sẻ sẽ xuất hiện sau duyệt.
- **An QA** vào Khám phá, chọn nguồn Cộng đồng, lọc, xem tác giả, theo dõi, lưu, dùng mẫu và sửa bản sao trong Card Studio. Điền dữ liệu minh họa rồi gửi qua liên kết loopback. **Guest** mở liên kết trong cửa sổ khách, giữ các yêu cầu mật khẩu và quyền truy cập của thiệp.
- **Thử kinh doanh** sau khi có hồ sơ và một bản được duyệt, Admin duyệt bán. Từ Đặt giá bán, tạo đơn năm mô phỏng. Admin xác nhận trong phần đăng ký. Tải lại quyền trước khi nhập giá. Admin duyệt chi phí bằng mã chứng cứ riêng và duyệt phiên bản giá. Creator công bố. An tạo đơn, Admin xác nhận, An mở lại và dùng mẫu. Vào `/studio/creator/statement` xem đơn và sổ. Thử giải phóng khoản chờ, giữ chỗ rút, đối soát, hoàn và đọc lại số dư.
- **Tự động** dùng `node local/creator-community-qa-20261217/run.cjs --check` để mở bốn phiên headless và kiểm tra điểm vào. Tham số `--test` chạy luồng tích hợp qua HTTP và trình duyệt. Bài kiểm tra chính trong repo là `node tests/integration/creator-community.mjs --browser` ở bản sao đã build, không có .env. Không chạy lệnh DB trên kho đang sử dụng.

[Ảnh và log của lần chạy này](../local/creator-community-qa-20261217/) · [Danh sách đường dẫn và SHA-256 của 53 file đã thử](../local/creator-community-qa-20261217/sha256.txt). Các liên kết local chỉ dùng trên máy này.

Ảnh trên trình duyệt gồm [hồ sơ](../local/creator-community-qa-20261217/profile-390.png), [tác phẩm](../local/creator-community-qa-20261217/publication-work-desktop-vi.png), [Admin](../local/creator-community-qa-20261217/publication-admin-desktop-vi.png), [trang chi tiết](../local/creator-community-qa-20261217/publication-preview-mobile-vi.png), [đăng ký](../local/creator-community-qa-20261217/membership.png), [báo giá kèm ước tính Gói](../local/creator-community-qa-20261217/quote-plan-mobile.png) và [sao kê](../local/creator-community-qa-20261217/statement.png).

## Phạm vi và kiến trúc

| Giai đoạn | Phần thực hiện và vị trí | Giới hạn và phục hồi |
|---|---|---|
| G0 | Đọc AGENTS, README, 14 chương gồm 10 màn mô phỏng, ARCHITECTURE, OPERATIONS, CARD_STUDIO, CARD_PLAN và ADMIN_WORKSPACE. So mã hiện tại với HEAD, main và WIP. Chụp bản cũ tách biệt. | Giữ .gitignore đã sửa và kế hoạch HTML untracked, staged trống. Giữ API cũ 404/410, role sender/admin và luồng Admin hệ thống. |
| G1 | `src/modules/creator/{profiles,routes,store}.mjs`, `src/server/app.mjs`, `src/modules/identity/mysql.repositories.mjs`, migration 052. Chủ từ phiên, so người dự kiến, quyền theo trạng thái, tên duy nhất và revision. | Không sửa role. Email phải xác minh khi tạo hồ sơ. MySQL kiểm tra lại user và session trong cùng giao dịch, đã thử pool một kết nối. Đổi trạng thái hồ sơ phải xét lại. |
| G2 | `assets.mjs`, `works.mjs`, `cover.mjs`, `web/js/features/creator/{profile,library,works,ink,copy}.js`. Điểm gắn ở designer, studio, sticker-panel. Chuẩn hóa PNG, giữ tỉ lệ, bỏ metadata, cắt vùng trong suốt. Chỉ raster hóa nét vẽ trên trang đang chọn. | Mỗi file vào ≤2 MiB, ≤16 MP. PNG đích cạnh ≤1024, tối đa 100 tệp và 32 MiB/tác giả kể cả lưu trữ. Cần hệ thống tệp hỗ trợ hard link. Đây là giới hạn thử. Bản trong thiệp là bản sao do Designs quản lý. |
| G3 | `community.mjs`, `public-routes.mjs`, `stickers.mjs`, giao diện community và publication. API dưới `/api/designs`. Các route mới `/studio/creator`, `/studio/creator/works`, `/community`, `/community/works/:id`, `/authors/:handle`, `/admin/community`. Phê duyệt theo phiên bản, tên tác giả công khai theo danh sách cho phép, chỉ trả PNG và metadata ở trang xem. | Ngày 18/12 đã gộp hai nguồn ở Khám phá. Quy trình quản trị hai nguồn vẫn riêng. Bìa tự dựng minh họa trang đầu, một số hình gần đúng, chữ mẫu tiếng Việt. Mẫu không tự mang ảnh, vật phẩm, âm thanh hay nét vẽ riêng. Không cho phép đưa JavaScript vào tài liệu. |
| G4 | `subscription.mjs`, `membership-routes.mjs` và `membership.js`. Chỉ Admin khác người bán xác nhận sự kiện mô phỏng. Giá, kỳ, đơn, tham chiếu, trạng thái và lịch sử riêng. | Mô phỏng một năm UTC, 29/2 chuyển sang 28/2, gia hạn sớm nối cuối kỳ. Hết hạn không tự hạ giá. Tắt tạo đơn vẫn có đường đọc và xử lý đơn cũ khi giữ môi trường mô phỏng. |
| G5 | `orders.mjs`, `ledger.mjs`, `commerce-routes.mjs`, `market.js`. Báo giá 5 phút, đơn thử 30 phút, quyền một thiết kế cho mỗi đơn. Giữ mã tạo nháp qua retry. Chống trùng, bút toán bổ sung, kiểm tra cân bằng. | Không dùng checkout, webhook hay số dư Gói thiệp. Admin mô phỏng xác nhận, hoàn và chi. Có thể tiếp tục đơn đang chờ khi dừng bán. Không có adapter giao dịch thật. |
| G6 | Kiểm thử ở `tests/unit/creator-*.test.mjs`, `tests/integration/creator-{community,publication-ui,commerce}.mjs` và các bộ hồi quy sẵn có. Thử migration, phục hồi và tắt cờ. | Chưa đóng toàn bộ cổng nghiệm thu. Kết quả bên dưới tách kiểm tra thực và mô phỏng. |

Các điểm chung khác gồm `web/index.html`, `web/css/creator.css`, `web/js/app/main.js`, `web/js/core/auth-return.js`, `studio-views.js`, `admin-workspace.js`, `web/assets/locales/{vi,en}.json` và CHANGELOG. `designs.service.mjs` và `gifts/published-edits.mjs` truyền dấu nguồn qua sao chép và sửa thiệp. `web/js/shared/canvas/clean-layout.js` làm sạch bản tặng lại. Trên bản gốc đã tái hiện HTTP 201 còn lời và nét vẽ, HTTP 422 khi có tham chiếu ảnh riêng. Sau sửa, cả hai trả 201, bỏ dữ liệu riêng, giữ khung ảnh và không sửa bản gốc.

## Cấu hình và phục hồi

Trong mục **Cờ tính năng**, Admin có thể đặt riêng `CREATOR_PROFILES`, `CREATOR_ASSETS` và `COMMUNITY_PUBLISH`. Hệ thống dùng giá trị môi trường cho từng cờ đến khi có thiết lập từ Admin. Tắt nhận hồ sơ hoặc công bố giữ hàng duyệt và mẫu đã công khai. Tắt kho riêng dừng truy cập qua thư viện, các nháp và thiệp đã ghim tệp vẫn dùng bản đã lưu. Công tắc tiếp nhận chung áp dụng song song với từng cờ. Các cờ thương mại mô phỏng tiếp tục đọc từ môi trường QA.

Admin có quyền vận hành mở **Cộng đồng Creator** trong thanh quản trị để đổi trạng thái tiếp nhận. Thiết lập và lịch sử thay đổi được lưu cùng aggregate Creator, có revision để phát hiện hai quản trị viên sửa đồng thời. Khi chưa thiết lập, hồ sơ và công bố dùng cờ môi trường. Mở tiếp nhận từ Admin bật hồ sơ và công bố miễn phí trên storage được hỗ trợ. Kho riêng và thương mại mô phỏng vẫn theo cờ riêng. Tạm dừng chặn hồ sơ, tác phẩm, công bố và đơn Creator mới, đồng thời giữ duyệt đang chờ, mẫu đã công khai, kho riêng, quyền đã mua và đối soát.

| Cấu hình | Ý nghĩa |
|---|---|
| CREATOR_PROFILES | Bật hồ sơ và điểm vào. |
| CREATOR_ASSETS | Kho riêng và quy trình lưu tác phẩm. |
| COMMUNITY_PUBLISH | Gửi duyệt, công bố, danh sách và sử dụng mới. |
| CREATOR_SUBSCRIPTION | Nhận đơn năm mới khi có phí thử hợp lệ. |
| COMMUNITY_SALES | Cho phép bán mới khi có duyệt, quyền, chi phí và cấu hình thử. |
| CREATOR_PAYOUTS | Cho tạo yêu cầu rút mô phỏng. |
| CREATOR_SIMULATION | Bắt buộc cho phần thương mại, kèm NODE_ENV=test, origin loopback, storage nhất quán, thư mục dữ liệu riêng, không payment live. MySQL chỉ chấp nhận host 127.0.0.1 và schema momevia_creator_qa_*. |
| CREATOR_QA_ANNUAL_VND và CREATOR_QA_FEE_BPS | Fixture dùng 123456 đồng/năm và 500 điểm cơ bản. Không có giá năm mặc định chính thức. Mức thử 0 đến 500 điểm cơ bản. |

Các cờ mới mặc định tắt. Sao lưu đồng thời Identity, Designs, Gifts và media trước khi đổi môi trường. JSON chỉ dùng một tiến trình, tệp `designs/creator-community.json` dưới MOMEVIA_DATA_DIR và PNG trong `designs/creator-assets`. MySQL thêm `052_creator_community.sql`, bảng InnoDB `creator_community_state` có một hàng JSON khóa khi ghi. Không sửa migration cũ. Đây là phương án thử quy mô nhỏ, còn phải tách bảng và đo tải trước mở rộng. Khi gặp lỗi, tắt tạo mới theo nhóm, giữ nguyên dữ liệu, thư mục ảnh, đường đọc, đối soát và cờ mô phỏng trong lúc xử lý nghĩa vụ. Quay lại mã tương thích không cần xóa bảng. Không phục hồi đè dữ liệu đang hoạt động.

## Kiểm thử và bằng chứng

- Node 24.14.0, Windows, Chromium 159.0.8154.6, fixture JSON tách cổng và thư mục. Cơ sở ae5e4aa3 đạt 977/982, 5 bỏ qua. Bản mới đạt 1.030/1.035, 5 bỏ qua, 0 lỗi. 53 ca Creator đạt. Hai ca Admin MySQL, hai ca PHP và ca Git đã chạy bổ sung. PHP CLI dùng container 8.3 không mạng, qua cầu nối gọi tiến trình trong QA. Không đổi assertion.
- PASS build, check, check:architecture, npm test theo kết quả trên, test:architecture, test:architecture:legacy, test:browser, Admin workspace, 34 ca tập trung và 18 ca Canvas MySQL. Cổng 4100 đang dùng, dev đo trên 45437. Chế độ mô phỏng dùng 45422/45432 và 45430. MySQL 8.4 trong container riêng, chỉ mở 127.0.0.1:50308, schema tách từng bộ.
- FAIL bộ gốc `tests/integration/card-plan-checkout.mjs:291` trên cả base và bản mới, lặp lại trên Edge. Mốc giả lập 190 giây ngắn hơn hạn polling 330 giây ở `plan-result.js` và `shared/card-plan.js`. PASS chẩn đoán khi chỉ tăng thời gian ảo lên 340 giây ở bản sao tạm. Giữ nguyên file và nghiệp vụ Gói thiệp. Không dùng lần chẩn đoán thay thế kết quả chính thức.
- NOT RUN `changelog:check` vì chỉ kiểm tra staged, không có ủy quyền stage. NOT RUN điện thoại vật lý, email thật, giao dịch thật, triển khai và G7.

## Ma trận nghiệm thu Q01–Q30

Mỗi trạng thái chỉ áp dụng cho điều kiện ghi bên cạnh. Browser là Chromium thật với viewport giả lập. Số liệu thương mại đều là dữ liệu thử. Nguồn kèm theo gồm [log chọn lọc](../local/creator-community-qa-20261217/checks.txt), [ảnh](../local/creator-community-qa-20261217/) và bộ kiểm thử trong repo.

| Mã | Trạng thái | Bằng chứng và giới hạn |
|---|---|---|
| Q01 | PASS | guest-card trong test:browser giữ tiêu đề và ảnh khi xác thực, kiểm tra phiên Sender chưa tự có hồ sơ. |
| Q02 | PASS | Trùng handle chuẩn hóa trả 409. Khóa tài khoản khiến phiên cũ nhận 401. Role Sender/Admin không đổi. |
| Q03 | PASS | Khách và tài khoản khác bị từ chối đọc PNG, sửa hoặc duyệt chéo. Lấy chủ từ phiên, kiểm tra tài khoản dự kiến. Sao kê lấy từ phiên, đơn của người khác trả 404. |
| Q04 | PASS | CTA giá mở bằng Enter và Space, Escape trả focus, tiếp tục miễn phí giữ tiêu đề. API ghi giá không đủ quyền bị từ chối. |
| Q05 | PASS | Kiểm thử quyền upload và sáu vị trí qua schema thiệp chúc/mời, kiểm tra UI ảnh, kho Admin và picker Creator. Không chạy mọi tổ hợp vai trò và vị trí trên máy vật lý. |
| Q06 | PASS | Đường vẽ sát mép thành PNG có alpha, kiểm kích thước, xoay và đổi cỡ qua editor store, đặt sticker, undo, redo và mở lại qua UI. |
| Q07 | PASS | Tệp sai, SVG, giới hạn byte và pixel, kiểm tra file staging, giữ tác vụ khi bấm Escape lúc chèn. Chuyển trang khi fetch bị trì hoãn không chèn ảnh nhầm. Chưa diễn tập mất điện lúc ghi file. |
| Q08 | PASS | Sáu vị trí, tặng lại, duplicate, bản xem trước, phát hành, đọc ở context khác. Test mới bỏ cả tiêu đề nhạc riêng khi giữ track hệ thống. |
| Q09 | PASS | Hai browser context sửa khác nhau, cùng sửa, offline/reconnect và chọn nội dung trùng. |
| Q10 | PASS | Kiểm trực tiếp bản lưu, version, PNG, public API và bản gốc với tên, lịch, chữ, dữ liệu thư, ảnh và âm thanh riêng. Kiểm tra thiếu trường đã cam kết. |
| Q11 | PASS | Bản V1 và V2 độc lập, duyệt lặp bị chặn, trả sửa không thay con trỏ công khai. Admin và Creator thao tác trên giao diện. |
| Q12 | PASS | Lọc, xem chi tiết, mở tác giả, theo dõi, lưu, Back, 503 có retry. Nguồn hệ thống và thanh lọc vẫn hoạt động. |
| Q13 | PASS | Sender thay ảnh, sửa và gửi. V2 bị trả, tác giả ẩn V1. Mở lại bản đã cấp và liên kết khách thành công. |
| Q14 | PASS | Admin workspace dựng, duyệt nội dung hệ thống trực tiếp, ẩn và đọc tài nguyên ghim. Kiểm tra restore trong unit catalog. |
| Q15 | PASS | QR, password đúng/sai, lời hồi âm, RSVP, thu hồi, chặn, hạn đọc trong bộ kiến trúc, Admin, Card Studio và MySQL. |
| Q16 | PASS | Hồ sơ và danh sách ở 1440×900, 1024×768, 768×1024, 390×844, 360×800, 320×680 và 844×390. VI/EN, phím, giảm chuyển động, reflow 640 CSS px với DPR2. 390 px có hàng sticker đầu trong khung. Không xác nhận mọi màn ở cả bảy cỡ. |
| Q17 | PASS | Đơn năm chờ, sai tiền/tham chiếu, sai trạng thái, hết hạn, failed, replay. Không tự đặt giá sau xác nhận. |
| Q18 | PASS | Unit kiểm biên UTC, gia hạn sớm/muộn, năm nhuận. HTTP kiểm đình chỉ, mất quyền và giữ nguyên giá. |
| Q19 | PASS | Trình duyệt chọn và bỏ ước tính Gói 19.000đ cho 20 người, tổng 20.000đ → 39.000đ → 20.000đ. Đơn Creator vẫn 20.000đ. Đã mua thì mở đơn cũ. Flash Sale, quyền cũ và tạm dừng được kiểm riêng trong bộ Gói. Lỗi thời gian của bộ nguyên bản ghi riêng ở trên. |
| Q20 | PASS | Hai tab chung đơn, quote đổi chi phí bị từ chối, retry sau mất phản hồi lấy đúng một nháp. Khi giữ chỗ cấp nháp chưa giải quyết, hoàn tiền bị chặn. |
| Q21 | PASS | Doanh thu sau hoàn 0, 8.000, 8.019, 8.020, 20.000 và 40.000 với chi phí 8.000 cho trần lần lượt 0, 0, 0, 1, 600 và 1.600 đồng. |
| Q22 | PASS | MySQL 8.4, pool 5, hai người mua, hai xác nhận và hai replay đồng thời. Hai bút toán, phí 1.600đ, ghi nhận 38.400đ. |
| Q23 | PASS | Hoàn từng phần, toàn bộ, đảo thứ tự, hoàn đơn đầu hoặc sau ở 0%, 3% và 5%. Hai lượt 20.000đ rồi hoàn một lượt trả lại phí lần lượt 0đ, 600đ và 1.000đ. |
| Q24 | PASS | Hai lệnh rút đồng thời nhận 200/409. Giữ chỗ khi chưa rõ, chặn đường vòng khi thiếu số dư, ghi âm sau chi qua khoản thiếu. |
| Q25 | PASS | Chặn khai trùng cùng mã chứng cứ. Điều chỉnh có revision và bút toán bù. Chưa mở phân bổ chứng cứ nhiều tác phẩm. |
| Q26 | PASS | Chạy trước và sau trên fixture tách biệt. Cờ mặc định tắt, bật dần, lỗi nguồn mới và thử tắt hồ sơ rồi khôi phục. |
| Q27 | PASS | Migration 050 → 051 trên fixture có tài khoản, chạy lại, db:ping và db:verify. Dump và khôi phục bản có 4 tài khoản, 8 thiết kế, 4 phiên bản tác phẩm, 2 ảnh thiết kế, 2 PNG Creator, 2 pin quà. Đối chiếu hash và sổ trên bản phục hồi. Thử quyền qua API khi khởi động lại fixture ban đầu. |
| Q28 | UNVERIFIED | Có số đo dưới đây. Thiếu ngưỡng được chốt và thử tải nhiều tác giả đồng thời, chưa đủ kết luận hiệu năng. |
| Q29 | PASS | Dừng bán khi còn đơn, khởi động lại, ngừng báo giá mới, nhận sự kiện đang chờ, giữ quyền tạo nháp đã mua và sao kê. |
| Q30 | PASS | Đối chiếu HEAD, staged, WIP, diff, SHA-256 tệp mới. R độc lập kiểm tra các sửa đổi trọng yếu và fixture thuần bộ nhớ. |

### Hiệu năng trên cùng workload

Hai vòng xen kẽ mỗi phiên bản, cùng máy Windows, Chromium 1440×900, giảm chuyển động, `npm run dev`, JSON trống mới, cờ Creator tắt. Thiệp có 20 sticker và hiệu ứng mở. Dùng nearest rank, đơn vị ms, [mẫu thô](../local/creator-community-qa-20261217/perf.jsonl). Máy đồng thời chạy QA khác. Không coi biến thiên là kết luận nhân quả.

| Tác vụ | Số lần mỗi bản | Gốc p50 / p95 | Mới p50 / p95 |
|---|---:|---:|---:|
| Lưu nháp qua HTTP | 40 | 13,04 / 15,06 | 12,26 / 19,85 |
| Đọc nháp | 40 | 4,87 / 5,98 | 4,83 / 6,90 |
| Đọc catalog sticker | 40 | 20,84 / 27,83 | 21,86 / 38,08 |
| Tìm sticker, chờ hai khung | 24 | 34,22 / 50,34 | 36,00 / 50,89 |
| Khoảng cách khung khi kéo | 66 | 16,70 / 16,70 | 16,70 / 16,80 |
| Mở editor đến lúc thấy sticker | 2 | 526,42 / 565,08 | 537,62 / 546,70 |

Mở editor có 76 → 78 request. Phản hồi đọc nháp 7.023 byte và catalog 289.955 byte không đổi. Heap trình duyệt báo xấp xỉ 12,11 MiB cả hai. Các đường mở Studio mới đọc cờ tính năng. Cần đo lại p95 lưu và catalog trên máy không có tác vụ nền, cả khi bật cộng đồng và kho có nhiều phiên bản. Không thay đổi module cũ chỉ dựa trên các mẫu này.

## Cơ chế tài chính đã thử

Mô phỏng ghi doanh thu thuần sau hoàn, chi phí đã duyệt, phụ phí, tiền chờ đối soát, khả dụng, giữ chỗ, đã rút và thiếu hụt. Dùng đồng nguyên, BigInt cho nhân và chia. Ở mức cố định, phí tối đa là phần nguyên của 5% × max(0, thuần − chi phí). Không thu bù phần đã bỏ qua. Khi đổi tỷ lệ, tính trên doanh thu còn lại theo thứ tự bán với mức của từng lần. Khoản hoàn và điều chỉnh dùng phí còn thực giữ.

Bán 20.000đ với chi phí duyệt 8.000đ cho lãi tính phí 12.000đ. Phí 600đ, ghi nhận 19.400đ, lợi nhuận sau phí 11.400đ. Phương trình kiểm tra là thuần = ghi nhận + phí và ghi nhận = chờ + khả dụng + giữ chỗ + đã rút − thiếu hụt. Không tính tiền Gói và đăng ký năm vào doanh thu bán mẫu.

## Rà soát, quyết định còn mở và phạm vi chưa đạt

I/Q là Codex chính dựa trên GPT-6, biến thể runtime cụ thể UNVERIFIED. A/C/D và một phần Q dùng GPT-6.3 Astra xhigh, B và một phần Q dùng GPT-6.2 Sol high, R dùng GPT-6.3 Astra xhigh, tách khỏi người viết. Các agent dùng lại theo thứ tự phase, tối đa ba agent phụ. I giữ điểm ghi file dùng chung. R xác nhận các sửa đổi quyền, treo MySQL pool một kết nối, đổi phiên, báo cáo sai phiên bản, nguồn khi nhân bản, tặng lại, giữ chỗ cấp quyền và chống chi vượt số dư. R chạy 41 kiểm thử thuần bộ nhớ cùng các probe bổ sung ở lần cuối. Không có phê duyệt phát hành. Bộ browser tổng quát chạy trước phần bổ sung ước tính Gói trong hộp mua mẫu mô phỏng. Lượt Chromium riêng của Creator chạy lại cả G1–G5 sau bổ sung này.

- **D01–D04** chưa chốt giá năm, điều khoản gia hạn, định mức công tự làm, bằng chứng, chi phí dùng chung, ưu đãi, tỷ lệ thực thu và quy tắc phân bổ khi điều chỉnh. Admin mô phỏng nhập chi phí theo mã chứng cứ. Chưa có quy trình duyệt chứng từ đầy đủ hay trang thay đổi chính sách phí.
- **D05–D06** chưa chốt quyền dùng lại mẫu và sticker thương mại. Chưa làm gói sticker độc lập, remix, chia tiền, hoặc cấp giấy phép riêng cho sticker đi kèm mẫu. Từ 18/12, ảnh và sticker của chính Creator được chọn sau khi duyệt có thể đi kèm mẫu theo D06. Có thể dùng sticker đã duyệt để gửi thiệp cá nhân. Không suy ra quyền bán lại từ việc tải được ảnh. Dấu nguồn mới không thể chứng minh nguồn gốc mọi bản tặng lại từ trước thay đổi.
- **D07–D08** chưa chốt quy trình khiếu nại, vi phạm, SLA duyệt, xử lý hoàn và chi thật, xác minh người nhận, thời gian tạm giữ và khoản thiếu. Hiện có hàng đợi, lý do, báo cáo và lịch sử trong ứng dụng. Chưa có vòng kháng nghị đầy đủ hoặc trung tâm thông báo riêng. Phải có quy trình xử lý khi Designs lỗi dài hạn và còn `reservedAt`. Hiện chỉ thử lại cùng mã, chặn hoàn xen giữa.
- **D09–D10** chưa mở công cụ G7, chưa có ngân sách hiệu năng, hạn mức vận hành, đồng ý nhóm thử hay lịch lưu chứng cứ. Chưa thử tải thật hoặc thử trên thiết bị vật lý. Bìa minh họa tự sinh, chưa cho chọn bìa tùy ý. Đã thêm cắt ảnh ngày 18/12. Chưa có công cụ chọn riêng tập hợp nét. Lưu nét vẽ lấy các nét của trang đang mở, giữ bản gốc chỉnh được. Nhãn trường chỉ điều khiển binding trong mẫu đã tách, không khóa toàn bộ bố cục trên editor của Sender. Không mở giao dịch thật cho đến khi các chính sách, nhà cung cấp, tính nhất quán, tra soát và phục hồi được phê duyệt.
