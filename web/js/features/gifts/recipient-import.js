import { RECIPIENT_LIMIT } from '../../shared/delivery/recipient-naming.js';
import { openingNameKey } from '../../shared/delivery/gift-delivery.js';

const supportedExtensions = ['.xlsx', '.xls', '.xlsm', '.csv'];
export const recipientFileAccept = supportedExtensions.join(',');
export const loadRecipientXlsx = () => import('../../vendor/recipient-xlsx.mjs');

export function parseRecipientCsv(text) {
  const lines = [];
  let row = [], cell = '', quoted = false, quoteClosed = false;
  const source = text.replace(/^\ufeff/, '');
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[index + 1] === '"') { cell += char; index++; }
      else { quoted = false; quoteClosed = true; }
    } else if (char === '"' && !cell && !quoteClosed) {
      quoted = true;
    } else if (char === ',' || char === '\r' || char === '\n') {
      row.push(cell);
      cell = '';
      quoteClosed = false;
      if (char !== ',') {
        lines.push(row);
        if (lines.length > RECIPIENT_LIMIT + 1) throw new Error('recipient.error.rows');
        row = [];
        if (char === '\r' && source[index + 1] === '\n') index++;
      }
    } else if (quoteClosed || char === '"') throw new Error('recipient.error.csv');
    else cell += char;
  }
  if (quoted) throw new Error('recipient.error.csv');
  if (cell || row.length || quoteClosed) lines.push([...row, cell]);
  return lines;
}

export function recipientRowsFromCells(cells) {
  const value = cell => cell == null ? '' : String(cell).trim();
  const headers = (cells[0] || []).map(cell => openingNameKey(value(cell)));
  const columns = {
    name: headers.findIndex(header => ['TEN MO THIEP', 'TEN NGUOI NHAN', 'OPENING NAME', 'RECIPIENT NAME'].includes(header)),
    displayName: headers.findIndex(header => ['TEN HIEN THI', 'DISPLAY NAME'].includes(header)),
  };
  if (columns.name < 0) throw new Error('delivery.fileHeader');
  const rows = cells.slice(1).map(row => ({ name: value(row[columns.name]), displayName: value(row[columns.displayName]), password: '' }))
    .filter(row => row.name || row.displayName);
  if (!rows.length || rows.length > RECIPIENT_LIMIT) throw new Error('recipient.error.rows');
  return rows;
}

async function readLegacyWorkbook(bytes) {
  const start = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 8));
  const compoundFile = start.length === 8 && [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
    .every((value, index) => start[index] === value);
  const legacyBiff = start.length === 8 && start[0] === 0x09 && [0, 2, 4, 8].includes(start[1]);
  if (!compoundFile && !legacyBiff) throw new Error('delivery.fileError');
  const { read, utils } = await import('../../vendor/recipient-xls.mjs');
  const workbook = read(bytes, { type: 'array', dense: true, sheets: 0,
    sheetRows: RECIPIENT_LIMIT + 2, cellFormula: false, cellHTML: false });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error('delivery.fileError');
  if (sheet['!fullref']) throw new Error('recipient.error.rows');
  return utils.sheet_to_json(sheet, { header: 1, raw: true, blankrows: false });
}

export async function readRecipientFile(file) {
  if (!file || file.size > 1024 * 1024 || !supportedExtensions.some(extension => file.name.toLowerCase().endsWith(extension)))
    throw new Error('delivery.fileError');
  const bytes = await file.arrayBuffer();
  if (/\.csv$/i.test(file.name)) {
    let source;
    try { source = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { throw new Error('recipient.error.utf8'); }
    return recipientRowsFromCells(parseRecipientCsv(source));
  }
  if (/\.xls$/i.test(file.name)) return recipientRowsFromCells(await readLegacyWorkbook(bytes));
  // Limit ZIP expansion before loading the workbook.
  const data = new DataView(bytes);
  let total = 0, entries = 0;
  for (let index = 0; index + 46 <= data.byteLength; index++) {
    if (data.getUint32(index, true) !== 0x02014b50) continue;
    entries++;
    total += data.getUint32(index + 24, true);
    if (total > 8 * 1024 * 1024 || entries > 200) throw new Error('delivery.fileError');
    index += 45 + data.getUint16(index + 28, true) + data.getUint16(index + 30, true) + data.getUint16(index + 32, true);
  }
  if (!entries) throw new Error('delivery.fileError');
  const { default: readExcel } = await loadRecipientXlsx();
  return recipientRowsFromCells(await readExcel(bytes, { trim: false }));
}
