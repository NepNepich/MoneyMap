// Минимальный OOXML. Текст записывается только как inlineStr, без формул и внешних связей.
export interface Sheet { name: string; rows: string[][]; money: number[] }

const encoder = new TextEncoder();
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r/g, '&#13;');

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});

// ZIP, метод Store. Смещения в центральном каталоге указаны в байтах UTF-8.
function archive(entries: Record<string, string>) {
  const local: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  let length = 0;
  for (const [path, content] of Object.entries(entries)) {
    const name = encoder.encode(path);
    const data = encoder.encode(xml + content);
    let crc = 0xffffffff;
    for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    const head = new Uint8Array(30);
    const h = new DataView(head.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(12, 33, true);
    h.setUint32(14, ~crc, true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, data.length, true);
    h.setUint16(26, name.length, true);
    const central = new Uint8Array(46);
    const c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    central.set(head.subarray(4), 6);
    c.setUint32(42, offset, true);
    local.push(head, name, data);
    directory.push(central, name);
    offset += head.length + name.length + data.length;
    length += central.length + name.length;
  }
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, directory.length / 2, true);
  e.setUint16(10, directory.length / 2, true);
  e.setUint32(12, length, true);
  e.setUint32(16, offset, true);
  const result = new Uint8Array(offset + length + end.length);
  let cursor = 0;
  for (const part of [...local, ...directory, end]) {
    result.set(part, cursor);
    cursor += part.length;
  }
  return result;
}

function worksheet({ rows, money }: Sheet) {
  const widths = rows[0].map((_, i) => Math.min(55, Math.max(14,
    ...rows.slice(0, 100).map(row => row[i].length + 3))));
  const cols = widths.map((w, i) => '<col min="' + (i+1) + '" max="' + (i+1) + '" width="' + w + '" customWidth="1"/>').join('');
  const body = rows.map((row, i) => {
    const cells = row.map((value, j) => {
      const ref = String.fromCharCode(65+j) + (i+1);
      // Excel сохраняет до 15 значащих цифр. Более длинные суммы оставляем текстом.
      if (i && money.includes(j) && /^-?\d{1,13}[.,]\d{2}$/.test(value)) {
        return '<c r="' + ref + '" s="2"><v>' + value.replace(',', '.') + '</v></c>';
      }
      const text = escapeXml(value.replace(/_x([0-9A-Fa-f]{4})_/g, '_x005F_x$1_'));
      return '<c r="' + ref + '" s="' + (i ? 0 : 1) + '" t="inlineStr"><is><t xml:space="preserve">' + text + '</t></is></c>';
    });
    return '<row r="' + (i+1) + '">' + cells.join('') + '</row>';
  });
  return '<worksheet xmlns="' + ns + '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>' +
    cols + '</cols><sheetData>' + body.join('') + '</sheetData></worksheet>';
}

export function workbook(sheets: Sheet[]) {
  const entries: Record<string, string> = {};
  const types = ['<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>'];
  const links: string[] = [];
  const tabs: string[] = [];
  function part(path: string, type: string, content: string) {
    entries['xl/' + path] = content;
    types.push('<Override PartName="/xl/' + path + '" ContentType="' + mime + type + '+xml"/>');
  }
  function link(id: number, kind: string, path: string) {
    return '<Relationship Id="rId' + id + '" Type="' + rel + '/' + kind + '" Target="' + path + '"/>';
  }
  sheets.forEach((sheet, i) => {
    const id = i + 1;
    const path = 'worksheets/sheet' + id + '.xml';
    part(path, 'worksheet', worksheet(sheet));
    links.push(link(id, 'worksheet', path));
    tabs.push('<sheet name="' + escapeXml(sheet.name) + '" sheetId="' + id + '" r:id="rId' + id + '"/>');
  });
  links.push(link(sheets.length + 1, 'styles', 'styles.xml'));
  part('styles.xml', 'styles', '<styleSheet xmlns="' + ns + '">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF116F63"/></patternFill></fill></fills>' +
    '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFill="1" applyFont="1"/><xf xfId="0" numFmtId="4" applyNumberFormat="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  part('workbook.xml', 'sheet.main', '<workbook xmlns="' + ns + '" xmlns:r="' + rel + '"><sheets>' + tabs.join('') + '</sheets></workbook>');
  const relationships = (items: string) => '<Relationships xmlns="' + pkg + '">' + items + '</Relationships>';
  entries['_rels/.rels'] = relationships(link(1, 'officeDocument', 'xl/workbook.xml'));
  entries['xl/_rels/workbook.xml.rels'] = relationships(links.join(''));
  entries['[Content_Types].xml'] = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' + types.join('') + '</Types>';
  return archive(entries);
}
