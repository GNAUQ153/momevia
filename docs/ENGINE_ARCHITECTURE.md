# Kiến trúc engine của Momevia

Momevia chia công nghệ theo chức năng. Mỗi chức năng là một **engine** đứng sau một hợp đồng chung, nên có thể thay engine này bằng engine khác mà không sửa phần còn lại của ứng dụng.

```
                      Momevia (JavaScript thuần, module theo tính năng)
                                        │
   ┌───────────────────┬────────────────┼──────────────────┬───────────────────┐
   │ Design Studio     │ HTML Studio    │ Animation Engine │ 3D Experience     │
   │ DesignEngine      │ TransformEngine│ MotionEngine     │ SceneEngine       │
   │ Konva             │ Moveable       │ Web Animations   │ Three.js          │
   │                   │ (vùng chính)   │ ParticleEngine   │                   │
   │                   │                │ PixiJS (hạt)     │                   │
   └───────────────────┴────────────────┴──────────────────┴───────────────────┘
                                        │
                Shared Design Data Model: Canvas document schema v2
                (validateDocument, thư viện phần tử, tài nguyên ảnh, bản nháp có revision)
                                        │
                        Node.js + MySQL (Railway) · tĩnh trên Hostinger
```

## Nguyên tắc

1. **Canvas document là nguồn dữ liệu duy nhất.** Engine chỉ đọc và ghi qua document (schema v2). Không lưu JSON riêng của Fabric, Konva hay Three.js lên máy chủ. Vì vậy đổi engine không ảnh hưởng bản nháp, thiệp đã gửi hay trang người nhận.
2. **Chỉ engine được chạm vào thư viện của nó.** Phần còn lại gọi qua `web/js/engines/index.js`. `tests/unit/runtime/engines.test.mjs` chặn việc import trực tiếp `vendor/konva.mjs`, `konva-studio.js`, `vendor/moveable.mjs`, `moveable-controls.js`, `vendor/pixi.mjs`, `pixi-field.js`, `gift-runtime/effects.js`, `celebrations.js`, `heavy-particles.js`, `three-card.js`, `desk-scene.js` từ nơi khác.
3. **Tải lười.** Engine nặng (Konva, Moveable, PixiJS, Three.js) chỉ tải khi người dùng mở tính năng đó. Motion cần gọi đồng bộ nên được khởi tạo sẵn.
4. **Không dùng thư viện có điều khoản rủi ro.** Không dùng GSAP: giấy phép "No Charge" của Webflow hạn chế dùng trong công cụ tạo hoạt ảnh không cần code, đúng loại sản phẩm của Momevia. Chỉ dùng thư viện MIT/Apache/OFL hoặc API có sẵn của trình duyệt.

## Mã nguồn

| Tệp | Vai trò |
|---|---|
| `web/js/engines/engine-contracts.js` | Lớp trừu tượng `DesignEngine`, `MotionEngine`, `ParticleEngine`, `SceneEngine`, `TransformEngine` |
| `web/js/engines/engine-registry.js` | `EngineRegistry`: đăng ký, chọn và tải engine |
| `web/js/engines/index.js` | Composition root: engine nào đang được dùng |
| `web/js/engines/design/konva-design-engine.js` | Design Studio hiện tại (Konva) |
| `web/js/engines/motion/web-animations-engine.js` | Animation Engine hiện tại (Web Animations API) |
| `web/js/engines/particles/pixi-particle-engine.js` | Hạt nặng hiện tại (PixiJS, WebGL) |
| `web/js/engines/particles/dom-particle-engine.js` | Engine hạt "không vẽ": hiệu ứng chạy bằng DOM như trước |
| `web/js/engines/scene/three-scene-engine.js` | 3D Experience hiện tại (Three.js) |
| `web/js/engines/transform/moveable-transform-engine.js` | Tay cầm vùng thiết kế chính hiện tại (Moveable) |

### Hợp đồng

- **`DesignEngine.open({ snapshot, sceneId, policy, assetUrl, onApply, onClose, inlineHost, signal })`** trả về `{ dialog, close }`. Engine gọi `onApply(patch)` với patch độc lập engine; Designer áp patch bằng `applyFabricWorkspacePatch`. Engine mới phải sinh **đúng định dạng patch này**.
- **`MotionEngine`**: `createMotion`, `applySurface`, `playElement`, `finishTypewriter`, `sceneTransition`, `playAmbience`, `playReaction`, `playCelebrations`. Phải tôn trọng giảm chuyển động qua `createMotion(isEnabled)`.
- **`ParticleEngine.mount(host)`** trả về `{ play(plan, { signal, paused, seed }), dispose }` hoặc `null` khi thiết bị không vẽ được. `plan` là dữ liệu độc lập engine (`engines/particles/particle-system.js`); khi nhận `null`, hiệu ứng chạy bằng DOM.
- **`SceneEngine`**: `mountCard(host, data, signal, options)` trả về viewport `{ dispose, setDesign, setPrint, setAngle, seek, play }`. `mountBackdrop(host, signal, options)` trả về `{ look, wake, dispose }`. Cả hai trả về `null` khi thiết bị không có WebGL; nơi gọi phải có phương án dự phòng. `preloadCard()` (không bắt buộc) tải trước thư viện để `mountCard` gắn ngay; nơi gọi dùng nó để giới hạn thời gian chờ tải.
- **`TransformEngine.attach({ container, signal, snap, onStart, onChange, onEnd })`** trả về `{ setTarget, dragStart, update, stop, dispose }`. Engine chỉ báo hộp hiển thị mới `{ x, y, width, height, rotation }` theo toạ độ logic của artboard; vùng thiết kế tự tính bố cục, vẽ và lưu một lần vào store. Engine không đọc hay ghi Canvas document.

### Thêm engine mới

1. Tạo lớp kế thừa hợp đồng tương ứng, khai báo `static get id()` và cài đủ phương thức.
2. Đăng ký trong `web/js/engines/index.js`:
   ```js
   designEngines.register('moi', async () => (await import('./design/moi-design-engine.js')).MoiDesignEngine);
   ```
3. Thử khi QA, không cần đổi mặc định: trong DevTools chạy `localStorage.setItem('momevia:engine:design', 'moi')`. Chỉ id đã đăng ký mới có hiệu lực.
4. Khi engine mới đủ tính năng và qua toàn bộ test: đổi `defaultId`, sau đó gỡ engine cũ.

## Lộ trình

| Giai đoạn | Nội dung | Trạng thái |
|---|---|---|
| 1. Khung kiến trúc | Hợp đồng, sổ đăng ký, adapter bọc code hiện có, test ranh giới | **Xong** |
| 2. Design Studio → Konva | `KonvaDesignEngine` thay Fabric; Fabric đã gỡ | **Xong** (2.1, 2.2, 2.3) |
| 3. HTML Studio → Moveable | `TransformEngine` + `MoveableTransformEngine` thay tay cầm tự viết trong vùng thiết kế chính | **Xong** |
| 4. Animation Engine | `ParticleEngine` + PixiJS cho hạt nặng; `playCelebrations` vào `MotionEngine` | **Xong** |
| 5. 3D Experience | Mọi điểm gọi Three.js và hiệu ứng đi qua `SceneEngine`/`MotionEngine` | **Xong** |

### Điểm gọi

Không còn file nào gọi thẳng thư viện hay runtime của engine: danh sách `pending` trong `tests/unit/runtime/engines.test.mjs` đã rỗng từ giai đoạn 5. Điểm gọi mới phải đi qua `web/js/engines/index.js`.

## Giai đoạn 2: Design Studio bằng Konva

Konva là Design Engine mặc định và duy nhất từ bước 2.3. Fabric.js đã được gỡ khỏi mã nguồn, bản build và `package.json`.

**Cách làm.** Konva chỉ lo tương tác: chọn, kéo, co giãn, xoay (Transformer), bắt dính, căn chỉnh. Mọi phần tử trừ chữ được vẽ bằng bộ vẽ SVG dùng chung (`features/canvas-editor/element-svg.js`, cùng bộ vẽ ảnh bìa và trang người nhận), nên hiển thị giống hệt người nhận thấy. Chữ dùng `Konva.Text` với font thật của trang. Khi sửa chữ, một ô nhập HTML được đặt chồng lên, nên bộ gõ tiếng Việt (Telex/VNI) hoạt động chuẩn. Kết quả trả về đúng định dạng patch cũ (`layouts`, `order`, `visibility`, `commands`, `styles`) và áp bằng `applyFabricWorkspacePatch`.

| Tệp | Vai trò |
|---|---|
| `web/js/engines/design/konva-design-engine.js` | Engine: tải Konva (`web/js/vendor/konva.mjs`, build từ `scripts/build/konva-vendor.mjs`) |
| `web/js/engines/design/konva/konva-studio.js` | `KonvaStudio`: giao diện, stage, bảng lớp, căn chỉnh, Áp dụng |
| `web/js/engines/design/konva/konva-element-factory.js` | `KonvaElementFactory`: dựng node cho từng lớp |
| `web/js/engines/design/konva/konva-text-editor.js` | `KonvaTextEditor`: sửa chữ bằng ô nhập HTML |
| `web/js/engines/design/konva/konva-geometry.js` | Hàm thuần đổi layout ⇄ node (có unit test) |
| `web/js/engines/design/konva/konva-surface.js` | `KonvaSurface`: cài `DesignSurface` cho các bảng dùng chung |
| `web/js/features/canvas-editor/text-runs.js` | Đo từng dòng chữ và chiều cao phần tử bằng renderer của người nhận |

**Bước 2.1 đã có:** chọn lớp bằng chuột hoặc bảng lớp; kéo, co giãn, xoay; bắt dính tâm/biên; dịch bằng phím mũi tên (Shift = 10px); căn trái/giữa/phải/trên/dưới; căn và chia đều nhiều lớp; ẩn/hiện, khóa tạm, đổi thứ tự lớp; sửa chữ; tải PNG; Ctrl+S, Esc, giữ Tab trong hộp thoại; vẽ lại SVG sắc nét sau khi co giãn.

**Bước 2.2 đã có:**
- `DesignSurface` (`web/js/engines/design/design-surface.js`): giao diện trung lập giữa các bảng và engine. Gồm sự kiện `selection`/`modified`, `geometry`/`setGeometry` theo layout Momevia, và `previewStyle`.
- Bảng thuộc tính số, bảng kiểu và thanh chỉnh nhanh (`fabric-inspector.js`, `fabric-properties.js`, `fabric-quickbar.js`) nhận `surface` thay vì canvas Fabric. Bảng chỉ biết `DesignSurface`; Konva cài bằng `KonvaSurface`.
- Chọn nhiều lớp (Shift+bấm, Ctrl+A, dịch bằng mũi tên). Phím tắt Ctrl+D, Ctrl+C/X/V, Delete, Ctrl+Z/Ctrl+Y/Ctrl+Shift+Z. Lịch sử hoàn tác trong phiên (`KonvaHistory`, 60 bước). Nhân bản và xóa dùng lệnh `clone`/`remove` của patch. Bản sao giữ kiểu đang xem trước.
- Xem trước kiểu: chữ đổi trực tiếp trên `Konva.Text`; hình, ảnh, vector được vẽ lại bằng bộ vẽ SVG dùng chung.
- Bảng lớp chỉ dựng lại khi danh sách đổi. Trước đây, sửa một ô số rồi bấm ngay sang bảng lớp thì cú bấm bị mất.

**Bước 2.3 đã có:**
- Chữ hoa đầu đoạn: đo từng dòng bằng renderer của người nhận (`measureTextRuns`) rồi đặt lại trong một `Konva.Group`. Sửa nội dung, đổi bề rộng, hoàn tác đều dựng lại các dòng.
- Bố cục "giấy thư" tự chảy (`stationeryFlow`): chữ trong vùng chảy được đẩy xuống theo chiều cao thật, giấy bao quanh dài ra, bản vẽ cao thêm. Node ghi `momeviaFlowOffsetY` và `momeviaFlowHeightRatio` để khi Áp dụng quy về đúng toạ độ gốc, không trôi. Ảnh nền giấy được cắt 9 mảnh (`paperSlices`) nên viền giữ nguyên khi giấy dài ra.
- Đọc vị trí theo điểm neo thật: `nodeShape` và `visualGeometry` tính tâm từ `x/y + offset` (có xoay). Chữ tự giãn vẫn neo mép trên nên mở rồi Áp dụng không làm lệch bố cục. Căn chỉnh và bắt dính dời node theo tâm hiển thị.
- Nền vân giấy (`paper-grain-v1`) như trang người nhận.
- Chặn tải PNG khi chú thích ảnh dài tràn khỏi bản vẽ hoặc đè lên lớp nội dung khác (đo bằng renderer của người nhận). Cảnh báo cập nhật sau mỗi lần chỉnh và hoàn tác.
- Đổi mặc định sang Konva và gỡ Fabric: `fabric-studio.js`, `fabric-drop-cap.js`, `fabric-shortcuts.js`, `fabric-surface.js`, `fabric-design-engine.js`, `scripts/build/fabric-vendor.mjs`, gói `fabric` trong `package.json`. `jsdom` (trước đi kèm Fabric) được khai báo riêng trong `devDependencies` cho unit test.
- Ba bản kiểm tra thủ công gắn với nội bộ Fabric (`fabric-export.mjs`, `dropcap-editor.mjs`, `caption-editor-history.mjs`) được bỏ. Phần tương đương nằm trong `tests/browser/konva-studio.mjs`: trang thư có giấy tự chảy mở rồi Áp dụng không trôi, sửa chữ hoa đầu đoạn chỉ đổi nội dung.

**Khác với Fabric (chấp nhận được):** ảnh có chú thích ngoài trang giấy thư hiển thị chú thích trong khung ảnh (như ảnh bìa), không dời các lớp bên dưới như Fabric đã làm. Dữ liệu lưu không đổi; cảnh báo xuất PNG vẫn đo theo trang người nhận.

## Giai đoạn 3: tay cầm vùng thiết kế chính bằng Moveable

Vùng thiết kế chính (DOM, `features/canvas-editor/stage.js`) dùng Moveable 0.53 (MIT, bản JS thuần) cho chọn, kéo, đổi cỡ và xoay. Trước đây chỉ kéo thân và một tay cầm góc dưới phải; xoay phải gõ số.

**Cách làm.** Moveable bám vào khung chọn (`.editor-selection-outline`), không bám vào lớp thật. Khung chọn bao cả nhóm phần tử, nên nhóm co giãn và xoay như một khối. Engine báo hộp hiển thị mới; `stage.js` quy về hộp lưu (`savedBox`), vẽ ngay các lớp (`paintedLayouts`) và chỉ ghi vào store một lần khi thả tay, nên một thao tác là một bước Hoàn tác. Giấy thư tự chảy vẫn giữ độ lệch và tỉ lệ giữa hộp hiển thị và hộp lưu như trước.

| Tệp | Vai trò |
|---|---|
| `web/js/engines/transform/moveable-transform-engine.js` | Engine: tải Moveable (`web/js/vendor/moveable.mjs`, build từ `scripts/build/moveable-vendor.mjs`) |
| `web/js/engines/transform/moveable-controls.js` | `MoveableControls`: cấu hình Moveable, phím bổ trợ, đổi sự kiện thành hộp (có unit test) |
| `web/js/features/canvas-editor/stage-transform.js` | Hàm thuần: `savedBox`, `paintedLayouts`, `transformOptions`, `settleBox` |
| `scripts/build/moveable-styled.mjs` | Thay `css-styled` trong gói Moveable: nạp CSS bằng constructable stylesheet |

**Đã có:**
- 8 tay cầm đổi cỡ (màn hình cảm ứng chỉ 4 góc, cỡ 24px) và tay cầm xoay. Shift khi xoay: bước 15°.
- Ảnh giữ tỉ lệ khi đổi cỡ, giữ Shift để đổi tự do. Nhóm luôn co giãn đều; chữ trong nhóm đổi cỡ theo như trước.
- Bắt dính vào mép, tâm thiệp và mép/tâm các lớp khác, có đường gióng. Alt tạm tắt, ô "Căn hút" tắt hẳn. Khi thả gần mép hoặc tâm thiệp, vị trí được đặt khít (`settleBox`) vì Moveable đo theo pixel màn hình.
- Kéo bằng chuột và chạm. Lớp đang được chạm giữ nguyên node qua lần vẽ lại do việc chọn, để chạm đầu tiên vừa chọn vừa kéo được.
- Lớp khóa hoặc thuộc Creator template: chỉ có viền chọn, không có tay cầm.

**CSP.** Moveable mặc định chèn thẻ `<style>` nội tuyến, bị `style-src 'self'` chặn. Lúc build, `css-styled` được thay bằng `moveable-styled.mjs`, nạp đúng CSS đó qua `document.adoptedStyleSheets`. Không cần nới CSP. Build báo lỗi nếu gói còn tạo thẻ `<style>`.

**Đã bỏ:** `logicalPoint`, `gestureLayout`, `snapLayout` (`store.js`), `dragGroupCorner` (`group-layout.js`) cùng tay cầm `.editor-resize-handle` và đường gióng `.editor-guide`.

## Giai đoạn 4: hạt nặng bằng PixiJS

Pháo hoa (B07), pháo giấy (B01), cánh hoa (B02), sao trôi (B03) và đom đóm (B04) được vẽ bằng PixiJS 8 (MIT) trên WebGL: nhiều hạt hơn, có trọng lực, lực cản, lắc và nhấp nháy, mà không tạo hàng trăm thẻ DOM. Bong bóng, bướm và hoa (B05, B06, B08) dùng hình SVG nên vẫn chạy bằng DOM.

**Cách làm.**
- Hiệu ứng mô tả bằng *plan* dữ liệu (`engines/motion/runtime/particle-plans.js`).
- `particle-system.js` là phần vật lý thuần, có unit test; PixiJS chỉ vẽ trạng thái đó.
- Engine hạt được composition root truyền vào `WebAnimationsMotionEngine`, nên mã hiệu ứng không import PixiJS.
- Mỗi cảnh dùng một canvas, tức một WebGL context, cho mọi lượt phát, kể cả pháo hoa lặp lại. Canvas được giải phóng sau 8 giây nghỉ, khi cảnh bị gỡ hoặc khi mất WebGL context.

**Khi nào vẫn dùng DOM.** Hiệu ứng tự quay về bản DOM cũ, không đổi dữ liệu thiệp, khi:
- máy không có WebGL thật (`failIfMajorPerformanceCaveat`) hoặc bật tiết kiệm dữ liệu;
- không tải được gói PixiJS;
- trang không nạp `engines/index.js`;
- QA đặt `localStorage 'momevia:engine:particles' = 'dom'`.

Giảm chuyển động, tạm dừng và chuyển tab dừng hoặc giữ hạt giống như hiệu ứng Web Animations.

| Tệp | Vai trò |
|---|---|
| `web/js/engines/particles/pixi-particle-engine.js` | Engine: kiểm tra GPU trước rồi mới tải `web/js/vendor/pixi.mjs` (build từ `scripts/build/pixi-vendor.mjs`) |
| `web/js/engines/particles/pixi-field.js` | `PixiParticleField`: một canvas cho mỗi cảnh, texture theo hình hạt, vòng lặp khung hình |
| `web/js/engines/particles/particle-system.js` | Sinh và mô phỏng hạt theo plan (hạt giống cố định khi test) |
| `web/js/engines/motion/runtime/particle-plans.js` | Plan của B01–B04, B07 |
| `web/js/engines/motion/runtime/heavy-particles.js` | Cầu nối hiệu ứng ↔ engine hạt, quay về DOM khi cần |

**Gói và CSP.**
- `pixi-vendor.mjs` chỉ gói WebGL renderer, Graphics và ParticleContainer: khoảng 400 KB, chỉ tải ở lần phát hạt đầu tiên.
- Bản vá `pixi.js/unsafe-eval` thay các hàm sinh mã bằng `new Function`, nên giữ được `script-src 'self'`.
- Build báo lỗi khi gói thiếu bản vá, hoặc có thẻ `<style>` nội tuyến hoặc Worker/Blob URL.
- Lớp `[data-gift-effect]` vẫn có mặt suốt lượt phát như bản DOM.

## Giai đoạn 5: mọi điểm gọi đi qua engine

Năm file cuối cùng còn gọi thẳng runtime đã chuyển sang engine; giao diện và hành vi không đổi.

| Tệp | Trước | Sau |
|---|---|---|
| `features/gift-runtime/index.js` | import `effects.js`, `celebrations.js` | `motionEngine()` (như `renderer.js`) |
| `features/gift-runtime/three-opening.js` | `import('./three-card.js')` trong giới hạn 1250 ms | `sceneEngine()` + `preloadCard()` trong cùng giới hạn, rồi `mountCard` |
| `features/gift-runtime/sender-envelope.js` | `mountThreeCard` | `sceneEngine().mountCard` |
| `features/canvas-editor/sender-preview.js` | `mountThreeCard` | `sceneEngine().mountCard` |
| `features/marketing/hero-envelope.js` | `mountThreeCard` | import động `engines/index.js` rồi `mountCard` |

- **Trang chủ.** `hero-envelope.js` nằm trong gói tải đầu của trang chủ, nên import `engines/index.js` động: composition root (~30 KB) chỉ tải cùng mô hình 3D, không làm nặng lần tải đầu.
- **Huỷ giữa chừng.** `mountCard` là hàm bất đồng bộ, nên sau khi chờ, nơi gọi kiểm tra lại `signal`. Đã huỷ thì không báo lỗi "không hiển thị được 3D".
