import zlib from 'zlib';

// =====================================================================
// CRC-32 (IEEE 802.3) para geração de arquivos ZIP / XLSX padrão
// =====================================================================
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime =
    (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  return { dosDate, dosTime };
}

function buildZip(entries) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;
  const { dosDate, dosTime } = getDosDateTime();

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf);
    const checksum = crc32(rawBuf);

    // Local File Header (30 bytes + name)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // Deflate
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localChunks.push(localHeader, nameBuf, compBuf);

    // Central Directory Header (46 bytes + name)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // Deflate
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralChunks);

  // End of Central Directory Record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuf, eocd]);
}

function unzipEntries(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) {
    throw new Error('Arquivo .xlsx inválido ou corrompido.');
  }
  if (buffer.readUInt32LE(0) !== 0x04034b50) {
    throw new Error('O arquivo enviado não é um .xlsx válido.');
  }

  // Encontra o End of Central Directory (EOCD) de trás para frente
  const minPos = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minPos; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Estrutura ZIP do arquivo .xlsx não reconhecida.');
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  const entries = new Map();
  let pos = cdOffset;

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (pos + 46 > buffer.length || buffer.readUInt32LE(pos) !== 0x02014b50) {
      break;
    }

    const compressionMethod = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localHeaderOffset = buffer.readUInt32LE(pos + 42);

    const rawName = buffer.toString('utf8', pos + 46, pos + 46 + nameLen);
    const normName = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    pos += 46 + nameLen + extraLen + commentLen;

    if (normName.endsWith('/')) continue;
    if (localHeaderOffset + 30 > buffer.length) continue;
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compSlice = buffer.subarray(dataStart, dataStart + compressedSize);

    let fileBuf;
    if (compressionMethod === 0) {
      fileBuf = Buffer.from(compSlice);
    } else if (compressionMethod === 8) {
      fileBuf = zlib.inflateRawSync(compSlice);
    } else {
      continue;
    }

    entries.set(normName, fileBuf);
  }

  return entries;
}

// =====================================================================
// Helpers XML / OOXML
// =====================================================================
function escapeXml(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXml(str) {
  if (!str) return '';
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function indexToCol(index) {
  let n = index + 1;
  let col = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

function colToIndex(colLetters) {
  let idx = 0;
  for (let i = 0; i < colLetters.length; i += 1) {
    idx = idx * 26 + (colLetters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function getEntryCaseInsensitive(entries, targetPath) {
  if (entries.has(targetPath)) return entries.get(targetPath);
  const lower = targetPath.toLowerCase();
  for (const [k, v] of entries.entries()) {
    if (k.toLowerCase() === lower) return v;
  }
  return null;
}

function parseSharedStrings(xmlText) {
  const strings = [];
  const siRegex = /<(?:[a-z0-9_]+:)?si\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_]+:)?si>/gi;
  const tRegex = /<(?:[a-z0-9_]+:)?t\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_]+:)?t>/gi;

  let siMatch;
  while ((siMatch = siRegex.exec(xmlText)) !== null) {
    const siBody = siMatch[1];
    let combined = '';
    let tMatch;
    tRegex.lastIndex = 0;
    while ((tMatch = tRegex.exec(siBody)) !== null) {
      combined += decodeXml(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function parseWorksheetRows(sheetXml, sharedStrings) {
  const rows = [];
  const rowRegex = /<(?:[a-z0-9_]+:)?row\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_]+:)?row>/gi;
  const cellRegex =
    /<(?:[a-z0-9_]+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[a-z0-9_]+:)?c>)/gi;
  const vRegex = /<(?:[a-z0-9_]+:)?v\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_]+:)?v>/i;
  const tRegex = /<(?:[a-z0-9_]+:)?t\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9_]+:)?t>/gi;

  let rowMatch;
  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowBody = rowMatch[1];
    const rowArr = [];
    let nextCol = 0;

    let cellMatch;
    cellRegex.lastIndex = 0;
    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = cellMatch[1] || '';
      const body = cellMatch[2] || '';

      const refMatch = /\br=["']([A-Z]+)\d+["']/i.exec(attrs);
      const colIdx = refMatch ? colToIndex(refMatch[1].toUpperCase()) : nextCol;
      nextCol = colIdx + 1;

      const typeMatch = /\bt=["']([^"']+)["']/i.exec(attrs);
      const cellType = typeMatch ? typeMatch[1] : '';

      let value = '';
      if (cellType === 'inlineStr') {
        let tMatch;
        tRegex.lastIndex = 0;
        while ((tMatch = tRegex.exec(body)) !== null) {
          value += decodeXml(tMatch[1]);
        }
      } else {
        const vMatch = vRegex.exec(body);
        const rawVal = vMatch ? vMatch[1] : '';
        if (cellType === 's') {
          const idx = Number(rawVal);
          value = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
        } else if (cellType === 'str' || cellType === 'e') {
          value = decodeXml(rawVal);
        } else if (cellType === 'b') {
          value = rawVal === '1' ? 'TRUE' : 'FALSE';
        } else {
          value = decodeXml(rawVal);
        }
      }

      rowArr[colIdx] = value;
    }

    // Preenche espaços vazios com string vazia
    for (let i = 0; i < rowArr.length; i += 1) {
      if (rowArr[i] === undefined) rowArr[i] = '';
    }

    if (rowArr.some((cell) => String(cell).trim() !== '')) {
      rows.push(rowArr);
    }
  }

  return rows;
}

function resolveWorksheetPaths(entries) {
  const orderedPaths = [];
  const wbBuf = getEntryCaseInsensitive(entries, 'xl/workbook.xml');
  const relsBuf = getEntryCaseInsensitive(entries, 'xl/_rels/workbook.xml.rels');

  if (wbBuf && relsBuf) {
    const wbXml = wbBuf.toString('utf8');
    const relsXml = relsBuf.toString('utf8');

    const relMap = new Map();
    const relRegex = /<Relationship\b([^>]+?)\/?>/gi;
    let relMatch;
    while ((relMatch = relRegex.exec(relsXml)) !== null) {
      const attrs = relMatch[1];
      const idMatch = /\bId=["']([^"']+)["']/i.exec(attrs);
      const targetMatch = /\bTarget=["']([^"']+)["']/i.exec(attrs);
      if (idMatch && targetMatch) {
        let target = targetMatch[1].replace(/\\/g, '/').replace(/^\/+/, '');
        if (!target.toLowerCase().startsWith('xl/')) {
          target = `xl/${target}`;
        }
        relMap.set(idMatch[1], target);
      }
    }

    const sheetRegex = /<(?:[a-z0-9_]+:)?sheet\b([^>]+?)\/?>/gi;
    let sheetMatch;
    while ((sheetMatch = sheetRegex.exec(wbXml)) !== null) {
      const attrs = sheetMatch[1];
      const ridMatch = /\b(?:r:)?id=["']([^"']+)["']/i.exec(attrs);
      if (ridMatch && relMap.has(ridMatch[1])) {
        orderedPaths.push(relMap.get(ridMatch[1]));
      }
    }
  }

  // Fallback para qualquer xl/worksheets/sheet*.xml
  for (const key of entries.keys()) {
    if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(key) && !orderedPaths.includes(key)) {
      orderedPaths.push(key);
    }
  }

  return orderedPaths;
}

/**
 * Lê um Buffer .xlsx e retorna as abas com suas linhas: [{ path, rows }]
 */
export function parseXlsxBuffer(buffer) {
  const entries = unzipEntries(buffer);
  const sharedStringsBuf = getEntryCaseInsensitive(entries, 'xl/sharedStrings.xml');
  const sharedStrings = sharedStringsBuf
    ? parseSharedStrings(sharedStringsBuf.toString('utf8'))
    : [];

  const sheetPaths = resolveWorksheetPaths(entries);
  if (sheetPaths.length === 0) {
    throw new Error('Nenhuma planilha encontrada dentro do arquivo .xlsx.');
  }

  const sheets = [];
  for (const sheetPath of sheetPaths) {
    const sheetBuf = getEntryCaseInsensitive(entries, sheetPath);
    if (!sheetBuf) continue;
    const rows = parseWorksheetRows(sheetBuf.toString('utf8'), sharedStrings);
    sheets.push({ path: sheetPath, rows });
  }

  return sheets;
}

/**
 * Gera um Buffer .xlsx real (ECMA-376 OOXML) compatível com Excel, LibreOffice e Google Sheets
 */
export function buildXlsxBuffer({ sheetName = 'Histórico', headers = [], rows = [], colWidths = [] }) {
  const safeSheetName = escapeXml(String(sheetName).replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Histórico');

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font>
      <sz val="10"/>
      <color rgb="FF1E293B"/>
      <name val="Calibri"/>
    </font>
    <font>
      <b/>
      <sz val="10"/>
      <color rgb="FFFFFFFF"/>
      <name val="Calibri"/>
    </font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF5252D4"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">
      <alignment vertical="top" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment vertical="top" wrapText="1"/>
    </xf>
  </cellXfs>
</styleSheet>`;

  const colsXml =
    colWidths.length > 0
      ? `<cols>${colWidths
          .map(
            (w, i) =>
              `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`
          )
          .join('')}</cols>`
      : '';

  const allRowsXml = [];

  // Linha de cabeçalho (r=1)
  const headerCells = headers
    .map((h, colIdx) => {
      const ref = `${indexToCol(colIdx)}1`;
      return `<c r="${ref}" t="inlineStr" s="1"><is><t xml:space="preserve">${escapeXml(h)}</t></is></c>`;
    })
    .join('');
  allRowsXml.push(`<row r="1" ht="24" customHeight="1">${headerCells}</row>`);

  // Linhas de dados
  rows.forEach((row, rIdx) => {
    const excelRow = rIdx + 2;
    const styleIdx = rIdx % 2 === 1 ? 2 : 0;
    const cellsXml = row
      .map((val, colIdx) => {
        const ref = `${indexToCol(colIdx)}${excelRow}`;
        if (typeof val === 'number' && Number.isFinite(val)) {
          return `<c r="${ref}" s="${styleIdx}"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t xml:space="preserve">${escapeXml(val)}</t></is></c>`;
      })
      .join('');
    allRowsXml.push(`<row r="${excelRow}">${cellsXml}</row>`);
  });

  const lastCol = indexToCol(Math.max(0, headers.length - 1));
  const lastRow = rows.length + 1;
  const autoFilterXml = headers.length > 0 ? `<autoFilter ref="A1:${lastCol}${lastRow}"/>` : '';

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  ${colsXml}
  <sheetData>${allRowsXml.join('')}</sheetData>
  ${autoFilterXml}
</worksheet>`;

  return buildZip([
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml },
  ]);
}
