import http from 'node:http';
import { isInternalRoute } from '../shared/access/proxy.mjs';
import { serverTimeouts, sendError } from '../shared/http.mjs';
import { requireRequestOrigin } from '../shared/access/request-origin.mjs';
import { privatePath, denyDocument } from '../shared/access/private-document.mjs';
import { proxy } from './proxy.mjs';
import { staticFile } from './static.mjs';

const defaultRoutes = [
  ['/api/auth', 4101],
  ['/api/gifts', 4103],
  ['/api/support', 4105],
];
export function createGatewayServer(config, routes = defaultRoutes) {
  return http.createServer(serverTimeouts, (req, res) => {
    try {
      const url = new URL(req.url, config.baseUrl);
      if (privatePath(url)) return denyDocument(res);
      const service = routes.find(([prefix]) => url.pathname === prefix || url.pathname.startsWith(prefix + '/'));
      if (service) {
        const route = url.pathname.slice(service[0].length) || '/';
        if (isInternalRoute(route)) {
          res.writeHead(403, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          return res.end(JSON.stringify({ error: 'Không có quyền truy cập nội bộ qua Gateway.' }));
        }
        if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
          res.writeHead(405); return res.end();
        }
        // Bảo vệ các thao tác ghi khỏi yêu cầu cross-origin qua cookie phiên.
        if (req.method === 'POST') requireRequestOrigin(req, config);
        return proxy(req, res, service[1], route + url.search);
      }
      // API không có service nhận (gồm các route đã gỡ như kho mẫu) trả 404 JSON.
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
        res.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(JSON.stringify({ error: 'Không tìm thấy tài nguyên.' }));
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405); return res.end();
      }
      staticFile(req, res, url, { baseUrl: config.baseUrl });
    } catch(error) {
      if (error.status) return sendError(res, error);
      res.writeHead(400); res.end('Invalid request');
    }
  });
}
