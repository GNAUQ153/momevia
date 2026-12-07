// Hình học vùng chọn trên thiệp chính: dùng chung cho trình chỉnh thiệp (khung chọn nhiều, kéo khung chọn)
// và Studio (căn chỉnh, dàn đều).

// Hộp bao thẳng (không xoay) của một phần tử đã xoay quanh tâm: dùng cho khung chọn nhiều và khung kéo chọn.
export function elementBounds({ x, y, width, height, rotation = 0 }) {
  const angle = rotation * Math.PI / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const outerWidth = width * cos + height * sin;
  const outerHeight = width * sin + height * cos;
  return { x: x + (width - outerWidth) / 2, y: y + (height - outerHeight) / 2, width: outerWidth, height: outerHeight };
}

/** Hộp bao chung của nhiều phần tử (toạ độ thiệp). */
export function unionBounds(models) {
  const boxes = models.map(elementBounds);
  const left = Math.min(...boxes.map(box => box.x));
  const top = Math.min(...boxes.map(box => box.y));
  const right = Math.max(...boxes.map(box => box.x + box.width));
  const bottom = Math.max(...boxes.map(box => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Hai hộp (toạ độ thiệp) có chạm nhau không. */
export const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
