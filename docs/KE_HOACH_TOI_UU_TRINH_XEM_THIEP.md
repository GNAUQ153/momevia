# Kế hoạch tối ưu trình xem thiệp Momevia trên mọi thiết bị

**Ngày lập 24/12/2026** · Mốc khảo sát `feat/wip-all-packages-20261224` tại `22b6dd43`, có thay đổi cục bộ. Trạng thái hiện tại là kế hoạch triển khai. Các ngưỡng dưới đây là mục tiêu thử nghiệm, cần đo trên bản build và máy thật.

## 1. Mục tiêu và phạm vi

Người nhận mở bất kỳ link hoặc QR hợp lệ của Card Studio đều có thể vào đúng thiệp, mở phong thư, xem đủ nội dung, chuyển trang và tương tác theo quyền. Khi tài nguyên thiếu hoặc máy yếu, trình xem giảm chi phí trang trí ngay trong phiên. Người nhận vẫn đọc được và tiếp tục từ vị trí đang xem. Máy đáp ứng tốt được dùng hiệu ứng của người tạo.

- Áp dụng tại trình xem công khai `/g/:slug`, bao gồm thiệp chúc, thiệp mời, mọi kiểu đóng gói, mẫu tích hợp, bộ từ catalog, thiết kế tự tạo, bản đã gửi còn hỗ trợ và mẫu mới. Cả link thường, link mời, link có mã nhận, mật khẩu, danh sách người nhận và đường vào từ QR đều đi qua kiểm tra quyền hiện hành.
- Bảo toàn ảnh, màu, bố cục, font hỗ trợ tiếng Việt, nội dung, chữ ký, thứ tự trang, vùng chạm, vị trí cuộn, zoom, lời nhắn dài, trạng thái biểu mẫu, nhạc, video, quà và các tương tác chủ đích. Có thể giảm mật độ trang trí, độ phân giải tạm thời và chuyển động lặp. Khi giảm chuyển động, vẫn hiện trạng thái cuối và đường tiếp tục.
- Bảo toàn dữ liệu thiết kế, bản chụp lúc phát hành (snapshot), mã link, quyền mở/gửi/đọc, hành vi thu hồi và hết hạn. Giữ thông báo hiện tại của định dạng đã ngừng hỗ trợ qua `mountRetiredPlayer`. Loại trừ chỉnh sửa Studio, Admin, trang chủ, catalog, gói dịch vụ, thanh toán và thay đổi quy tắc nghiệp vụ.
- Các lỗi cần xử lý riêng gồm tải chậm trước lần chạm, đơ khi bung phong thư, giật liên tục khi đọc, bộ nhớ tăng theo số lần mở và tải lại bất thường. Mỗi lỗi cần phép đo và bằng chứng riêng.

## 2. Bằng chứng đầu vào và điều còn chưa rõ

Hai link sản xuất được người dùng cung cấp là hai ca tái hiện. Chỉ dùng mã A/B trong báo cáo. Dữ liệu dưới đây lấy từ WebKit 27.2 trên Windows, cấu hình Playwright iPhone 13, viewport 390 × 664, DPR 3. Các lượt đối chứng chặn ghi và yêu cầu media. Dung lượng tính từ Resource Timing, loại trừ tài liệu HTML và phần media đã chặn.

| Quan sát | A · Vé hẹn dưới cây thông | B · Quả cầu tuyết |
|---|---:|---:|
| Dung lượng tài nguyên qua hai lượt mặc định hoàn chỉnh | 2,73–2,80 MB | 2,82 MB |
| Animation đang chạy lúc đọc | 181 | 184 |
| Trung vị khoảng cách giữa các lần gọi requestAnimationFrame khi đọc, hai lượt | 195 / 202 ms | 175 / 211 ms |
| Bỏ riêng hiệu ứng mở và nền, một lượt | 16 ms | 254 ms |
| Mô phỏng mức an toàn, một lượt, trung vị / P95 trong 4 giây | 15 / 29 ms | 15 / 29 ms |
| Tài nguyên khi mô phỏng mức an toàn | 0,88 MB | 2,70 MB |

- A dùng hiệu ứng xoáy cánh hoa và bốn lớp nền. B dùng tuyết, bụi vàng và sticker động. Khi đã bỏ hiệu ứng mở và nền trên B, dừng ba animation `cs-sway` rồi bật lại cho kết quả 154 → 15 → 160 ms. Năm ảnh riêng của B chiếm khoảng 1,82 MB. Một ảnh 2172 × 724 hiển thị khoảng 392 × 131 CSS px. Một bản RGBA ở độ phân giải gốc cần xấp xỉ 6 MiB.
- Phép thử an toàn kết hợp giảm chuyển động, bỏ hiệu ứng mở/nền trong dữ liệu trả về cho trình duyệt thử và ẩn lớp vân giấy SVG. Cả hai vào được màn đọc. Phép thử kết hợp chưa xác định đóng góp riêng của từng lớp. Cần kiểm lại độ trung thực hình ảnh và mọi tương tác.
- Hai lượt thăm dò ban đầu quá hạn chờ 6,5 giây khi mở. Sau khi tăng thời gian quan sát đã đo được luồng đầy đủ. Giữ cả lượt lỗi trong lịch sử. Khoảng cách callback phản ánh mức nghẽn, không đo trực tiếp số khung hình GPU đã hiển thị.
- **UNVERIFIED** cho nguyên nhân Safari tải lại. Mỗi phiên hoàn chỉnh quan sát được một request tài liệu. Phân biệt khởi động lại tiến trình WebKit, điều hướng tài liệu, lỗi nạp mô-đun, dựng lại SPA do phiên bản thiệp thay đổi và người dùng chủ động tải lại. Cần log trên iPhone tương ứng thời điểm lỗi để kết luận thiếu RAM.
- Bằng chứng cục bộ nếu còn trong checkout gốc tại `local/qa-ios-gift-perf/` gồm `initial.json`, `comparison.json`, `effects.json`, `sticker-isolation.json`. Phép thử an toàn kết hợp được ghi trong phiên đo. File cục bộ có thể vắng ở worktree mới. Dùng fixture tổng hợp để tái lập, giữ riêng bản gốc và loại token, nội dung cá nhân, URL riêng khỏi log.

## 3. Quy tắc khoanh vùng và tránh xung đột

### 3.1. Kiểm tra đầu phiên và trước từng lần sửa

Chạy các lệnh chỉ đọc từ Git root. Đọc lại hướng dẫn áp dụng cho thư mục đích. Đối chiếu đúng checkout, nhánh, HEAD và môi trường của phiên thực hiện.

```powershell
git rev-parse --show-toplevel
git branch --show-current
git rev-parse HEAD
git status --short --branch
git diff --name-status
git diff --cached --name-status
git worktree list
```

1. Lập bảng cho từng đợt trước khi viết. Ghi lỗi tái hiện, bằng chứng, hàm cần sửa, nơi gọi trực tiếp và gián tiếp, file được phép ghi, phần phải giữ, người ghi, bài test trước/sau và cách hoàn tác. Dùng `rg` lần theo import động, nơi khởi tạo, callback, selector CSS, key dịch, hợp đồng API và test. Không dùng danh sách file trong kế hoạch như quyền sửa hàng loạt.
2. Lưu tình trạng staged, unstaged, untracked và dấu vân tay nội dung của các file liên quan ngoài cây mã nguồn. Kiểm tra lại từng file, kể cả file mới có thể vừa được tạo, trước mỗi patch. Nếu HEAD, nội dung hay người ghi thay đổi, đọc diff mới và khoanh lại trước khi tiếp tục.
3. Ưu tiên một worktree riêng từ mốc đã xác nhận khi có sửa song song. Worktree từ HEAD không mang theo WIP. Nếu thay đổi đang làm phụ thuộc WIP, dùng bản sao QA độc lập của đúng nguồn hiện tại để kiểm tra tích hợp. Chỉ đem phần thay đổi của nhiệm vụ về đúng checkout khi áp dụng sạch, xác nhận cả khác biệt ngữ nghĩa lẫn văn bản. Không tự lấy WIP làm một phần bản vá.
4. Mỗi file chỉ có một người ghi tại một thời điểm. Có thể song song đọc mã, thiết kế test và đánh giá số đo. Tuần tự hóa phần sửa dùng chung, build, đo hiệu năng và tích hợp. Tách test mới khi bài hiện có đang được chỉnh sửa. Nếu đụng cùng đoạn hoặc cùng hành vi chưa rõ chủ sở hữu, dừng phần đó, ghi rõ file/hàm và tiếp tục phần độc lập.
5. Cấm reset, stash, clean, restore, ghi đè file, tự chọn ours/theirs, đổi nhánh của người khác, thay toàn bộ định dạng hoặc cập nhật dependency ngoài phạm vi. Dùng patch nhỏ theo ngữ cảnh. Mở rộng phạm vi chỉ khi có bằng chứng và đã cập nhật bảng tác động. Hỏi trước nếu phải thay nghiệp vụ, quyền, dữ liệu hoặc mở rộng đáng kể.
6. Sau từng đợt đối chiếu diff, staged, file mới và các đoạn WIP ban đầu. Chạy `git diff --check` và kiểm tra riêng file chưa theo dõi. Trước khi tích hợp, thử áp patch trong bản sao từ trạng thái đích mới nhất, kiểm tra xung đột và chạy lại test trên kết quả tích hợp. Nếu đích thay đổi, kiểm lại từ đầu bước này. Chỉ hoàn tác phần do chính đợt đó tạo, sau khi xác nhận không có chỉnh sửa chen vào.

### 3.2. WIP quan sát tại mốc lập kế hoạch

Có 12 file đã sửa, chưa có file staged. Danh sách này là ảnh chụp tại thời điểm khảo sát. Cần kiểm kê lại khi bắt đầu.

| Nhóm | File cần bảo vệ |
|---|---|
| Ghi chú và kiểm thử | `CHANGELOG.md`, `tests/browser/gifts/card-reading.mjs`, `tests/unit/studio/card/card-studio.test.mjs` |
| Ngôn ngữ và giao diện | `web/assets/locales/en.json`, `web/assets/locales/vi.json`, `web/css/card-studio.css`, `web/css/color-mode.css` |
| Render và chuyển trang | `web/js/features/card-studio/render/card.js`, `web/js/features/card-studio/render/paper/page-turn.js` |
| Trình sửa và mô hình | `web/js/features/card-studio/studio/controls.js`, `web/js/features/card-studio/studio/panels/element-panel.js`, `web/js/shared/card-studio/model.js` |

### 3.3. Bản đồ mã nguồn và giới hạn chỉnh sửa

Các đường dẫn trong nhóm render dưới đây tính từ `web/js/features/card-studio/`. Chỉ sửa khi đo được vấn đề ở đúng lớp đó.

| Điểm cần kiểm tra | Hướng can thiệp có giới hạn | Hồi quy cần chặn |
|---|---|---|
| `web/js/app/main.js`, `web/js/app/reader-route.js`, `web/js/features/gifts/reader-request.js` | Khởi tạo chính sách khi đã có quyền và dữ liệu, gắn với vòng đời của route. Giữ luồng `reader-v1`, phiên người nhận và kiểm tra trạng thái | Mất query, gọi API hai lần, sai mật khẩu, nhận sai người, lặp render |
| `player.js`, `render/experience.js` | Truyền cấu hình chỉ cho `mode === 'public'`. Theo dõi từ mở đến đóng, hủy khi dispose | `preview-dialog.js` cũng gọi player. `preview.js`, Studio và Admin còn gọi trực tiếp `CardExperience` |
| `render/ambience.js`, `render/effects/`, `render/experience-motion.js`, `web/js/engines/particles/` | Cấp giới hạn trước khi tạo hạt, texture, WebGL, canvas và phương án DOM dự phòng | Hạ chất lượng lại tạo thêm DOM, mất nút tạm dừng, ảnh hưởng các nơi khác dùng engine |
| `web/js/shared/card-studio/render/paint.js`, `web/js/shared/card-studio/render/envelope-art.js`, `web/css/recipient-layout.css` | Chọn lớp vân giấy và mặt nạ theo chi phí, giới hạn selector vào player public | Ảnh xuất, preview, phong bì 3D, độ tương phản chữ, vùng bấm và Studio |
| `render/details.js`, `render/media/`, `render/experience.js` | Quản lý ảnh trang hiện tại, media, trạng thái đọc và tài nguyên đang chờ | Mất form, sai nhạc, mất vị trí trang, ảnh trắng khi lật, sai nội dung sau zoom |
| `web/js/core/module-load.js`, `web/js/app/main.js` | Trước tiên chỉ đọc cơ chế tải lại khi lỗi module. Xử lý riêng tài nguyên tùy chọn trong player | Thay đổi quy tắc phục hồi của toàn ứng dụng |
| `src/server/app.mjs`, `src/modules/gifts/routes.mjs`, `src/shared/asset-response.mjs` | Đọc hợp đồng ảnh riêng, quyền, cache, Range. Chỉ mở nhánh công việc backend nếu đo chứng minh cần | Lộ ảnh, sai bản ghim, vượt quyền, phá video hoặc âm thanh |

## 4. Thiết kế cơ chế dùng chung

### 4.1. Ưu tiên nội dung ngay từ lần mở đầu

1. Route hiện hành xác thực link, mật khẩu, người nhận và trạng thái thiệp. Chỉ sau bước đó mới dùng snapshot được phép xem. Trường hợp hết hạn, chưa được cấp quyền, bị thu hồi hoặc lỗi xác thực phải đi đúng giao diện hiện có ở mọi mức chất lượng.
2. Đọc đặc điểm trang đầu, bao bì, số hạt, sticker có chuyển động, lớp SVG, ảnh và media từ dữ liệu sẵn có. Tái sử dụng `cardOpeningEffects`, `cardBackgroundEffect`, `effectiveOpeningEffect` và quy tắc chọn trang đầu. Bao phủ cả snapshot cũ dùng `openEffect.kind`, `kinds` hoặc suy ra nền từ hiệu ứng mở. Không giải mã hàng loạt ảnh để đánh giá độ nặng.
3. Tạo một bộ điều khiển chất lượng cho từng player public. Đầu vào gồm ước lượng chi phí thiệp, kích thước hiển thị, DPR, tùy chọn giảm chuyển động/tiết kiệm dữ liệu, kết quả vẽ thực tế và tín hiệu lỗi. Đầu ra gồm giới hạn hạt, sticker, canvas, texture, ảnh tải trước và mức chuyển động. Mọi renderer có cùng nguyên tắc mặc định khi thiếu thông tin.
4. Hiện phong thư, hướng dẫn và điều khiển trước. Chọn mức nhẹ khi chưa đủ dữ liệu. Đừng đợi typography trang sau, thư viện hiệu ứng, âm thanh hay phép đo hoàn tất mới cho phép chạm. Vẫn thực hiện ngay thao tác mở khi người nhận chạm sớm. Hiệu ứng tới muộn thì bỏ qua nếu đã chuyển cảnh.
5. Khi có lỗi cục bộ, hủy riêng tác vụ trang trí và gọi cùng đường hoàn tất như mở thành công. Phải khôi phục đúng `inert`, focus, trạng thái nút, trang hiện tại và khả năng chạm. Mỗi thao tác chỉ hoàn tất một lần, kể cả khi người dùng chạm nhiều lần hoặc đổi route trong lúc đang tải.

### 4.2. Ngân sách đề xuất để thử nghiệm

Các số là điểm xuất phát cho A/B trên cùng workload. Đếm tổng của cả màn hình, kể cả lúc hiệu ứng mở chồng lên nền. Ưu tiên giữ chủ đề thiết kế bằng cách giảm mật độ, tần suất và số lớp vẽ đồng thời. Dùng một nơi lưu các ngưỡng. Ghi lại mọi điều chỉnh cùng số đo trước/sau.

| Giới hạn cho một player đang hiện | Đầy đủ | Cân bằng | Nhẹ | An toàn |
|---|---:|---:|---:|---:|
| Hạt nền chuyển động, tổng mọi loại | 60 | 30 | 10 | 0 |
| Sticker tự chạy đồng thời | 6 | 3 | 1 lượt ngắn | 0 |
| DPR trần của canvas trang trí | 2 | 1,5 | 1 | Tắt canvas trang trí |
| Tổng pixel canvas trang trí đang sống, gồm mask và buffer tạm | 2,2 triệu | 1,2 triệu | 0,6 triệu | 0 |
| Tác vụ giải mã ảnh chủ động song song | 3 | 2 | 1 | 1 ảnh cần xem |
| Trang ảnh được chuẩn bị thêm | 1 | 1 khi rảnh | 0 | 0 |
| Hiệu ứng mở | Theo thiết kế trong ngân sách | Giảm số hạt và lớp | Chuyển động ngắn | Vào trạng thái mở trực tiếp |

- Mức an toàn vẫn hiện sticker tĩnh, ảnh nội dung, chữ, nút, quà, trang phụ và form theo quyền. Tách canvas trang trí khỏi canvas có chức năng tương tác. Với nội dung phụ thuộc chuyển động, cung cấp thao tác chủ động tương đương, giữ nguyên logic và kết quả.
- Tính đồng thời số hạt và số animation vì một hạt có thể chạy nhiều animation. Ước lượng chi phí bitmap cơ bản theo `rộng × cao × 4` byte bằng kích thước thực của bitmap. Cộng buffer phụ và texture đang giữ, tránh đếm hai lần cùng tài nguyên. Đo bộ nhớ tiến trình, heap JavaScript và chi phí GPU riêng nếu công cụ hỗ trợ.
- Bật Reduce Motion phải hạn chế ngay từ trước khởi tạo. Tôn trọng nút tạm dừng của người nhận. Khi thiếu API về RAM, CPU, mạng hoặc WebGL, dùng mức khởi tạo nhẹ và kết quả đo ở phiên hiện tại. Không quyết định chỉ theo hệ điều hành, model máy, kích thước màn hình, slug hay ID mẫu.

### 4.3. Điều chỉnh khi đang xem

- Lấy mẫu có giới hạn bằng `requestAnimationFrame` lúc mở, chuyển cảnh và khi có hiệu ứng liên tục. Đo khoảng cách callback, số khoảng trống trên 50 và 100 ms, P50/P95 theo cửa sổ khoảng 2 giây. Tách thời gian chờ mạng, thời lượng hiệu ứng có chủ đích và độ trễ sau tương tác. Bỏ mẫu khi tab bị ẩn, khởi tạo lại cửa sổ khi quay lại.
- Thử hạ một mức nếu hai cửa sổ liên tiếp có P95 trên 50 ms hoặc nhiều hơn 20% khoảng cách vượt 50 ms. Nếu vẽ nghẽn liên tục, mẫu quá ít vì treo, mất WebGL context, lỗi cấp phát hoặc vượt trần pixel, bỏ ngay lớp tốn chi phí và chuyển sang mức an toàn khi cần. Chặn cấp phát trước khi vượt trần, vì tiến trình có thể bị đóng trước khi JavaScript bắt được lỗi.
- Chỉ tăng một mức sau ít nhất 8 giây ổn định với P95 dưới 25 ms, còn ngân sách, đang ở ranh giới cảnh phù hợp và người dùng cho phép chuyển động. Giãn tối thiểu 10 giây giữa các lần tăng. Không tự bật lại hiệu ứng đã bị tắt thủ công hoặc thất bại trong phiên. Thử thiết bị có tần số quét 30/60/120 Hz, hiệu chỉnh theo nhịp nền đo được.
- Giảm từ trang trí nền, chuyển động lặp và texture nặng đến hiệu ứng mở. Giữ DOM nội dung và trạng thái điều khiển. Dừng đo khi không có cảnh động cần đánh giá, hủy observer, timer, callback và tài nguyên khi thoát. Không tạo vòng lặp đo chạy vô hạn khi đọc tĩnh.

### 4.4. Phục hồi khi mở lại

- Ghi nhận tối thiểu các mốc bắt đầu dựng nội dung sau cấp quyền, phong thư tương tác được, bắt đầu mở, đọc được và rời trang. Phân biệt request tài liệu thật với `history.replaceState`, chuyển route, `pageshow.persisted`, poll trạng thái hoặc thay đổi `eventVersion`.
- Thử dấu tạm trong phiên với thời hạn ngắn, ví dụ hai lần khởi tạo bị gián đoạn trong 60 giây cho cùng bản thiệp thì lần sau chọn mức an toàn trước mọi hiệu ứng. Dùng định danh mờ theo phiên, không lưu URL, mã mời, mã nhận, nội dung hoặc quyền. Xóa khi hết hạn, đổi thiệp hoặc đã vào trạng thái ổn định. Nếu storage bị chặn hoặc mất sau crash, lần mở đầu nhẹ vẫn hoạt động.
- Loại trừ lần tải lại chủ động khi xác định được, trình duyệt back/forward, chuyển tab, người dùng chỉ xem bì thư rồi rời đi, đổi ngôn ngữ và cập nhật hợp lệ. Xem dấu gián đoạn là tín hiệu giảm tải, không dùng để kết luận crash hoặc lặp lại thao tác gửi.
- Khi lỗi hiệu ứng, không gọi tự reload. Cơ chế lỗi module hiện có giới hạn một lần trong 60 giây qua sessionStorage. Phân biệt lỗi module cốt lõi và module tùy chọn. Kiểm tra lỗi import, CSP, mất mạng, quyền hết hạn, HTTP 403/410 và giới hạn thử lại. Chỉ cho phép người dùng thử lại phần gặp lỗi khi thích hợp.

## 5. Thứ tự triển khai và điều kiện qua từng bước

Mỗi bước có bảng khoanh vùng mới theo mục 3. Ghi lại kết quả theo từng bước. Khi đo xấu đi, tách thay đổi vừa gây hồi quy, xử lý trong phạm vi đã xác nhận và chạy lại trên bản cuối.

### P0 — Chốt hiện trạng và bộ đo

- Kiểm tra Node 22.13+ thuộc nhánh 22 hoặc Node 24+, dependency, build, nhánh và nguồn phục vụ thật. Xác nhận app, cổng, proxy, storage, API, thư mục dữ liệu, mail, webhook, thanh toán. Dùng bản sao và dữ liệu JSON tổng hợp trên loopback. Chặn ghi ra ngoài, chỉ cho phép các luồng ghi qua fixture đã kiểm tra.
- Tạo bộ đo riêng dựa trên Playwright hiện có, ghi chỉ số từ chính trang và request. Dựng A/B tổng hợp theo đặc điểm ở mục 2, một thiệp tối giản và các ca mục 6. Tách lượt cold cache với lượt warm cache. Kiểm tra công cụ chặn request có vô hiệu hóa HTTP cache trước khi công bố kết quả warm.
- **Qua bước khi** tái hiện được luồng, có báo cáo trước sửa trên đúng nguồn, định danh phiên bản build, cấu hình máy và trạng thái từng test. Nếu chỉ tái hiện giật, tiếp tục điều tra reload độc lập.

### P1 — Chính sách chung và luồng an toàn

- Tách hàm chọn ngân sách thuần, kiểm thử với dữ liệu cũ, giá trị thiếu, trang nhiều lớp, Reduce Motion, mất GPU, chuyển mức và hủy. Cắm vào `mountCardPlayer` theo mode public. Giữ mặc định cho mọi caller còn lại. Ưu tiên tái sử dụng cơ chế hiện có trước khi tạo file mới.
- Hoàn thiện đường mở không phụ thuộc animation, kể cả khi Promise bị hủy hoặc không kết thúc. Kiểm thử đóng/mở nhanh, đọc trước khi hiệu ứng xong, mất kết nối giữa chừng, quà chỉ có vật phẩm và thiệp mời tự mở.
- **Qua bước khi** tất cả fixture hợp lệ mở được ở chế độ an toàn, các trường hợp bị chặn vẫn bị chặn, snapshot so sánh trước/sau hoàn toàn trùng nhau, preview và Studio hoạt động như baseline.

### P2 — Giảm chi phí vẽ

- Đo từng biến độc lập trên cùng thiệp. Lần lượt thử vân giấy, mặt nạ quanh chữ, bóng mờ, sticker, hạt, canvas mở, sau đó mới phối hợp. Chụp ảnh ở các trạng thái cố định và so sánh vùng chữ, phong thư, sticker và ảnh người nhận.
- Trong `CardAmbience`, chia tổng hạt theo số lớp trước khi tạo node, áp trần cho cả ảnh tùy chỉnh, bướm và hiệu ứng DOM dự phòng. Dừng animation của bản thu nhỏ bị che khi màn đọc đã mở. Tránh duy trì hai bản chuyển động của cùng một sticker.
- Giảm việc tính lại `feTurbulence`, blur và mask khi đo chứng minh cần. Cân nhắc texture tĩnh kích thước hữu hạn có thể dùng chung theo vật liệu. Khi bỏ lớp nhiễu, bỏ đúng lớp phủ để tránh nền đen hoặc mất hình. Duy trì tương phản chữ và độ nét khi zoom.
- Với `preloadFlowerTextures`, chỉ chuẩn bị tập texture cần thiết khi còn ngân sách, giới hạn giải mã đồng thời, tránh quét pixel ảnh lớn trên luồng chính khi mở. Kiểm tra vùng nhớ của canvas cắt sprite, mask và nguồn tạm. Giới hạn Pixi lẫn fallback, giải phóng khi hủy và tránh tạo lại WebGL sau khi mất context liên tục.
- **Qua bước khi** nhịp cập nhật đạt mục tiêu ở mục 7, thao tác mở không kẹt và ảnh đối chứng không mất nội dung hay thay đổi thiết kế ngoài mức giản lược đã định.

### P3 — Ảnh, font, nhiều trang và media

- Kiểm kê request theo từng giai đoạn. Chỉ tải ảnh, font đang cần trước. Dùng lại logic `#preparePagePhotos` và node ảnh đã chuẩn bị. Giới hạn trang kế tiếp theo ngân sách. Hủy tải cũ khi đổi trang nhanh, giữ đúng trang đang lật và trạng thái đọc, giữ dữ liệu nhập của phần chi tiết thiệp mời.
- Đo kích thước gốc, kích thước CSS × DPR, mức zoom, số lần giải mã và request trùng. Khi có sẵn biến thể phù hợp, chọn theo nhu cầu, chỉ tăng độ nét khi zoom. Giữ crop, hướng ảnh, alpha và tỉ lệ. CSS thu nhỏ ảnh đơn thuần vẫn có thể giữ bitmap gốc. Lỗi ảnh trang trí không cản đọc, lỗi ảnh nội dung có chỗ giữ kích thước và cho phép thử lại.
- Giữ cơ chế phát media theo quyền và thao tác người dùng, giữ đồng bộ nhạc với âm thanh vật phẩm, pause, resume, mute, video, poster, Range. Tránh phát song song khi đổi cảnh. Kiểm tra bằng media thử được phép và tách kết quả có media khỏi phép đo A/B ban đầu.
- **Nhánh có điều kiện cho backend.** Chỉ đề xuất khi thiếu biến thể ảnh và số đo chứng minh cần. Khoanh phạm vi, chi phí lưu trữ, chiến lược tạo biến thể cho ảnh cũ và mới, giới hạn kích thước, khử trùng lặp xử lý, phục hồi khi lỗi và kiểm thử độc lập trước khi xin quyết định mở rộng. Giữ nguyên quyền từng request, ảnh ghim theo bản phát hành, cookie, invite, receipt, grant, thu hồi, cache riêng, JSON/MySQL và hợp đồng Range. Không triển khai backend hoặc migration trong đợt tối ưu client.
- **Qua bước khi** có bảng byte tải và bitmap trước/sau, không tải dồn trang sau, không lặp request vô ích và mở lại, zoom, chuyển trang, media đều qua kiểm thử.

### P4 — Vòng đời và chống lặp

- Áp dụng mục 4.4. Hủy tác vụ bằng vòng đời player, bỏ kết quả cũ khi route thay đổi. Kiểm tra `dispose`, `reset`, observer, RAF, timer, animation, canvas, texture, object URL, audio và event listener. Dọn đúng tài nguyên do player sở hữu. Bảo toàn poll trạng thái 15 giây và kiểm tra khi quay lại tab.
- Giả lập lỗi mạng, ảnh hỏng, thiếu module tùy chọn, mất WebGL, phiên bị ngắt, storage bị chặn. Chạy liên tiếp 20 vòng mở, đọc, chuyển trang nếu có, đóng, mở lại. Chạy thêm 20 vòng vào và rời route để phát hiện rò rỉ khi hủy toàn bộ player.
- **Qua bước khi** không có tự tải lại do hiệu ứng, gửi trùng, mất form, phát âm thanh trùng, nhân bản timer hoặc tài nguyên sống tăng đều sau khi dọn. Truy nguyên riêng rủi ro còn lại trên máy thật.

## 6. P5 — Ma trận kiểm thử và chống hồi quy

### 6.1. Bao phủ mẫu và tổ hợp

- Khi chạy, sinh danh sách từ `web/js/shared/card-studio/templates.js`, `web/js/shared/card-studio/model.js`, `src/modules/studio-catalog/defaults.mjs`, `src/modules/studio-catalog/occasion-sets.mjs` và catalog động có trong môi trường QA được phép. Mốc khảo sát có 27 ID mẫu tích hợp, 25 mục từ `studioOccasionSets()`, 21 lựa chọn mở kể cả `none`, 12 hiệu ứng nền và 10 kiểu chuyển trang. Các nguồn có thể trùng hoặc thiếu bộ do Admin tạo. Đối chiếu theo nguồn, ID và revision trước khi tính mẫu duy nhất.
- Chạy smoke mở và đọc **từng mẫu hợp lệ** trên WebKit và Chromium ở mức tự động và an toàn. Báo số đã chạy trên tổng số phát hiện, nêu từng mẫu thiếu dữ liệu hoặc bị bỏ qua. Mẫu mới được đưa vào lần chạy tiếp theo qua kiểm kê động. Với renderer mới chưa có ngân sách, mặc định an toàn và báo thiếu test.
- Kiểm tra từng hiệu ứng, cách đóng gói, kiểu chuyển trang và vật phẩm tối thiểu một lần. Ghép cặp các chiều hợp lệ, bổ sung ca cực đại và tổ hợp có lịch sử lỗi. Dùng `CARD_LIMITS` và bộ kiểm tra hiện hành để tạo dữ liệu đúng hợp đồng, gồm tới 8 trang, 40 phần tử theo giới hạn trang, 12 sticker phong bì, 8 vật trang trí ở mốc khảo sát. Ghi rõ tổ hợp loại trừ và lý do. Độ phủ tất cả mẫu khác với độ phủ toàn bộ tổ hợp và thiết bị.

| Nhóm | Điều kiện và thao tác | Kết quả cần quan sát |
|---|---|---|
| Tối giản và phức tạp | Thiệp trống hợp lệ, chỉ chữ, thư dài 5.000 ký tự, nhiều font VI/EN, nhiều ảnh, hình dạng giấy, vật phẩm độc lập, nhiều trang | Chữ đọc đủ, bố cục đúng, ký tự có dấu đúng, chạm và cuộn đến cuối được |
| Hiệu ứng | Ca A/B, hiệu ứng mở nặng cùng nhiều lớp nền, sticker lặp, ảnh động tùy chỉnh, mật độ tối đa, WebGL lỗi | Chi phí bị giới hạn từ trước khi tạo, hiệu ứng hỏng không chặn đọc |
| Nội dung tương tác | Thiệp chúc, thiệp mời, RSVP, lời hồi đáp, album, quà ngẫu nhiên, đếm ngược, video, zoom và chạm nhanh | Không đổi kết quả quà khi hạ mức, không gửi hai lần, không mất dữ liệu nhập hoặc focus |
| Quyền và phiên | Link thường, mật khẩu đúng/sai, invite, self, roster, single, receipt cũ, đổi người, hết hạn, thu hồi giữa phiên | Đúng nội dung và quyền tương ứng. Không lộ tài nguyên giữa phiên hoặc mở lại bản cũ sau thu hồi |
| Mạng và vòng đời | Cold/warm, chậm, mất kết nối, asset lỗi, 304, rời tab, khóa máy, xoay, back/forward, mở từ QR, tải lại thủ công | Hiển thị đúng trạng thái lỗi hoặc phục hồi, không nhân listener, không nhầm với crash |
| Ngoài vùng sửa | Tạo → lưu → mở lại → preview → gửi trong fixture → khách mở → phản hồi → chủ xem, kiểm tra Admin và trang khám phá | Đúng quyền, đúng thiết kế, không rò CSS hoặc chính sách giảm hiệu ứng sang nơi khác |

### 6.2. Thiết bị và môi trường

| Tầng | Cấu hình | Phạm vi |
|---|---|---|
| Tự động | WebKit, Chromium, Firefox nếu được hỗ trợ. Rộng 320, 375, 390, 430, 768, 1440 px. Dọc/ngang, DPR 1/2/3, Reduce Motion bật/tắt | Chạy theo tầng. Toàn bộ mẫu ở cấu hình đại diện, tổ hợp nặng và luồng quyền ở các cấu hình biên |
| Thiết bị thật | Ưu tiên iPhone gặp lỗi, thêm iPhone cấu hình khác, Android cấu hình thấp/trung và cao, Safari/Chrome desktop | Ghi model, OS, trình duyệt, phiên bản và tình trạng bộ nhớ nếu đo được. Thử mở trực tiếp, QR, Zalo và Messenger bằng link QA được phép |
| Điều kiện bất lợi | Mạng chậm có thông số cố định, giới hạn CPU nếu công cụ hỗ trợ, thiếu WebGL, lỗi tải một phần, tab nền | Ghi rõ mô phỏng, tốc độ, RTT và hệ số CPU. Không áp kết quả giả lập thành bằng chứng iOS thật |

Trên iPhone, ghi giờ lỗi, bước chạm, thông báo Safari và số lần tải lại. Nếu có máy Mac và quyền sử dụng, đối chiếu Web Inspector với log trang và chẩn đoán hệ thống ở đúng thời điểm, gồm sự kiện áp lực bộ nhớ nếu có. Đối chiếu request HTML, API trạng thái và phiên dựng player. Loại thông tin nhạy cảm trước khi lưu. Thiếu thiết bị thì đánh dấu kiểm tra thiết bị đó **BLOCKED**, nguyên nhân chưa đủ chứng cứ là **UNVERIFIED**.

## 7. Cách đo và tiêu chí nghiệm thu

Chạy trước và sau trên cùng fixture, cùng trình duyệt, máy, mạng, build, media, trạng thái cache và kịch bản chạm. Đo tuần tự, xen kẽ bản gốc/bản sửa để hạn chế trôi điều kiện. Dùng tối thiểu 5 lượt cold và 5 lượt warm cho mỗi ca trọng điểm trên mỗi cấu hình chính. Lưu từng lượt, trung vị và cực đại. Với mẫu ít, chỉ dùng P95 cho tập khoảng cách khung hình đủ lớn và ghi cả số mẫu. Chụp riêng hình và trace để tránh làm nhiễu lượt đo.

| Chỉ số | Phương pháp và mục tiêu đề xuất |
|---|---|
| Mở và đọc | 100% ca hợp lệ trong ma trận đã chốt hoàn thành. Ca bị hạn chế phải trả đúng kết quả. 0 trang trắng, 0 crash, 0 reload ngoài dự kiến, 0 lỗi JS chưa xử lý |
| Tải đầu | Đo từ navigation start đến phong thư tương tác được, xác nhận nút nhận chạm thực. Mục tiêu trung vị ≤ 2,5 giây trên fixture loopback cấu hình chuẩn. Ghi riêng DNS/TLS, TTFB HTML, API, download, font, decode và render. Tách thời gian người dùng nhập mật khẩu |
| Phản hồi | Đo từ sự kiện chạm tới phản hồi nhìn thấy đầu tiên, mục tiêu trung vị ≤ 150 ms. Ghi riêng thời gian đến đọc được và thời lượng animation chủ đích. Dùng mốc trong trang, loại thời gian chờ của Playwright |
| Khi đọc | Quan sát ít nhất 15 giây sau khi ổn định. Mục tiêu P95 khoảng cách RAF ≤ 35 ms trên cấu hình 60 Hz ở mức tự động sau khi thích nghi, không treo > 500 ms khi đang đọc. Ghi thêm số khoảng trống > 50/100 ms, tốc độ nền và mức được chọn. Nếu thiếu mẫu do đơ, đánh lỗi thay vì bỏ lượt |
| Tài nguyên | Báo số request, byte truyền và byte sau giải nén theo nhóm, trước chạm/sau mở/sau zoom. Mức an toàn không tải gói hiệu ứng, texture hoặc canvas chỉ dùng cho hiệu ứng đã tắt. Không yêu cầu ảnh của toàn bộ các trang khi mở |
| Bộ nhớ | Ghi mốc trống, phong thư, đỉnh mở, đọc ổn định, đóng, sau vòng 1/5/10/20. Đếm node, canvas, pixel, texture, listener và tác vụ sống. Khi đã rời route và chờ dọn xong, tài nguyên do player sở hữu phải về 0. Điều tra xu hướng tăng sau khởi động nóng. Không cộng các đỉnh khác thời điểm thành RAM thiết bị |
| Độ trung thực | Đối chiếu ảnh cùng trạng thái ở mức đầy đủ và an toàn, dùng dữ liệu cố định. Kiểm tra chữ, chữ ký, crop ảnh, thứ tự lớp, chuyển trang, huy hiệu quà, nút và vùng chạm. Chấp nhận khác biệt trang trí đã mô tả. Mất nội dung hoặc tương tác là FAIL |
| Hồi quy | Ca nhẹ và desktop giữ mức chi tiết gốc khi đủ khả năng. Nếu trung vị tải, độ trễ hoặc lượng tải tăng > 10% trên ca đối chứng, đo lại cùng điều kiện và giải thích trước khi kết luận. Không hạ ngưỡng để hợp thức hóa kết quả |

### Lệnh và bằng chứng cần bàn giao

1. Từ thư mục gốc của bản thử cô lập, chạy `npm run build`, `npm run dev` và kiểm tra `http://localhost:4100` theo hướng dẫn. Nếu cổng đang thuộc tiến trình khác, bảo vệ phiên đó, dùng cổng loopback riêng đã kiểm tra và ghi rõ sai khác. Chạy bản build khớp nguồn ở cả hai phía so sánh.
2. Chạy `npm run check`, `npm test`, `npm run test:architecture`, `npm run test:browser` theo `docs/OPERATIONS.md`. Gỡ biến `MOMEVIA_DATA_DIR` kế thừa trong tiến trình test để harness dùng fixture riêng. Chứng minh trình duyệt nào thực sự chạy. Thêm bài WebKit chuyên biệt nếu bộ hiện tại chỉ dùng Chromium. Không thay đổi bài cũ để che lỗi.
3. Tái dùng `tests/unit/gifts/reader-request.test.mjs`, `tests/unit/runtime/module-load.test.mjs`, `tests/unit/runtime/particle-engine.test.mjs`, `tests/unit/media/paper-rendering.test.mjs`, các luồng trong `tests/browser/gifts/` và `tests/browser/card-studio/`. Bổ sung ca chính sách, hủy, tải lại và giới hạn bộ nhớ mà test hiện có chưa phát hiện. Kiểm tra test mới thực sự được harness gọi.
4. Lưu bằng chứng cục bộ đã ẩn danh theo mã phiên riêng gồm mốc Git và WIP, cấu hình, danh sách mẫu, số liệu từng lượt trước/sau, trace/thời điểm lỗi, ảnh đối chiếu, kết quả từng ca và lệnh tái lập. Bảo vệ dữ liệu cũ. Không đưa log thô, URL riêng, file cá nhân hoặc bản build vào Git.
5. Báo **PASS**, **FAIL**, **BLOCKED**, **NOT RUN** hoặc **UNVERIFIED** cho từng tiêu chí. Phân biệt lỗi có sẵn và hồi quy. Chỉ công bố kết quả trên phạm vi đã đo. Nếu có sửa quyền, tài chính hoặc thao tác có thể mất dữ liệu, cần người rà soát độc lập theo AGENTS.md. Thiếu reviewer thì bước tương ứng là BLOCKED.

## 8. Tích hợp và hoàn tác

- Kiểm lại danh sách file cuối với phạm vi đã chốt, thử tích hợp sạch trên bản sao đích mới nhất, so sánh WIP và index, chạy lại bộ kiểm tra bị ảnh hưởng. Nếu chuẩn bị PR có thay đổi production, thêm mục đầu `CHANGELOG.md` theo quy ước sau khi đối chiếu WIP và tránh trùng.
- Tổ chức thay đổi thành phần chọn chất lượng, phần áp dụng ngân sách và phần phục hồi để có thể gỡ từng phần. Dùng cơ chế cấu hình sẵn có nếu phù hợp. Kiểm tra cả trường hợp bật và tắt. Khi có hồi quy, ngừng nâng mức, quay về mức nhẹ đã kiểm chứng hoặc hoàn tác đúng patch gây lỗi trong bản thử. Không xóa hay chuyển đổi thiệp đã lưu.
- Bàn giao danh sách file và hàm đã sửa, số đo trước/sau, mức thay đổi chất lượng nhìn thấy, phạm vi đã thử, thiết bị còn thiếu, hướng xử lý nếu có sự cố và agent/model thực tế. Quyền triển khai mã cục bộ tách biệt với stage, commit, push, PR, merge và deploy. Chỉ thực hiện các thao tác đó khi được giao rõ ràng.
