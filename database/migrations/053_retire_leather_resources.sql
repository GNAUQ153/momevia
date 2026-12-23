-- Gỡ 4 loại da khỏi danh mục Card Studio: Da rắn, Da trăn ánh ngọc, Da cá sấu cognac, Da cá sấu.
-- Chỉ xoá 8 dòng tài nguyên Hoa văn/Nền và lịch sử phiên bản của chúng. Code đã ẩn các dòng này từ 23/12/2026
-- (RETIRED_SKINS), nên Studio và Admin không đổi gì sau khi xoá.
-- Thiệp đã gửi, bản nháp và mẫu lưu tên họa tiết ngay trong nội dung thiệp, không trỏ vào các bảng này,
-- nên vẫn hợp lệ và hiển thị đúng. Phải sao lưu database trước khi chạy.

-- Xoá lịch sử trước vì studio_catalog_versions có khoá ngoại trỏ vào studio_catalog_items.
DELETE FROM studio_catalog_versions
WHERE kind = 'resource' AND id IN (
  'pattern-crocodile', 'pattern-snakeskin', 'pattern-crocodile-cognac', 'pattern-python-pearl',
  'background-crocodile', 'background-snakeskin', 'background-crocodile-cognac', 'background-python-pearl'
);

DELETE FROM studio_catalog_items
WHERE kind = 'resource' AND id IN (
  'pattern-crocodile', 'pattern-snakeskin', 'pattern-crocodile-cognac', 'pattern-python-pearl',
  'background-crocodile', 'background-snakeskin', 'background-crocodile-cognac', 'background-python-pearl'
);

INSERT IGNORE INTO schema_migrations(version) VALUES ('053_retire_leather_resources');
