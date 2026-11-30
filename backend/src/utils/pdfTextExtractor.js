import zlib from 'zlib';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';

let cachedPdfParseFn = undefined;

function loadPdfParseEngine() {
  if (cachedPdfParseFn !== undefined) return cachedPdfParseFn;

  const candidateBases = [
    import.meta.url,
    path.join(process.cwd(), 'package.json'),
    path.resolve(process.cwd(), '..', 'package.json'),
  ];

  if (process.resourcesPath) {
    candidateBases.push(path.join(process.resourcesPath, 'app.asar', 'package.json'));
    candidateBases.push(path.join(process.resourcesPath, 'app', 'package.json'));
    candidateBases.push(path.join(process.resourcesPath, 'backend', 'package.json'));
  }

  for (const base of candidateBases) {
    try {
      if (typeof base === 'string' && !base.startsWith('file://') && !fs.existsSync(base)) {
        continue;
      }
      const req = createRequire(base);
      const fn = req('pdf-parse/lib/pdf-parse.js');
      if (typeof fn === 'function') {
        cachedPdfParseFn = fn;
        return fn;
      }
    } catch {
      // Tenta próximo caminho
    }
  }

  cachedPdfParseFn = null;
  return null;
}

// Tabela WinAnsi (128-159) para fallback nativo
const WINANSI_MAP = {
  0x80: '\u20AC',
  0x82: '\u201A',
  0x83: '\u0192',
  0x84: '\u201E',
  0x85: '\u2026',
  0x86: '\u2020',
  0x87: '\u2021',
  0x88: '\u02C6',
  0x89: '\u2030',
  0x8a: '\u0160',
  0x8b: '\u2039',
  0x8c: '\u0152',
  0x8e: '\u017D',
  0x91: '\u2018',
  0x92: '\u2019',
  0x93: '\u201C',
  0x94: '\u201D',
  0x95: '\u2022',
  0x96: '\u2013',
  0x97: '\u2014',
  0x98: '\u02DC',
  0x99: '\u2122',
  0x9a: '\u0161',
  0x9b: '\u203A',
  0x9c: '\u0153',
  0x9e: '\u017E',
  0x9f: '\u0178',
};

function decodeWinAnsiBytes(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (WINANSI_MAP[b]) out += WINANSI_MAP[b];
    else if (b === 9 || b === 10 || b === 13 || b >= 32) out += String.fromCharCode(b);
  }
  return out;
}

function decodeHexUnicode(hexStr) {
  const clean = hexStr.replace(/\s+/g, '');
  if (!clean) return '';
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  if (padded.length >= 4 && padded.length % 4 === 0) {
    let out = '';
    for (let i = 0; i < padded.length; i += 4) {
      const code = parseInt(padded.slice(i, i + 4), 16);
      if (!Number.isNaN(code) && code >= 32 && code <= 0xfffd) {
        out += String.fromCharCode(code);
      }
    }
    return out;
  }
  const bytes = [];
  for (let i = 0; i < padded.length; i += 2) {
    bytes.push(parseInt(padded.slice(i, i + 2), 16));
  }
  return decodeWinAnsiBytes(bytes);
}

function parseToUnicodeCMap(text, cmap) {
  if (!text.includes('beginbfchar') && !text.includes('beginbfrange')) return;

  const bfCharRegex = /beginbfchar([\s\S]*?)endbfchar/g;
  let m;
  while ((m = bfCharRegex.exec(text)) !== null) {
    const pairRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let pm;
    while ((pm = pairRegex.exec(m[1])) !== null) {
      const key = pm[1].toUpperCase();
      const val = decodeHexUnicode(pm[2]);
      if (val) cmap.set(key, val);
    }
  }

  const bfRangeRegex = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfRangeRegex.exec(text)) !== null) {
    // Forma 1: <start> <end> <destStart>
    const rangeRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
    let rm;
    while ((rm = rangeRegex.exec(m[1])) !== null) {
      const start = parseInt(rm[1], 16);
      const end = parseInt(rm[2], 16);
      const destStart = parseInt(rm[3], 16);
      const keyLen = rm[1].length;
      if (end - start <= 512 && end >= start) {
        for (let code = start; code <= end; code += 1) {
          const key = code.toString(16).toUpperCase().padStart(keyLen, '0');
          const unicodeVal = destStart + (code - start);
          if (unicodeVal >= 32 && unicodeVal <= 0xfffd) {
            cmap.set(key, String.fromCharCode(unicodeVal));
          }
        }
      }
    }

    // Forma 2: <start> <end> [<u1> <u2> ...]
    const arrRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[([\s\S]*?)\]/g;
    let am;
    while ((am = arrRegex.exec(m[1])) !== null) {
      const start = parseInt(am[1], 16);
      const end = parseInt(am[2], 16);
      const keyLen = am[1].length;
      const hexTargets = am[3].match(/<[0-9a-fA-F]+>/g) || [];
      for (let idx = 0; idx < hexTargets.length && start + idx <= end; idx += 1) {
        const key = (start + idx).toString(16).toUpperCase().padStart(keyLen, '0');
        const val = decodeHexUnicode(hexTargets[idx].slice(1, -1));
        if (val) cmap.set(key, val);
      }
    }
  }
}

function unescapePdfLiteral(rawStr) {
  const bytes = [];
  for (let i = 0; i < rawStr.length; i += 1) {
    const ch = rawStr[i];
    if (ch === '\\' && i + 1 < rawStr.length) {
      const next = rawStr[i + 1];
      if (next === 'n') {
        bytes.push(10);
        i += 1;
      } else if (next === 'r') {
        bytes.push(13);
        i += 1;
      } else if (next === 't') {
        bytes.push(9);
        i += 1;
      } else if (next === '(' || next === ')' || next === '\\') {
        bytes.push(next.charCodeAt(0));
        i += 1;
      } else if (next === '\r' || next === '\n') {
        i += 1;
        if (next === '\r' && rawStr[i + 1] === '\n') i += 1;
      } else if (next >= '0' && next <= '7') {
        let oct = next;
        if (i + 2 < rawStr.length && rawStr[i + 2] >= '0' && rawStr[i + 2] <= '7') {
          oct += rawStr[i + 2];
          if (i + 3 < rawStr.length && rawStr[i + 3] >= '0' && rawStr[i + 3] <= '7') {
            oct += rawStr[i + 3];
          }
        }
        bytes.push(parseInt(oct, 8) & 0xff);
        i += oct.length;
      } else {
        bytes.push(next.charCodeAt(0) & 0xff);
        i += 1;
      }
    } else {
      bytes.push(rawStr.charCodeAt(i) & 0xff);
    }
  }
  return decodeWinAnsiBytes(bytes);
}

function decodeHexToken(hexStr, cmap) {
  const clean = hexStr.replace(/\s+/g, '').toUpperCase();
  if (!clean) return '';

  if (cmap.size > 0) {
    for (const step of [4, 2]) {
      if (clean.length % step !== 0) continue;
      let mapped = '';
      let hits = 0;
      for (let i = 0; i < clean.length; i += step) {
        const chunk = clean.slice(i, i + step);
        if (cmap.has(chunk)) {
          mapped += cmap.get(chunk);
          hits += 1;
        }
      }
      if (hits > 0) return mapped;
    }
  }

  return decodeHexUnicode(clean);
}

function extractTextFallback(pdfBuffer) {
  const rawLatin1 = pdfBuffer.toString('latin1');
  const decodedStreams = [];
  const cmap = new Map();

  let searchPos = 0;
  while (searchPos < rawLatin1.length) {
    const streamIdx = rawLatin1.indexOf('stream', searchPos);
    if (streamIdx === -1) break;

    const prevChar = streamIdx > 0 ? rawLatin1[streamIdx - 1] : '\n';
    if (/[a-zA-Z]/.test(prevChar)) {
      searchPos = streamIdx + 6;
      continue;
    }

    let dataStart = streamIdx + 6;
    if (rawLatin1[dataStart] === '\r' && rawLatin1[dataStart + 1] === '\n') dataStart += 2;
    else if (rawLatin1[dataStart] === '\n' || rawLatin1[dataStart] === '\r') dataStart += 1;
    else {
      searchPos = streamIdx + 6;
      continue;
    }

    const endStreamIdx = rawLatin1.indexOf('endstream', dataStart);
    if (endStreamIdx === -1) break;

    const dictWindow = rawLatin1.slice(Math.max(0, streamIdx - 600), streamIdx);
    const isFlate = /\/FlateDecode\b/.test(dictWindow);
    const isImage = /\/Subtype\s*\/Image\b/.test(dictWindow);

    if (!isImage) {
      let sliceEnd = endStreamIdx;
      while (sliceEnd > dataStart && (pdfBuffer[sliceEnd - 1] === 10 || pdfBuffer[sliceEnd - 1] === 13)) {
        sliceEnd -= 1;
      }
      const streamBytes = pdfBuffer.subarray(dataStart, sliceEnd);

      let textContent = '';
      if (isFlate) {
        try {
          textContent = zlib.inflateSync(streamBytes).toString('latin1');
        } catch {
          try {
            textContent = zlib.inflateRawSync(streamBytes).toString('latin1');
          } catch {
            textContent = '';
          }
        }
      } else if (streamBytes.length < 2 * 1024 * 1024) {
        textContent = streamBytes.toString('latin1');
      }

      if (textContent) {
        parseToUnicodeCMap(textContent, cmap);
        decodedStreams.push(textContent);
      }
    }

    searchPos = endStreamIdx + 9;
  }

  const lines = [];
  for (const st of decodedStreams) {
    if (st.includes('beginbfchar') || st.includes('beginbfrange')) continue;
    if (!st.includes('BT') && !st.includes('Tj') && !st.includes('TJ')) continue;

    let currentLine = '';
    const flushLine = () => {
      const cleaned = currentLine.replace(/\s+/g, ' ').trim();
      if (cleaned) lines.push(cleaned);
      currentLine = '';
    };

    let i = 0;
    const len = st.length;
    let inText = false;
    while (i < len) {
      const ch = st[i];
      if (ch === '%') {
        while (i < len && st[i] !== '\n' && st[i] !== '\r') i += 1;
        continue;
      }
      if (ch === '(') {
        let depth = 1;
        let j = i + 1;
        let raw = '';
        while (j < len && depth > 0) {
          const c = st[j];
          if (c === '\\' && j + 1 < len) {
            raw += c + st[j + 1];
            j += 2;
            continue;
          }
          if (c === '(') depth += 1;
          else if (c === ')') depth -= 1;
          if (depth > 0) raw += c;
          j += 1;
        }
        if (inText) currentLine += unescapePdfLiteral(raw);
        i = j;
        continue;
      }
      if (ch === '<' && st[i + 1] !== '<') {
        const end = st.indexOf('>', i + 1);
        if (end !== -1) {
          const hex = st.slice(i + 1, end);
          if (inText && /^[0-9a-fA-F\s]+$/.test(hex)) {
            currentLine += decodeHexToken(hex, cmap);
          }
          i = end + 1;
          continue;
        }
      }
      if (ch === '[' && inText) {
        let j = i + 1;
        while (j < len && st[j] !== ']') {
          const c = st[j];
          if (c === '(') {
            let depth = 1;
            let k = j + 1;
            let raw = '';
            while (k < len && depth > 0) {
              const sc = st[k];
              if (sc === '\\' && k + 1 < len) {
                raw += sc + st[k + 1];
                k += 2;
                continue;
              }
              if (sc === '(') depth += 1;
              else if (sc === ')') depth -= 1;
              if (depth > 0) raw += sc;
              k += 1;
            }
            currentLine += unescapePdfLiteral(raw);
            j = k;
            continue;
          }
          if (c === '<' && st[j + 1] !== '<') {
            const end = st.indexOf('>', j + 1);
            if (end !== -1) {
              const hex = st.slice(j + 1, end);
              if (/^[0-9a-fA-F\s]+$/.test(hex)) {
                currentLine += decodeHexToken(hex, cmap);
              }
              j = end + 1;
              continue;
            }
          }
          if (c === '-' || (c >= '0' && c <= '9')) {
            let k = j;
            while (k < len && /[-0-9.]/.test(st[k])) k += 1;
            const num = Number(st.slice(j, k));
            if (!Number.isNaN(num) && num <= -150) currentLine += ' ';
            j = k;
            continue;
          }
          j += 1;
        }
        i = j + 1;
        continue;
      }
      if (/[A-Za-z*']/.test(ch)) {
        let j = i;
        while (j < len && /[A-Za-z0-9*']/.test(st[j])) j += 1;
        const op = st.slice(i, j);
        if (op === 'BT') inText = true;
        else if (op === 'ET') {
          flushLine();
          inText = false;
        } else if (inText && (op === 'T*' || op === 'Td' || op === 'TD' || op === 'Tm')) {
          if (currentLine.trim()) currentLine += '\n';
        }
        i = j;
        continue;
      }
      i += 1;
    }
    flushLine();
  }

  return lines.join('\n');
}

function cleanExtractedPdfText(text) {
  return String(text || '')
    .replace(/\r/g, '\n')
    .replace(/\u00A0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => {
      if (!line) return false;
      // Remove linhas isoladas contendo apenas números de página ou códigos soltos
      if (/^\d{1,3}$/.test(line)) return false;
      return true;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extrai texto real de qualquer PDF (Word, Google Docs, Canva, Estratégia, Gran, etc.)
 */
export async function extractTextFromPdfBuffer(pdfBuffer) {
  if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length < 16) {
    throw new Error('Arquivo PDF inválido ou vazio.');
  }

  const headerCheck = pdfBuffer.subarray(0, 1024).toString('latin1');
  if (!headerCheck.includes('%PDF-')) {
    throw new Error('O arquivo enviado não possui assinatura válida de PDF (%PDF-).');
  }

  // 1. Motor principal: pdf-parse (PDF.js completo — lê Identity-H, CID, TrueType, ObjStm)
  const pdfParseFn = loadPdfParseEngine();
  if (pdfParseFn) {
    try {
      const parsed = await pdfParseFn(pdfBuffer);
      const cleaned = cleanExtractedPdfText(parsed?.text || '');
      if (cleaned.length >= 15) {
        return cleaned;
      }
    } catch (err) {
      console.warn('[pdf-parse] Aviso ao ler PDF, usando fallback:', err?.message || err);
    }
  }

  // 2. Fallback nativo
  return cleanExtractedPdfText(extractTextFallback(pdfBuffer));
}

// =====================================================================
// Parser de Cronograma (Semanal e Mensal -> Metas + Grade Seg-Dom)
// =====================================================================
const WEEKDAY_PATTERNS = [
  { dayOfWeek: 1, label: 'Segunda-feira', regex: /\b(?:segunda(?:-feira)?|seg\.?)\b/i },
  { dayOfWeek: 2, label: 'Terça-feira', regex: /\b(?:ter[cç]a(?:-feira)?|ter\.?)\b/i },
  { dayOfWeek: 3, label: 'Quarta-feira', regex: /\b(?:quarta(?:-feira)?|qua\.?)\b/i },
  { dayOfWeek: 4, label: 'Quinta-feira', regex: /\b(?:quinta(?:-feira)?|qui\.?)\b/i },
  { dayOfWeek: 5, label: 'Sexta-feira', regex: /\b(?:sexta(?:-feira)?|sex\.?)\b/i },
  { dayOfWeek: 6, label: 'Sábado', regex: /\b(?:s[aá]bado|s[aá]b\.?)\b/i },
  { dayOfWeek: 0, label: 'Domingo', regex: /\b(?:domingo|dom\.?)\b/i },
];

const KNOWN_SUBJECTS_CATALOG = [
  'Direito Processual Penal Militar',
  'Direito Penal Militar',
  'Direito Processual Penal',
  'Direito Processual Civil',
  'Direito Constitucional',
  'Direito Administrativo',
  'Direito Penal',
  'Direito Civil',
  'Direito Tributário',
  'Direito Empresarial',
  'Direito do Trabalho',
  'Direito Processual do Trabalho',
  'Direito Eleitoral',
  'Direito Previdenciário',
  'Direito Ambiental',
  'Direito do Consumidor',
  'Direitos Humanos',
  'Direitos das Pessoas com Deficiência',
  'Legislação Especial',
  'Legislação Penal Especial',
  'Legislação Penal',
  'Legislação Institucional',
  'Legislação DF',
  'Língua Portuguesa',
  'Português',
  'Raciocínio Lógico-Matemático',
  'Raciocínio Lógico',
  'Matemática Financeira',
  'Matemática',
  'Informática',
  'Atualidades',
  'Criminologia',
  'Redação',
  'Discursiva',
  'Contabilidade',
  'Estatística',
  'Arquivologia',
  'Administração Pública',
  'Administração Geral',
  'Administração Financeira e Orçamentária',
  'AFO',
  'Ética no Serviço Público',
  'Ética',
  'Língua Inglesa',
  'Inglês',
  'Simulado',
  'Revisão Geral',
  'Lei Seca',
];

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractDurationFromLine(line) {
  const rangeMatch =
    /\b(\d{1,2})(?:[:h](\d{2}))?\s*(?:-|–|—|às|as|a|até|ate)\s*(\d{1,2})(?:[:h](\d{2}))?\b/i.exec(
      line
    );
  if (rangeMatch) {
    const h1 = Number(rangeMatch[1]);
    const m1 = Number(rangeMatch[2] || 0);
    const h2 = Number(rangeMatch[3]);
    const m2 = Number(rangeMatch[4] || 0);
    if (h1 <= 23 && h2 <= 23 && m1 <= 59 && m2 <= 59) {
      const diffMin = h2 * 60 + m2 - (h1 * 60 + m1);
      if (diffMin >= 15 && diffMin <= 600) {
        return diffMin * 60;
      }
    }
  }

  let totalSec = 0;
  let found = false;

  const compactHm = /\b(\d{1,2})\s*h\s*(\d{1,2})\b/i.exec(line);
  if (compactHm) {
    const h = Number(compactHm[1]);
    const m = Number(compactHm[2]);
    if (h <= 24 && m <= 59) {
      return h * 3600 + m * 60;
    }
  }

  const hMatch = /\b(\d+(?:[.,]\d+)?)\s*(?:h|hr|hrs|hora|horas)\b/i.exec(line);
  const mMatch = /\b(\d+(?:[.,]\d+)?)\s*(?:m|min|mins|minuto|minutos)\b/i.exec(line);

  if (hMatch) {
    const hrs = Number(hMatch[1].replace(',', '.'));
    if (hrs > 0 && hrs <= 40) {
      totalSec += Math.round(hrs * 3600);
      found = true;
    }
  }
  if (mMatch) {
    const mins = Number(mMatch[1].replace(',', '.'));
    if (mins > 0 && mins <= 600) {
      totalSec += Math.round(mins * 60);
      found = true;
    }
  }

  if (found && totalSec > 0) return totalSec;

  const colonMatch = /\b0?(\d):([0-5]\d)\b/.exec(line);
  if (colonMatch) {
    const h = Number(colonMatch[1]);
    const m = Number(colonMatch[2]);
    if (h > 0 || m >= 15) return h * 3600 + m * 60;
  }

  return 0;
}

export function parseScheduleTextToWeeklyPlan(rawText, existingSubjects = []) {
  const cleanText = String(rawText || '').trim();
  if (!cleanText) {
    return {
      weeklyItems: [],
      dailySchedule: [],
      rawTextPreview: '',
      totalWeeklySeconds: 0,
    };
  }

  const candidates = [];
  const seenNorm = new Set();

  for (const sub of existingSubjects) {
    const norm = normalizeText(sub.name);
    if (norm && !seenNorm.has(norm)) {
      seenNorm.add(norm);
      candidates.push({ name: sub.name, norm, matchedSubjectId: sub.id, color: sub.color });
    }
  }

  for (const name of KNOWN_SUBJECTS_CATALOG) {
    const norm = normalizeText(name);
    if (norm && !seenNorm.has(norm)) {
      seenNorm.add(norm);
      candidates.push({ name, norm, matchedSubjectId: null, color: null });
    }
  }

  candidates.sort((a, b) => b.norm.length - a.norm.length);

  const lines = cleanText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  let activeDay = null;
  let numericDayCounter = 0;
  const dailySchedule = [];
  const weeklyMap = new Map();

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const line = lines[lineIdx];
    const lineNorm = normalizeText(line);
    if (!lineNorm) continue;

    // Ignora linhas que contêm apenas números ou datas puras sem texto
    if (!/[a-z]{3,}/.test(lineNorm)) continue;

    // 1. Detecta dia da semana explícito
    let detectedDay = null;
    for (const wd of WEEKDAY_PATTERNS) {
      if (wd.regex.test(line)) {
        detectedDay = wd;
        activeDay = wd;
        break;
      }
    }

    // 2. Detecta "Dia 1", "Dia 2", ..., "Meta 1" em cronogramas numerados/mensais
    if (!detectedDay) {
      const dayNumMatch = /\b(?:dia|meta)\s*0?(\d{1,2})\b/i.exec(line);
      if (dayNumMatch) {
        const n = Number(dayNumMatch[1]);
        const wdIdx = (n - 1) % 7;
        detectedDay = WEEKDAY_PATTERNS[wdIdx];
        activeDay = detectedDay;
      }
    }

    // 3. Detecta data DD/MM(/YYYY) e calcula o dia da semana correspondente
    if (!detectedDay) {
      const dateMatch = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(line);
      if (dateMatch) {
        const d = Number(dateMatch[1]);
        const m = Number(dateMatch[2]);
        let y = dateMatch[3] ? Number(dateMatch[3]) : new Date().getFullYear();
        if (y < 100) y += 2000;
        const dt = new Date(y, m - 1, d);
        if (!Number.isNaN(dt.getTime())) {
          const wdFound = WEEKDAY_PATTERNS.find((w) => w.dayOfWeek === dt.getDay());
          if (wdFound) {
            detectedDay = wdFound;
            activeDay = wdFound;
          }
        }
      }
    }

    // 4. Procura matérias conhecidas na linha
    const matchedInLine = [];
    let workingNorm = ` ${lineNorm} `;

    for (const cand of candidates) {
      const needle = ` ${cand.norm} `;
      if (workingNorm.includes(needle)) {
        matchedInLine.push(cand);
        workingNorm = workingNorm.replace(needle, ' ');
      }
    }

    // 5. Fallback: "Nome da Matéria - 2h" ou "Nome da Matéria: 1h30"
    let extractedDuration = extractDurationFromLine(line);
    // Se a duração estiver na linha seguinte (comum em tabelas PDF), aproveita
    if (extractedDuration === 0 && lineIdx + 1 < lines.length && matchedInLine.length > 0) {
      const nextLine = lines[lineIdx + 1];
      if (!/[a-z]{4,}/i.test(normalizeText(nextLine))) {
        extractedDuration = extractDurationFromLine(nextLine);
      }
    }

    if (matchedInLine.length === 0 && extractedDuration > 0) {
      const cleanedSubject = line
        .replace(/\b(?:segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo)(?:-feira)?\b/gi, '')
        .replace(/\b(?:dia|semana|meta)\s*\d{1,2}\b/gi, '')
        .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, '')
        .replace(/\b\d{1,2}[:h]\d{2}\s*(?:-|–|—|às|as|a|até|ate)\s*\d{1,2}[:h]\d{2}\b/gi, '')
        .replace(/\b\d+(?:[.,]\d+)?\s*(?:h|hr|hrs|hora|horas|m|min|mins|minuto|minutos)\b/gi, '')
        .replace(/\b\d{1,2}:\d{2}\b/g, '')
        .replace(/^[\s\-–—:|•*0-9.)]+|[\s\-–—:|•*]+$/g, '')
        .trim();

      if (
        cleanedSubject.length >= 3 &&
        cleanedSubject.length <= 55 &&
        /[a-zA-ZÀ-ÿ]{3,}/.test(cleanedSubject) &&
        !/^(?:total|meta|carga|semana|cronograma|hor[aá]rio|p[aá]gina|m[eê]s|intervalo|descanso|almo[cç]o)/i.test(
          cleanedSubject
        )
      ) {
        const norm = normalizeText(cleanedSubject);
        const existingMatch = existingSubjects.find((s) => normalizeText(s.name) === norm);
        matchedInLine.push({
          name: existingMatch ? existingMatch.name : cleanedSubject,
          norm,
          matchedSubjectId: existingMatch ? existingMatch.id : null,
          color: existingMatch ? existingMatch.color : null,
        });
      }
    }

    if (matchedInLine.length === 0) continue;

    const durationPerMatch =
      extractedDuration > 0
        ? Math.max(900, Math.round(extractedDuration / matchedInLine.length))
        : 3600;

    let dayInfo = detectedDay || activeDay;
    if (!dayInfo) {
      dayInfo = WEEKDAY_PATTERNS[numericDayCounter % 6];
      numericDayCounter += 1;
    }

    for (const mat of matchedInLine) {
      const dayOfWeek = dayInfo.dayOfWeek;
      const dayLabel = dayInfo.label;

      let topic = '';
      const sepIdx = line.indexOf(':');
      if (sepIdx !== -1 && sepIdx < line.length - 2) {
        const after = line.slice(sepIdx + 1).trim();
        if (after.length <= 120 && normalizeText(after) !== mat.norm && /[a-zA-ZÀ-ÿ]{3,}/.test(after)) {
          topic = after;
        }
      }

      dailySchedule.push({
        dayOfWeek,
        dayLabel,
        subjectName: mat.name,
        matchedSubjectId: mat.matchedSubjectId,
        durationSeconds: durationPerMatch,
        topic,
      });

      if (!weeklyMap.has(mat.norm)) {
        weeklyMap.set(mat.norm, {
          subjectName: mat.name,
          matchedSubjectId: mat.matchedSubjectId,
          targetSeconds: 0,
          sessionsCount: 0,
          days: [],
        });
      }

      const agg = weeklyMap.get(mat.norm);
      agg.targetSeconds += durationPerMatch;
      agg.sessionsCount += 1;
      const shortDay = dayLabel.slice(0, 3);
      if (!agg.days.includes(shortDay)) {
        agg.days.push(shortDay);
      }
    }
  }

  const weeklyItems = Array.from(weeklyMap.values()).sort(
    (a, b) => b.targetSeconds - a.targetSeconds
  );
  const totalWeeklySeconds = weeklyItems.reduce((acc, item) => acc + item.targetSeconds, 0);

  return {
    weeklyItems,
    dailySchedule,
    rawTextPreview: cleanText.slice(0, 4000),
    totalWeeklySeconds,
  };
}
