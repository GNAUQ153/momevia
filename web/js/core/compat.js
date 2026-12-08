// Bù các API còn thiếu trên trình duyệt cũ: Safari/iOS dưới 17.4 không có AbortSignal.any,
// dưới 16 không có AbortSignal.timeout. Trình duyệt trong Messenger/Zalo/Facebook dùng WebKit của máy
// nên gặp lỗi này ngay cả khi người dùng đã cập nhật ứng dụng. Phải nạp trước mọi mô-đun khác.
if (typeof AbortSignal !== 'undefined' && typeof AbortController !== 'undefined') {
  if (typeof AbortSignal.timeout !== 'function') {
    AbortSignal.timeout = function timeout(milliseconds) {
      const controller = new AbortController();
      setTimeout(() => controller.abort(timeoutReason()), milliseconds);
      return controller.signal;
    };
  }
  if (typeof AbortSignal.any !== 'function') {
    AbortSignal.any = function any(signals) {
      const controller = new AbortController();
      const list = Array.from(signals);
      const aborted = list.find(signal => signal.aborted);
      if (aborted) {
        controller.abort(aborted.reason);
        return controller.signal;
      }
      const onAbort = event => {
        for (const signal of list) signal.removeEventListener('abort', onAbort);
        controller.abort(event.target.reason);
      };
      for (const signal of list) signal.addEventListener('abort', onAbort);
      return controller.signal;
    };
  }
}

function timeoutReason() {
  try {
    return new DOMException('The operation timed out.', 'TimeoutError');
  } catch {
    const error = new Error('The operation timed out.');
    error.name = 'TimeoutError';
    return error;
  }
}
