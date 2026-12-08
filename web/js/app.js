// Browser entrypoint kept stable; routing/events live in app/main.js.
// compat.js phải đứng đầu để bù API thiếu trước khi mô-đun nào khác chạy.
import './core/compat.js';
import './app/main.js';
