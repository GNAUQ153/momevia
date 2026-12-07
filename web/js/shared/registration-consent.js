// Tăng phiên bản khi thay đổi nội dung điều khoản hoặc chính sách bảo mật.
export const registrationPolicyVersion = '2026-12-07.2';

export function registrationConsent(terms, privacy) {
  return { terms, privacy, version: registrationPolicyVersion };
}
