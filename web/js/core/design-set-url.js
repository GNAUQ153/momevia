export const designSetUrl = id => `/design/new?selectedSet=${encodeURIComponent(id)}`;
export const editDesignSetUrl = id => `/admin/studio-catalog/set/${encodeURIComponent(id)}/edit`;

export { exploreUrl } from '../shared/explore-url.js';
