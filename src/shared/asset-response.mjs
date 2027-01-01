import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { pipeline } from 'node:stream';

// So sánh yếu cho If-None-Match của GET, không tách dấu phẩy bên trong entity-tag.
export function matchesEntityTag(header, etag) {
  if (typeof header !== 'string') return false;
  const value = header.trim();
  if (value === '*') return true;
  const token = /(?:W\/)?"[\x21\x23-\x7e\x80-\xff]*"/y;
  let offset = 0,
    matched = false;
  while (offset < value.length) {
    while (value[offset] === ' ' || value[offset] === '\t' || value[offset] === ',') offset++;
    if (offset === value.length) break;
    token.lastIndex = offset;
    const item = token.exec(value);
    if (!item) return false;
    matched ||= item[0].replace(/^W\//, '') === etag;
    offset = token.lastIndex;
    while (value[offset] === ' ' || value[offset] === '\t') offset++;
    if (offset < value.length && value[offset] !== ',') return false;
  }
  return matched;
}

// Chỉ dùng cho ảnh mẫu tĩnh công khai, sau khi đã xác thực ID và render thành công.
export function sendBuiltinThumbnail(req, res, bytes) {
  if (res.destroyed || res.writableEnded) return;
  const etag = `"${createHash('sha256').update(bytes).digest('hex')}"`;
  const headers = {
    'cache-control': 'public, no-cache',
    etag: etag,
    'x-content-type-options': 'nosniff',
  };
  if (matchesEntityTag(req.headers['if-none-match'], etag)) {
    res.writeHead(304, headers);
    return res.end();
  }
  res.writeHead(200, { ...headers, 'content-type': 'image/webp', 'content-length': bytes.length });
  return res.end(bytes);
}

export function streamMediaAsset(res, { filePath, range, headers: responseHeaders, headOnly = false }) {
  if (res.destroyed || res.writableEnded) return;
  const size = statSync(filePath).size;
  const headers = { ...responseHeaders, 'accept-ranges': 'bytes' };
  let start = 0,
    end = size - 1,
    status = 200;
  // Range sai dạng hoặc xin nhiều đoạn (bytes=0-1,5-9): bỏ qua và trả cả tệp (200), như trước khi hỗ trợ Range.
  // Chỉ trả 416 khi đúng dạng một đoạn nhưng nằm ngoài cỡ tệp.
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range) : null;
  if (m && (m[1] || m[2])) {
    start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start) {
      res.writeHead(416, { ...headers, 'content-range': 'bytes */' + size });
      return res.end();
    }
    status = 206;
    headers['content-range'] = 'bytes ' + start + '-' + end + '/' + size;
  }
  res.writeHead(status, { ...headers, 'content-length': end - start + 1 });
  if (headOnly) return res.end();
  const source = createReadStream(filePath, { start, end });
  pipeline(source, res, () => {});
  return source;
}

// Quyền truy cập phải được kiểm tra tại route trước khi gọi hàm này.
export function streamPrivateAsset(res, file) {
  if (res.destroyed || res.writableEnded) return;
  // Video và âm thanh hỗ trợ Range: trình duyệt (nhất là Safari) tua và phát dần thay vì tải hết tệp.
  if (file.contentType === 'video/webm' || file.contentType.startsWith('audio/')) {
    const headers = {
      'content-type': file.contentType,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    };
    return streamMediaAsset(res, { filePath: file.filePath, range: file.range, headers });
  }
  res.writeHead(200, {
    'content-type': file.contentType,
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
  });
  const source = createReadStream(file.filePath);
  // Pipeline đóng nguồn khi client ngắt và xử lý lỗi đọc tệp sau khi gửi header.
  pipeline(source, res, () => {});
  return source;
}
