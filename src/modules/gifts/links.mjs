export function giftShareUrl(baseUrl, slug) {
  return new URL(`/g/${encodeURIComponent(slug)}`, baseUrl).href;
}

export function giftOwnerView(baseUrl, gift) {
  const { inviteToken, ...view } = gift;
  return { ...view, ...giftOwnerLinks(baseUrl, { slug: view.slug, inviteToken }) };
}

export function giftOwnerLinks(baseUrl, { slug, inviteToken }) {
  const url = giftShareUrl(baseUrl, slug);
  return inviteToken ? { url, inviteUrl: `${url}?invite=${encodeURIComponent(inviteToken)}` } : { url };
}
