// Kênh mô phỏng riêng của bộ kiểm. Chỉ truyền submit cho cổng quản trị.
// Không nối quyết định vào đường gửi, chi phí, lịch hoặc áp dụng cấu hình.
export function createReviewDesk({ verify, now = Date.now }) {
  const pending = new Map();
  const expire = () => {
    for (const [id, row] of pending) if (now() >= row.expires) pending.delete(id);
  };
  function submit(ticket) {
    expire();
    if (pending.size >= 128 || pending.has(ticket.operation) || ticket.expires <= now()) return false;
    pending.set(ticket.operation, ticket);
    return true;
  }
  async function decide(operation) {
    expire();
    const ticket = pending.get(operation);
    if (!ticket) return false;
    pending.delete(operation);
    try {
      const { recheck, ...expected } = ticket;
      await recheck();
      const proof = await verify(structuredClone(expected));
      if (proof?.verified !== true || proof.decision !== 'approve' || proof.issued < ticket.created ||
          !Number.isSafeInteger(proof.issued) || proof.issued > now() ||
          !Object.keys(expected).every(key => proof[key] === expected[key])) return false;
      await recheck();
      return ticket.created <= now() && now() < ticket.expires;
    } catch {
      return false;
    }
  }
  return { submit, decide };
}
