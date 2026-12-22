// Video quay bằng MediaRecorder không ghi thời lượng (Duration) vào WebM, nên máy chủ không đọc được độ dài.
// Hàm này chèn Duration vào Segment Info; tệp có SeekHead hoặc cấu trúc lạ thì giữ nguyên (máy chủ sẽ báo lỗi rõ ràng).

const ID = Object.freeze({ ebml: 0x1a45dfa3, segment: 0x18538067, seekHead: 0x114d9b74, info: 0x1549a966, cluster: 0x1f43b675,
  duration: 0x4489, timecodeScale: 0x2ad7b1 });

function readId(bytes, at) {
  const first = bytes[at];
  if (!first) return null;
  let length = 1;
  for (let mask = 0x80; length <= 4 && !(first & mask); mask >>= 1) length++;
  if (length > 4 || at + length > bytes.length) return null;
  let value = 0;
  for (let index = 0; index < length; index++) value = value * 256 + bytes[at + index];
  return { value, length };
}

function readSize(bytes, at) {
  const first = bytes[at];
  if (!first) return null;
  let length = 1;
  let mask = 0x80;
  while (!(first & mask)) {
    mask >>= 1;
    length++;
  }
  if (at + length > bytes.length) return null;
  let value = first & (mask - 1);
  let unknown = value === mask - 1;
  for (let index = 1; index < length; index++) {
    value = value * 256 + bytes[at + index];
    unknown &&= bytes[at + index] === 0xff;
  }
  return { value, length, unknown };
}

function element(bytes, at) {
  const id = readId(bytes, at);
  if (!id) return null;
  const size = readSize(bytes, at + id.length);
  if (!size) return null;
  const start = at + id.length + size.length;
  return { id: id.value, start, end: size.unknown ? bytes.length : start + size.value, size, sizeAt: at + id.length };
}

// Kích thước 8 byte (0x01 + 7 byte) để không phải dời các phần tử phía trước.
function sizeBytes(value) {
  const out = new Uint8Array(8);
  out[0] = 0x01;
  for (let index = 7, rest = value; index >= 1; index--, rest = Math.floor(rest / 256)) out[index] = rest % 256;
  return out;
}

function uint(bytes, start, end) {
  let value = 0;
  for (let index = start; index < end; index++) value = value * 256 + bytes[index];
  return value;
}

/**
 * Trả về bản WebM có Duration (đơn vị theo TimecodeScale của tệp). Không sửa được thì trả lại nguyên bản.
 * @param {Uint8Array} bytes
 * @param {number} milliseconds
 */
export function withWebmDuration(bytes, milliseconds) {
  if (!(milliseconds > 0)) return bytes;
  const header = element(bytes, 0);
  if (header?.id !== ID.ebml) return bytes;
  const segment = element(bytes, header.end);
  if (segment?.id !== ID.segment) return bytes;
  for (let at = segment.start; at < segment.end;) {
    const child = element(bytes, at);
    if (!child || child.id === ID.seekHead || child.id === ID.cluster || child.end > bytes.length) return bytes;
    if (child.id !== ID.info) {
      at = child.end;
      continue;
    }
    let scale = 1000000;
    for (let inner = child.start; inner < child.end;) {
      const entry = element(bytes, inner);
      if (!entry || entry.end > child.end) return bytes;
      if (entry.id === ID.timecodeScale) scale = uint(bytes, entry.start, entry.end) || scale;
      if (entry.id === ID.duration) {
        // Đã có Duration: ghi đè giá trị tại chỗ.
        const out = bytes.slice();
        const view = new DataView(out.buffer, out.byteOffset + entry.start, entry.end - entry.start);
        const value = milliseconds * 1000000 / scale;
        if (entry.end - entry.start === 8) view.setFloat64(0, value);
        else if (entry.end - entry.start === 4) view.setFloat32(0, value);
        else return bytes;
        return out;
      }
      inner = entry.end;
    }
    const duration = new Uint8Array(11);
    duration.set([0x44, 0x89, 0x88]);
    new DataView(duration.buffer).setFloat64(3, milliseconds * 1000000 / scale);
    const content = bytes.subarray(child.start, child.end);
    const infoId = bytes.subarray(at, child.sizeAt);
    const info = new Uint8Array(infoId.length + 8 + content.length + duration.length);
    info.set(infoId, 0);
    info.set(sizeBytes(content.length + duration.length), infoId.length);
    info.set(content, infoId.length + 8);
    info.set(duration, infoId.length + 8 + content.length);
    const before = bytes.slice(0, at);
    // Segment có kích thước xác định thì cộng thêm phần vừa chèn (giữ nguyên độ dài trường kích thước).
    if (!segment.size.unknown) {
      const grown = segment.size.value + info.length - (child.end - at);
      const width = segment.size.length;
      if (grown >= 2 ** (7 * width) - 1) return bytes;
      for (let index = width - 1, rest = grown; index >= 0; index--, rest = Math.floor(rest / 256)) before[segment.sizeAt + index] = rest % 256;
      before[segment.sizeAt] |= 0x80 >> (width - 1);
    }
    const after = bytes.subarray(child.end);
    const out = new Uint8Array(before.length + info.length + after.length);
    out.set(before, 0);
    out.set(info, before.length);
    out.set(after, before.length + info.length);
    return out;
  }
  return bytes;
}
