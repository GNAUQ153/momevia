# Momevia G7 · Đưa bản SEO lên `momevia.io.vn`

## Bắt đầu ở đây

Gói SEO bổ sung nội dung cho Google đọc trực tiếp, chỉ rõ URL chính của từng trang, liên kết bản sinh nhật tiếng Việt với bản tiếng Anh và công bố sitemap gồm chín URL. Bản này cũng tối ưu ảnh và CSS của trang chủ. Sau phát hành, Search Console cho biết Google đọc sitemap ra sao, đã lập chỉ mục những URL nào, và ghi nhận lượt hiển thị, lượt nhấp theo trang và truy vấn. Những chỉ số đó cần thời gian quan sát.

**Nếu bạn chưa có quyền quản trị**, việc đầu tiên là gửi tài liệu này cho người hoặc đơn vị đang quản lý website. Họ có thể trực tiếp thực hiện các bước dưới đây hoặc cấp quyền vào đúng hệ thống cho tài khoản của bạn. Có quyền quản trị trong ứng dụng Momevia vẫn cần tài khoản riêng cho hPanel, Railway và Search Console.

> **Mẫu nhắn cho người quản lý website**
>
> Anh/chị xác nhận giúp ai đang quản lý hosting Hostinger, backend Railway và Google Search Console của `momevia.io.vn`. Em cần người phụ trách kiểm lại QA10, xác minh bản sao lưu và phát hành bản SEO G7 theo hướng dẫn đính kèm. Nếu cần bàn giao, vui lòng mời tài khoản của em trực tiếp trên từng hệ thống. Sau khi phát hành, nhờ anh/chị gửi lại mã bản phát hành, kết quả kiểm tra và trạng thái sitemap.

**Trạng thái bàn giao 31/12/2026.** Đã có mã nguồn và gói Hostinger local. Ứng viên qua 114/114 ca HTTP Apache/PHP local và QA01–QA09. **QA10 còn FAIL** ở phép kiểm phản hồi `/changes` cho đồng bộ tiêu đề Card Studio tại `tests/browser/card-studio/live-editor.mjs:49`. Quyền production, bản sao lưu production và Search Console chưa được xác minh. Phép đọc website công khai lúc 12:05 giờ Việt Nam cho thấy `robots.txt`, `sitemap.xml` và một URL thử không tồn tại đều trả `200 text/html`. Đây là mốc trước phát hành.

## 1. Xác nhận quyền và địa chỉ đích

| Hệ thống | Mở và xác nhận | Nếu thiếu quyền |
| --- | --- | --- |
| Hostinger · Phục vụ website và chuyển tiếp API | Trong hPanel, vào **Websites → Dashboard** của `momevia.io.vn`. Mở File Manager và xác nhận thư mục `public_html` của đúng website. Kiểm tra có mục Backups hoặc xác định người giữ bản sao tệp. | Chủ hosting vào **Account Sharing → Give Access**, chọn đúng hosting plan và mời người vận hành. Nếu plan chứa nhiều website, chủ hosting có thể thực hiện trực tiếp hoặc dùng quyền truy cập tệp giới hạn theo website. Quyền DNS chỉ đủ cho thao tác trên tên miền. |
| Railway · Chạy backend | Vào project, chọn environment `production` và đúng service đích của relay Hostinger. Ghi tên project, service, deployment ID và SHA đang chạy. Đối chiếu repo và nhánh trong phần nguồn deploy của service. | Người quản trị mời qua **Project Settings → Members**, hoặc trực tiếp thực hiện bước Railway. |
| Google Search Console · Số liệu và sitemap | Chọn property hiện dùng cho `momevia.io.vn`. Người đọc cần thấy báo cáo **Performance**. Chủ property (**Owner**) gửi sitemap trong giao diện **Sitemaps**. | Chủ property cấp quyền qua **Settings → Users and permissions**. Nếu website chưa có property, người có quyền DNS xác minh property Domain `momevia.io.vn` bằng bản ghi TXT do Google cung cấp. Ghi rõ loại property vì URL-prefix và Domain có phạm vi báo cáo khác nhau. |

Dùng chức năng mời hoặc chia sẻ quyền trên từng dịch vụ. Giữ mật khẩu, token, khóa SSH và cấu hình relay riêng trong kho bí mật của tổ chức. Nếu chưa tìm được người giữ quyền, ghi **BLOCKED** cho hệ thống đó và chuyển việc xác minh cho đầu mối quản lý hosting hoặc tên miền.

[Chia sẻ quyền Hostinger](https://www.hostinger.com/support/1583777-how-to-share-access-to-your-account-at-hostinger/) · [Railway Project Members](https://docs.railway.com/projects) · [Quyền Search Console](https://support.google.com/webmasters/answer/7687615) · [Thêm và xác minh property](https://support.google.com/webmasters/answer/34592)

## 2. Xác nhận đúng bản phát hành và xử lý QA10

1. Người phát hành ghi SHA của mã đã duyệt. Nhánh bàn giao là `feat/momevia-seo-wave-a`. Nếu cần cập nhật từ nhánh đích trước khi phát hành, kiểm lại trên SHA sau cập nhật. Với nguồn Railway nối GitHub, xác nhận việc cập nhật nhánh có tự kích hoạt production hay có cổng duyệt. Thực hiện sao lưu ở mục 4 **trước khi** đưa bản duyệt vào nhánh có thể tự deploy.
2. Từ Git root của đúng SHA, với Node 22.13+ trong dòng 22 hoặc Node 24+, chạy các lệnh sau. Dùng dữ liệu thử cô lập và làm theo điều kiện trong [hướng dẫn vận hành Momevia](OPERATIONS.md). Trên Windows, đặt thư mục tạm và nhật ký trên ổ dữ liệu. `npm run build:hostinger` dựng lại đầu ra, nên lưu riêng bản gói local cũ cần giữ trước khi chạy.

   ```powershell
   node --version
   git rev-parse HEAD
   git status --short
   npm run build:hostinger
   npm run check
   npm test
   npm run test:architecture
   npm run test:browser
   ```

3. Ghi trạng thái từng lệnh. Chốt QA10 khi bài browser đồng bộ tiêu đề chạy đạt và các luồng liên quan đến tạo, mở lại và đọc thiệp cũng đạt. Nếu lỗi lặp, ghi vị trí thất bại bằng dữ liệu giả và xử lý trước khi đổi website thật. [Bài kiểm thử Card Studio](../tests/browser/card-studio/live-editor.mjs)
4. Kiểm gói `dist/hostinger-public/`. Đối chiếu `.htaccess`, `index.html`, các PHP, `robots.txt`, `sitemap.xml`, `assets/app/seo/` và các asset có hash. Ghi SHA nguồn, số tệp và checksum các tệp chính. Giữ nguyên một gói xuyên suốt kiểm thử và upload. Nếu có staging Hostinger, thử định tuyến, MIME, PHP relay và các luồng riêng tư của đúng gói tại đó.

   ```powershell
   $p = 'dist/hostinger-public'
   Get-ChildItem -LiteralPath $p -Recurse -File -Force | Measure-Object
   '.htaccess','index.html','robots.txt','sitemap.xml','api-relay.php','gift-share.php' |
     ForEach-Object { Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $p $_) }
   ```

Ứng viên local ngày 30/12 có 2.258 tệp và chín URL chuẩn. Khi build lại, dùng manifest của lần build mới để bàn giao. Trên máy triển khai đợt này, gói và bằng chứng gốc nằm trong `dist/hostinger-public/` và `local/seo-20261230/`. Các thư mục đó thuộc phần bàn giao local.

## 3. Chốt mốc Search Console trước khi đổi website

1. Trong đúng property, chọn **Performance → Search results** và loại tìm kiếm **Web**. Chọn ngày cuối mà báo cáo đã có dữ liệu đầy đủ.
2. Dùng bộ lọc **Date → Compare** để lấy hai kỳ 28 ngày liền nhau, hoặc xuất hai kỳ riêng. Ví dụ, nếu kỳ mới là 01/12–28/12 thì kỳ trước là 03/11–30/11. Giữ cùng phạm vi thiết bị, quốc gia và loại tìm kiếm.
3. Dùng **Export** để lưu bảng theo `Pages` và `Queries`. Ghi click, impression, CTR và vị trí trung bình. Ghi kèm property, khoảng ngày, bộ lọc và ngày xuất. CTR dùng tổng impression của chính hàng đang phân tích. Nếu chưa có quyền hoặc dữ liệu, ghi **BLOCKED** hoặc `chưa có dữ liệu` tùy nguyên nhân.

[Báo cáo Performance của Google](https://support.google.com/webmasters/answer/7576553)

## 4. Sao lưu production và kiểm tra khả năng khôi phục

1. Tại hPanel, chọn **Websites → Dashboard → Backups** của đúng website. Tạo hoặc chọn bản sao lưu tệp ngay trước cửa sổ phát hành. Tải bản sao về kho nội bộ của tổ chức và ghi ID hoặc đường dẫn, giờ Việt Nam, kích thước và SHA-256.
2. Mở danh sách tệp và xác nhận có đúng `public_html`, `.htaccess`, `index.html`, PHP hiện hành và các asset đang được HTML tham chiếu. Ghi nhận các tệp `robots.txt`, `sitemap.xml` và xác minh Google đang tồn tại, nếu có. Với bản sao cấp hosting plan, xác định chính xác phần dành cho `momevia.io.vn` để khôi phục riêng. File bí mật `momevia-relay-private.php` được quản lý ngoài `public_html` và giữ tại vị trí hiện hành.
3. Tại Railway, mở **Service → Deployments**, ghi deployment ID và SHA trước phát hành. Xác nhận có thể khôi phục bản đó trong thời hạn lưu giữ. Chức năng rollback có thể đưa cả image và cấu hình deployment cũ trở lại. Kiểm tra cấu hình, DB và volume sẽ trỏ đúng đích trước khi sử dụng.
4. Chốt người thao tác, giờ phát hành, SHA gói, QA10, vị trí bản sao lưu và người quyết định khôi phục. Nếu chưa xác minh được bản production để khôi phục, ghi **BLOCKED** và giữ website ở bản đang chạy.

[Tải bản sao lưu Hostinger](https://www.hostinger.com/support/5981435-how-to-download-backups-at-hostinger/) · [Rollback trên Railway](https://docs.railway.com/deployments/deployment-actions)

## 5. Phát hành Railway trước, Hostinger sau

1. **Railway.** Bản kết hợp có sửa `web/js/shared/` nên áp dụng thứ tự trong [quy trình PR của dự án](../.github/pull_request_template.md). Phát hành đúng SHA đã duyệt qua nguồn deploy hiện hành. Nếu production đã chạy đúng SHA, ghi bằng chứng đối chiếu. Đợi deployment thành công và kiểm `GET /api/auth/health` ở backend đã xác nhận và qua `https://momevia.io.vn/api/auth/health`. Cả hai phải trả JSON `200`. Đợt SEO này dùng tiếp DB, volume và cấu hình relay hiện hành.
2. **Hostinger.** Vào `public_html` của đúng domain. Upload **nội dung bên trong** `dist/hostinger-public/`. Đưa các asset có hash và tài liệu SEO lên trước để những đường dẫn mới có tệp khi bật định tuyến. Sau đó cập nhật các file PHP, HTML đầu vào, `robots.txt`, `sitemap.xml` và `.htaccess` theo một lần phát hành. Giữ asset của bản trước trong cửa sổ khôi phục. Đối chiếu các tệp ẩn, checksum và cấu hình cache sau upload.
3. **Xác nhận.** Chạy các kiểm tra ở mục 6 ngay sau khi gói có hiệu lực. Chỉ chuyển sang Search Console khi smoke test đạt.

## 6. Kiểm thử nhanh trên website thật

Kiểm GET và HEAD của cả chín URL. Mong đợi HTML `200`, đúng nội dung, một thẻ canonical trỏ về chính URL, và HEAD có status/header đúng, body rỗng.

```text
/
/explore
/about
/thiep-sinh-nhat
/thiep-moi-sinh-nhat
/thiep-cuoi
/huong-dan-tao-thiep-online
/loi-chuc-sinh-nhat
/en/birthday-cards
```

| Phép kiểm | Kết quả mong đợi |
| --- | --- |
| `GET /robots.txt` và `GET /sitemap.xml` | `200`. Robots là `text/plain` và chỉ tới sitemap HTTPS. Sitemap là XML với đúng chín URL. |
| `/index.html?utm_source=g7-qa`, URL dư dấu `/` và domain www | Chuyển về URL HTTPS chuẩn, giữ query, kết thúc hữu hạn. |
| `/explore?style=birthday&cardType=greeting` | Bộ lọc sinh nhật và thiệp chúc còn hiệu lực, HTML có `noindex`. |
| `/seo-g7-check-khong-ton-tai`, `/assets/app/seo/home.html`, `/api/seo-g7-check-khong-ton-tai` | Cả ba trả `404`. URL API trả JSON. |
| `/thiep-sinh-nhat` và `/en/birthday-cards` | Kiểm cửa sổ mới chưa chọn ngôn ngữ. Mỗi URL dùng đúng `lang`, canonical riêng, có hreflang `vi` và `en` hai chiều, gồm cả tự tham chiếu. Liên kết đổi ngôn ngữ đưa đúng URL. |
| Hai bài nội dung và trang sinh nhật | Kiểm desktop và mobile giả lập. CTA mở đúng bộ lọc, chọn và xem trước mẫu, mở editor. Thao tác ghi chỉ thực hiện với fixture hoặc tài khoản thử được cấp phép. |
| Một thiệp thử được cấp phép | Mở với vai trò phù hợp, kiểm quyền xem, reader CSS, `X-Robots-Tag: noindex, nofollow, noarchive` và `Cache-Control: private, no-store`. Khi URL có `invite` hoặc `r`, kiểm không có `og:url`. Ghi kết quả bằng định danh đã che, tránh đưa URL thiệp vào nhật ký. |

Ví dụ kiểm HTTP trên PowerShell. Các lệnh chỉ đọc URL công khai.

```powershell
$site = 'https://momevia.io.vn'
curl.exe -sS -i "$site/robots.txt"
curl.exe -sS -i "$site/sitemap.xml"
curl.exe -sS -I "$site/en/birthday-cards"
curl.exe -sS -I "$site/index.html?utm_source=g7-qa"
curl.exe -sS -I "$site/seo-g7-check-khong-ton-tai"
curl.exe -sS -i "$site/api/seo-g7-check-khong-ton-tai"
curl.exe -sS -i "$site/api/auth/health"
```

## 7. Gửi sitemap và theo dõi kết quả

1. Chủ property mở **Sitemaps**. Dưới **Add a new sitemap**, nhập `https://momevia.io.vn/sitemap.xml` hoặc `sitemap.xml` nếu giao diện đã điền tiền tố. Bấm **Submit** và ghi trạng thái, thời điểm. Kiểm lại đến khi Google đọc được sitemap. [Báo cáo Sitemaps](https://support.google.com/webmasters/answer/7451001)
2. Trong **URL Inspection**, nhập lần lượt hai URL bài mới và hai URL sinh nhật VI/EN. Dùng **Test live URL** để xác nhận Google có thể truy cập trang hiện tại. Ghi canonical khai báo và canonical Google chọn nếu có, cùng trạng thái lập chỉ mục. Dùng **Request indexing** cho trang ưu tiên đã kiểm tra đạt. Đánh dấu việc gửi sitemap và việc Google lập chỉ mục thành hai trạng thái riêng. [URL Inspection](https://support.google.com/webmasters/answer/9012289)
3. Ngày 7 và 14, kiểm lại chín URL và ghi số đã lập chỉ mục trên tổng chín. Ngày 28 và 56, dùng cùng property, bộ lọc và cách chọn kỳ như mục 3 để so sánh. Với URL mới chưa có số nền, ghi số kỳ hiện tại và để trống tỷ lệ tăng trưởng. Click Search Console và phiên Momevia là hai nguồn riêng. Bộ sự kiện hiện tại chưa ghép được tỷ lệ tạo thiệp theo từng trang SEO.

## 8. Khôi phục nếu kiểm tra thất bại

1. Dừng rollout nếu có dữ liệu riêng trong HTML, sai cache của thiệp, vòng lặp redirect, API bị trả HTML, asset chính không tải hoặc editor/reader bị lỗi. Tạm hoãn gửi sitemap và yêu cầu lập chỉ mục.
2. Khôi phục đồng bộ `.htaccess`, HTML, PHP và asset Hostinger từ điểm sao lưu của đúng website. Đối chiếu lại relay. Nếu backend vừa đổi và cần trở về phiên bản tương thích, dùng đúng deployment Railway đã ghi tại mục 4. Giữ nguyên dữ liệu nghiệp vụ khi khôi phục lỗi SEO.
3. Chạy lại các kiểm tra ở mục 6 trên bản đã khôi phục. Ghi lỗi, kết quả, thời điểm và phiên bản trước/sau. Nếu đã gửi sitemap, xác minh HTTP và tập URL đang được phục vụ trước khi cập nhật Search Console.

## 9. Biên bản bàn giao

| Mục | Điền kết quả thực tế |
| --- | --- |
| Người phụ trách, domain và giờ Việt Nam |  |
| SHA gói, checksum và kết quả QA10 |  |
| Hostinger, điểm sao lưu và người đã xác minh |  |
| Railway service, deployment ID/SHA trước và sau |  |
| Kết quả smoke và đường dẫn bằng chứng |  |
| Property Search Console, hai kỳ baseline, trạng thái sitemap và URL Inspection |  |
| Kết quả phát hành hoặc rollback | `PASS` / `FAIL` / `BLOCKED` / `NOT RUN` / `UNVERIFIED` |
