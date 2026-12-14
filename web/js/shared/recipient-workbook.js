// Explicit string cells preserve names like =SUM(1,2) without executing formulas
// or adding an apostrophe to the name. One small sheet; no images or card copies.
export function recipientWorkbookBytes(recipients, zipSync) {
  const xml = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const roster = recipients.some(row => Object.hasOwn(row, 'openingName'));
  const rows = roster
    ? [['Tên mở thiệp', 'Tên hiển thị', 'Link', 'Dòng gốc', 'Mã lượt nhận', 'Ghi chú'],
      ...recipients.map(r => [r.openingName ?? '', r.name, r.url, r.row ?? '', r.id, r.openingName ? '' : 'Xem tên mở thiệp trong danh sách gốc'])]
    : [['Tên người nhận', 'Link', 'Dòng gốc', 'Mã lượt nhận'], ...recipients.map(r => [r.name, r.url, r.row ?? '', r.id])];
  const sizes = roster ? [38, 38, 80, 14, 40, 44] : [38, 80, 14, 40];
  if (recipients.some(row => Object.hasOwn(row, 'rsvp'))) {
    const decisions = { attending: 'Sẽ tham dự', declined: 'Không tham dự', tentative: 'Chưa quyết định' };
    rows[0].push('Xác nhận tham dự', 'Số người', 'Lời nhắn');
    recipients.forEach(({ rsvp }, i) => rows[i + 1].push(
      decisions[rsvp?.status] ?? 'Chưa phản hồi', rsvp?.partySize ?? '', rsvp?.note ?? ''));
    sizes.push(26, 14, 60);
  }
  const widths = sizes.map((width, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('');
  const cells = rows.map((row, i) => `<row r="${i + 1}">${row.map((value, j) => `<c r="${String.fromCharCode(65 + j)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`).join('')}</row>`).join('');
  const files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Recipients" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${cells}</sheetData><autoFilter ref="A1:${String.fromCharCode(64 + sizes.length)}${rows.length}"/></worksheet>`,
  };
  const encoder = new TextEncoder();
  return zipSync(Object.fromEntries(Object.entries(files).map(([key, value]) => [key, encoder.encode(value)])));
}
