const byId = id => document.getElementById(id);
const form = byId('confirm');
const code = form.elements.namedItem('code');
const send = byId('request');
const open = byId('open');
const message = byId('message');
const en = navigator.language?.startsWith('en');
const text = (vi, english) => en ? english : vi;
if (en) {
  document.documentElement.lang = 'en';
  document.title = 'Marketing access · Momevia';
  byId('back').textContent = 'Back to administration';
  byId('title').textContent = 'Verify your admin account';
  byId('help').textContent = 'Get a code at the email address of your signed-in account. It expires in 2 minutes.';
  byId('label').textContent = '8-digit code';
  send.textContent = 'Email me a code';
  open.textContent = 'Open Marketing Bot';
}

async function request(input) {
  if (open.disabled) return;
  const sending = input.action === 'request-code';
  open.disabled = send.disabled = true;
  message.textContent = text('Đang xử lý…', 'Working…');
  try {
    const response = await fetch('/api/auth/admin/marketing/action', {
      method: 'POST', redirect: 'error', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    });
    if (response.ok) {
      if (!sending) {
        form.reset();
        location.replace('/admin/marketing');
        return;
      }
      send.textContent = text('Gửi lại mã', 'Resend code');
      message.textContent = text('Đã gửi mã. Kiểm tra hộp thư của bạn.', 'Check your inbox for the code.');
    } else if (response.status === 422) {
      message.textContent = text('Mã sai hoặc đã hết hạn. Hãy kiểm tra lại hoặc yêu cầu mã mới.', 'Incorrect or expired code. Try again or request another code.');
    } else if (response.status === 429) {
      message.textContent = text('Hãy chờ trước khi yêu cầu lại.', 'Please wait before trying again.');
    } else if (response.status === 403 || response.status === 404) {
      message.textContent = text('Hãy kiểm tra phiên đăng nhập và quyền quản trị nhóm.', 'Check your sign-in and group access.');
      return;
    } else {
      message.textContent = text('Kiểm tra kết nối bot và kênh email. Nếu đã nhận mã, bạn vẫn có thể nhập mã.', 'Check the bot connection and email settings. If you received a code, try it here.');
    }
    form.hidden = false;
    code.focus();
  } catch {
    form.hidden = false;
    message.textContent = text('Mất kết nối. Hãy mở lại trang để kiểm tra.', 'Connection lost. Reload the page to check.');
  } finally {
    open.disabled = send.disabled = false;
  }
}
send.onclick = () => request({ action: 'request-code' });
form.onsubmit = event => {
  event.preventDefault();
  void request({ action: 'verify-code', code: code.value });
};
