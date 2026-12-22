// URL được Google tạo ở mục Chia sẻ → Nhúng bản đồ.
export function googleMapsEmbedUrl(value) {
  if (typeof value !== 'string') return null;
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.origin !== 'https://www.google.com' || url.username || url.password ||
      url.pathname !== '/maps/embed' || !url.searchParams.get('pb')) return null;
  const embed = new URL('https://www.google.com/maps/embed');
  embed.searchParams.set('pb', url.searchParams.get('pb'));
  return embed.href;
}
