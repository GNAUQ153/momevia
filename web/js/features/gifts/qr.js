import qrcode from "../../vendor/qrcode.js";

qrcode.stringToBytes = (value) => Array.from(new TextEncoder().encode(value));

// Viền trắng (px) quanh mã trong ảnh QR; ảnh story cắt bớt viền này vì thẻ trắng đã làm vùng yên tĩnh.
export const QR_MARGIN = 24;

export function giftQrDataUrl(link) {
  const qr = qrcode(0, "M");
  qr.addData(link, "Byte");
  qr.make();
  return qr.createDataURL(6, QR_MARGIN);
}
