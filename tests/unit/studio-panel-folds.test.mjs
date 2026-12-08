import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = file => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('Bỏ chọn phần tử thì bảng nhóm hiện lại đúng mục đang mở và vị trí cuộn như trước khi chọn', () => {
  const studio = source('web/js/features/card-studio/studio/studio.js');
  const render = studio.slice(studio.indexOf('  #renderPanel(force = false) {'), studio.indexOf('  #focusSection() {'));
  // Rời bảng nhóm sang bảng phần tử: ghi nhớ các mục gập/mở và vị trí cuộn.
  assert.match(render, /if \(pickedElement && leavingGroup\) \{[\s\S]*?this\.#panelMemory = \{ key: this\.#panelKey, open: folds\.map\(fold => fold\.open\), scroll: this\.#panelBody\.scrollTop \};/);
  // Sang nhóm khác thì quên, quay lại đúng nhóm cũ thì khôi phục rồi xoá bộ nhớ.
  assert.match(render, /else if \(!pickedElement && this\.#panelMemory\?\.key !== key\) this\.#panelMemory = null;/);
  assert.match(render, /if \(restore\) \{[\s\S]*?fold\.open = restore\.open\[index\][\s\S]*?this\.#panelBody\.scrollTop = restore\.scroll;/);
  // Khôi phục sau khi bảng đã có nội dung (đủ chiều cao để cuộn tới vị trí cũ).
  assert.match(render, /this\.#panel\.set\.update\(design\);\s*if \(restore\)/);
});
