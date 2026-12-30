// The selected payment handler authenticates the webhook with the payOS SDK.
// URL đã đăng ký trong trang quản lý payOS nên giữ nguyên; muốn đổi phải cập nhật bên payOS trước khi deploy.
import { Router, localizedError, parseJson, sendJson } from '../../shared/http.mjs';
import { createPayOsProvider } from './providers.mjs';
import { payOsPaymentScope } from './payment-scope.mjs';

export const PAYOS_WEBHOOK_PREFIX = '/api/checkout';
export const PAYOS_WEBHOOK_ROUTE = '/payments/webhooks/payos';
export const PAYOS_WEBHOOK_PATH = `${PAYOS_WEBHOOK_PREFIX}${PAYOS_WEBHOOK_ROUTE}`;

// Body webhook payOS chỉ vài trăm byte; giới hạn chặn payload lớn trước khi xác minh chữ ký.
const MAX_WEBHOOK_BYTES = 30_000;

export class PayOsWebhook {
  /**
   * @param {object} options
   * @param {(event: object) => Promise<object|null>} options.settle Ghi nhận sự kiện đã xác minh; null khi mã đơn không thuộc hệ thống.
   * @param {object} [options.env] Cấu hình máy chủ (mặc định process.env).
   * @param {object} [options.provider] Adapter payOS dựng sẵn (dùng trong kiểm thử).
   */
  constructor({ settle, env = process.env, provider = null }) {
    if (typeof settle !== 'function') throw new TypeError('PayOsWebhook cần hàm settle.');
    Object.assign(this, { settle, env, injectedProvider: provider });
  }

  provider() {
    // Dựng SDK một lần; lỗi thiếu cấu hình (503) không được lưu lại để lần sau thử lại.
    this.payOs ??= this.injectedProvider ?? createPayOsProvider(this.env);
    return this.payOs;
  }

  async handle(body) {
    // Phạm vi do cấu hình máy chủ quyết định, không tin trường nào trong body.
    if (payOsPaymentScope(this.env) === null) throw localizedError(503, 'errors.payment.reviewEnvironment');
    const event = await this.provider().verifyWebhook(body);
    if (event.provider !== 'payos') throw localizedError(400, 'errors.payment.providerMismatch');
    // payOS gửi webhook thử (đã ký) khi lưu URL trong trang quản lý: xác nhận đã nhận để payOS chấp nhận URL.
    return await this.settle(event) ?? { settled: false, reason: 'unknown-order' };
  }
}

/** Router gắn tại PAYOS_WEBHOOK_PREFIX; chỉ có một route POST, mọi đường dẫn khác trả 404. */
export function createPayOsWebhookApp(options) {
  const webhook = new PayOsWebhook(options);
  const router = new Router();
  router.on('POST', PAYOS_WEBHOOK_ROUTE, async ({ req, res }) => {
    const body = await parseJson(req, MAX_WEBHOOK_BYTES);
    const result = await (options.creatorWebhook?.(body) ?? webhook.handle(body));
    sendJson(res, 200, { received: true, processed: result.settled === true });
  });
  return { router, webhook };
}
