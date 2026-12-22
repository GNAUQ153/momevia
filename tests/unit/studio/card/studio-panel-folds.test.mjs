import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = file => fs.readFileSync(new URL(`../../../../${file}`, import.meta.url), 'utf8');

test('Bỏ chọn phần tử thì bảng nhóm hiện lại đúng mục đang mở và vị trí cuộn như trước khi chọn', () => {
  const studio = source('web/js/features/card-studio/studio/studio.js');
  const render = studio.slice(studio.indexOf('  #renderPanel(force = false) {'), studio.indexOf('  #focusSection() {'));
  // Rời bảng nhóm sang bảng phần tử: ghi nhớ các mục gập/mở và vị trí cuộn.
  assert.match(render, /if \(showingProperties && this\.#panelKey === parentKey\) \{[\s\S]*?key: parentKey,[\s\S]*?scrollTop: this\.#panelBody\.scrollTop,[\s\S]*?\[fold\.dataset\.panelFold, fold\.open\]/);
  // Sang nhóm khác thì quên, quay lại đúng nhóm cũ thì khôi phục rồi xoá bộ nhớ.
  assert.match(render, /if \(!showingProperties\) \{\s*const backState = this\.#panelBackState;\s*this\.#panelBackState = null;\s*if \(backState\?\.key === parentKey\)/);
  assert.match(render, /backState\.folds\.get\(fold\.dataset\.panelFold\);[\s\S]*?fold\.open = open;[\s\S]*?scrollTop = backState\.scrollTop;[\s\S]*?this\.#panelBody\.scrollTop = scrollTop;/);
  // Khôi phục sau khi bảng đã có nội dung (đủ chiều cao để cuộn tới vị trí cũ).
  assert.match(render, /this\.#panelBody\.replaceChildren\([^\n]*\);\s*this\.#panel\.set\.update\(design\);\s*let scrollTop = 0;/);
});
