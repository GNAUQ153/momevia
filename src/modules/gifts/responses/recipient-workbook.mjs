import { zipSync } from 'fflate';
import { recipientWorkbookBytes } from '../../../../web/js/shared/delivery/recipient-workbook.js';

export function recipientWorkbook(recipients) {
  return Buffer.from(recipientWorkbookBytes(recipients, zipSync));
}
