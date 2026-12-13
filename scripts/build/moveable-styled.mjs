// Thay css-styled bên trong gói Moveable (chỉ dùng lúc build, qua scripts/build/moveable-vendor.mjs).
// Bản gốc chèn thẻ <style> nội tuyến, bị CSP style-src 'self' của Momevia chặn nên tay cầm mất CSS.
// Bản này nạp cùng CSS bằng constructable stylesheet (document.adoptedStyleSheets): không cần nới CSP
// sang 'unsafe-inline', và chỉ mã đã được script-src cho phép mới tạo được stylesheet.
// Phần băm tên lớp và gắn bộ chọn làm lại theo css-styled 1.0.8 (MIT, Daybrush) để tên lớp giữ như bản gốc.
import { splitComma } from '@daybrush/utils';

const registry = new WeakMap();

function hashName(css) {
  let hash = 5381;
  for (let i = css.length; i;) hash = (hash * 33) ^ css.charCodeAt(--i);
  return 'rCS' + (hash >>> 0).toString(36);
}

// Gắn mọi bộ chọn vào lớp băm như css-styled (":host" là chính lớp đó, ":global" bỏ tiền tố).
function scope(className, css) {
  return css.replace(/([^};{\s}][^};{]*|^\s*){/mg, (_, selector) => {
    const trimmed = selector.trim();
    return (trimmed ? splitComma(trimmed) : ['']).map(part => {
      const sub = part.trim();
      if (sub.startsWith('@')) return sub;
      if (sub.includes(':global')) return sub.replace(/:global/g, '');
      if (sub.includes(':host')) return sub.replace(/:host/g, `.${className}`);
      return sub ? `.${className} ${sub}` : `.${className}`;
    }).join(', ') + ' {';
  });
}

export default function styled(css) {
  const className = hashName(css);
  return {
    className,
    inject(element) {
      const doc = element?.ownerDocument || globalThis.document;
      const View = doc?.defaultView;
      if (!doc || !View?.CSSStyleSheet || !('adoptedStyleSheets' in doc)) return { destroy() { } };
      let sheets = registry.get(doc);
      if (!sheets) registry.set(doc, sheets = new Map());
      let entry = sheets.get(className);
      if (!entry) {
        const sheet = new View.CSSStyleSheet();
        sheet.replaceSync(scope(className, css));
        doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
        sheets.set(className, entry = { sheet, count: 0 });
      }
      entry.count += 1;
      let active = true;
      return {
        destroy() {
          if (!active) return;
          active = false;
          entry.count -= 1;
          if (entry.count > 0) return;
          doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(item => item !== entry.sheet);
          sheets.delete(className);
        },
      };
    },
  };
}
