import { createHash } from 'node:crypto';
import { canonicalStringify } from '../../../web/js/shared/canvas/schema.js';

// Dấu vân tay của 14 định nghĩa hệ thống trước khi thiết kế lại, gồm cả hai ngôn ngữ.
// Các mẫu đã chỉnh nội dung hoặc đang tắt vẫn do Admin quản lý.
const previousDefinitions = Object.freeze({
  'snowglobe-countdown': '4b5888fd3a6b6fede7da1f8e843fe0ce555ad04a0f61a65239323fa6eec5e3ea',
  'gift-box-carol': '493ce23dfb834679c089d231f051d6eb3ee21888cb88cae8b30131e2aa61754d',
  'north-star-dinner': '60ed257ae8cd3c9a42f4cc1e6f66264a725e1d458e040c59056a09cdcf0a87ef',
  'winter-postbox': '3d536f26c9089c596e25683d525b4d0d165279fa2d42632625c85a455e769e30',
  'tassel-lift': '0e48c8044b91670475be323720975e0a1783eaac6d856f65776c366a6bdeb6eb',
  'yearbook-tribute': '7f3eb229273bc7194d247719dc1e9bfff616c03fd16cabb77995dfb3835f4baa',
  'candle-wish-box': '74ef380e64852c43aac6cf9897899ab3dc1b5f47a926424414d8e0ba332577be',
  'balloon-quest': 'c0f5b8ae7209f080b9c0a149e6583443f6c38e6d4e191a08793913ab512f8d9e',
  'surprise-cake': '271b76d69ccc2306bf7ef68e2c00de4d0f5e32859dcb810e9aed49f2c0da935b',
  'starlight-memory': 'aa3f9b2dd6f4449980492deef13f63aadf6e8ddcd989fcd3722a1e90785aac05',
  'sealed-garden': 'f396b521b3767da79d7051893ec376e12aeeaca791a052aa84a56dc77240a420',
  'polaroid-love': '58a6bcc2ef62b5289e76de8103ccd1ce78d480d4f40b00728779c7d3bf9d2b97',
  'moonlit-promise': 'fd791f1067b2362b6e1adf85a6fa38819438b00dbf05f8d7bfc92b6412fd5f23',
  'golden-blossom': '769d8e2f82df91eb94a3f4cf3749c430374f60248c1e78ab3a0169e7e22b0ad7',
});

export function usesPreviousStationery(row) {
  if (row.kind !== 'template' || row.status !== 'active' || !Object.hasOwn(previousDefinitions, row.id)) return false;
  const checksum = createHash('sha256').update(canonicalStringify(row.definition)).digest('hex');
  return checksum === previousDefinitions[row.id];
}
