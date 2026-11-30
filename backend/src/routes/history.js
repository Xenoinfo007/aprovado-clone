import express from 'express';
import { prisma } from '../server.js';
import { buildXlsxBuffer, parseXlsxBuffer } from '../utils/xlsxHelper.js';

const router = express.Router();

const SUBJECT_COLOR_PALETTE = [
  '#5252D4',
  '#CC2947',
  '#10B981',
  '#F59E0B',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#EA580C',
  '#475569',
];

const STUDY_TYPE_LABELS = {
  VIDEO: 'Videoaula',
  LEITURA: 'Leitura / PDF',
  QUESTOES: 'Questões',
  REVISAO: 'Revisão',
  RESUMO: 'Resumo',
  AULA: 'Aula Presencial',
  LEI_SECA: 'Lei Seca',
  DOUTRINA: 'Doutrina',
  JURISPRUDENCIA: 'Jurisprudência',
  SIMULADO: 'Simulado',
  FLASHCARDS: 'Flashcards',
  MAPA_MENTAL: 'Mapa Mental',
  DISCURSIVA: 'Discursiva / Redação',
  AUDIO: 'Áudio / Podcast',
};

const PT_MONTHS = {
  jan: 1,
  janeiro: 1,
  fev: 2,
  fevereiro: 2,
  feb: 2,
  mar: 3,
  marco: 3,
  abr: 4,
  abril: 4,
  apr: 4,
  mai: 5,
  maio: 5,
  may: 5,
  jun: 6,
  junho: 6,
  jul: 7,
  julho: 7,
  ago: 8,
  agosto: 8,
  aug: 8,
  set: 9,
  setembro: 9,
  sep: 9,
  out: 10,
  outubro: 10,
  oct: 10,
  nov: 11,
  novembro: 11,
  dez: 12,
  dezembro: 12,
  dec: 12,
};

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function formatDurationHuman(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const parts = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0 || parts.length === 0) parts.push(`${s}s`);
  return parts.join(' ');
}

function formatDateBR(dateInput) {
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  return `${d}/${m}/${y}`;
}

function formatTimeHHMM(dateInput) {
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '00:00';
  const h = String(dt.getHours()).padStart(2, '0');
  const m = String(dt.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function getLocalDateKey(dateInput) {
  const dt = new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function mapStudyType(rawValue) {
  const raw = String(rawValue ?? '').trim();
  if (!raw) return { code: 'VIDEO', customLabel: null };

  const norm = normalizeText(raw);
  if (norm.includes('lei seca') || norm.includes('legislac') || norm.includes('codigo')) {
    return { code: 'LEI_SECA', customLabel: null };
  }
  if (norm.includes('doutrin')) {
    return { code: 'DOUTRINA', customLabel: null };
  }
  if (norm.includes('jurisprud') || norm.includes('informativ') || norm.includes('sumul')) {
    return { code: 'JURISPRUDENCIA', customLabel: null };
  }
  if (norm.includes('simulad')) {
    return { code: 'SIMULADO', customLabel: null };
  }
  if (norm.includes('flashcard') || norm.includes('anki')) {
    return { code: 'FLASHCARDS', customLabel: null };
  }
  if (norm.includes('mapa') || norm.includes('mental') || norm.includes('esquema')) {
    return { code: 'MAPA_MENTAL', customLabel: null };
  }
  if (norm.includes('discursiv') || norm.includes('redac') || norm.includes('peca')) {
    return { code: 'DISCURSIVA', customLabel: null };
  }
  if (norm.includes('audio') || norm.includes('podcast')) {
    return { code: 'AUDIO', customLabel: null };
  }
  if (norm.includes('video') || norm.includes('youtube') || norm.includes('gravad')) {
    return { code: 'VIDEO', customLabel: null };
  }
  if (
    norm.includes('leitura') ||
    norm.includes('pdf') ||
    norm.includes('livro') ||
    norm.includes('apostila') ||
    norm.includes('artigo') ||
    norm.includes('texto')
  ) {
    return { code: 'LEITURA', customLabel: null };
  }
  if (
    norm.includes('quest') ||
    norm.includes('exerc') ||
    norm.includes('prova') ||
    norm.includes('banca')
  ) {
    return { code: 'QUESTOES', customLabel: null };
  }
  if (norm.includes('revis')) {
    return { code: 'REVISAO', customLabel: null };
  }
  if (norm.includes('resumo') || norm.includes('fichamento') || norm.includes('caderno')) {
    return { code: 'RESUMO', customLabel: null };
  }
  if (
    norm.includes('aula') ||
    norm.includes('presencial') ||
    norm.includes('cursinho') ||
    norm.includes('mentoria') ||
    norm.includes('live')
  ) {
    return { code: 'AULA', customLabel: null };
  }

  return { code: 'LEITURA', customLabel: raw };
}

function excelSerialToDateParts(serial, date1904 = false) {
  const totalSecFromEpoch = Math.round(serial * 86400);
  const wholeDays = Math.floor(totalSecFromEpoch / 86400);
  const remSec = ((totalSecFromEpoch % 86400) + 86400) % 86400;

  const baseMs = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const dt = new Date(baseMs + wholeDays * 86400 * 1000);

  const hours = Math.floor(remSec / 3600) % 24;
  const minutes = Math.floor((remSec % 3600) / 60);
  const seconds = remSec % 60;

  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
    hours,
    minutes,
    seconds,
    hasTime: remSec > 0,
  };
}

function extractTimeFromText(text) {
  if (text === null || text === undefined) return null;
  const str = String(text).trim();
  if (!str) return null;

  // Fração decimal do Excel (ex: 0.38125 = 09:09)
  const num = Number(str.replace(',', '.'));
  if (!Number.isNaN(num) && num >= 0 && num < 1) {
    const totalSec = Math.round(num * 86400) % 86400;
    return {
      hours: Math.floor(totalSec / 3600) % 24,
      minutes: Math.floor((totalSec % 3600) / 60),
      seconds: totalSec % 60,
    };
  }

  // Padrão HH:mm[:ss] (com eventual AM/PM)
  const m = /\b(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(am|pm))?\b/i.exec(str);
  if (m) {
    let hours = Number(m[1]) || 0;
    const minutes = Math.min(59, Number(m[2]) || 0);
    const seconds = Math.min(59, Number(m[3]) || 0);
    const ampm = m[4]?.toLowerCase();
    if (ampm === 'pm' && hours < 12) hours += 12;
    if (ampm === 'am' && hours === 12) hours = 0;
    if (hours <= 23) {
      return { hours, minutes, seconds };
    }
  }

  // Padrão "15h30" ou "15h"
  const hOnly = /\b(\d{1,2})h(?:(\d{2}))?\b/i.exec(str);
  if (hOnly) {
    const hours = Number(hOnly[1]);
    const minutes = hOnly[2] ? Number(hOnly[2]) : 0;
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      return { hours, minutes, seconds: 0 };
    }
  }

  return null;
}

function parseDateValue(rawValue, date1904 = false) {
  const str = String(rawValue ?? '').trim();
  if (!str) return null;

  // 1. Número serial do Excel (ex: 46352 ou 46352.66388)
  const numeric = Number(str.replace(',', '.'));
  if (!Number.isNaN(numeric) && numeric >= 20000 && numeric <= 90000) {
    const parts = excelSerialToDateParts(numeric, date1904);
    if (parts.year >= 1970 && parts.year <= 2100) {
      return parts;
    }
  }

  // 2. Formato ISO YYYY-MM-DD (ou YYYY/MM/DD) com ou sem hora e timezone
  const isoMatch = /\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/.exec(str);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (year >= 1970 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const timeMatch = /[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?/i.exec(
        str.slice(isoMatch.index + isoMatch[0].length)
      );
      if (timeMatch) {
        const h = Number(timeMatch[1]) || 0;
        const m = Number(timeMatch[2]) || 0;
        const s = Number(timeMatch[3]) || 0;
        const tz = timeMatch[4];
        // Se veio com timezone explícito e hora não-zero, respeita conversão para fuso local
        if (tz && (h !== 0 || m !== 0 || s !== 0)) {
          const parsed = new Date(str);
          if (!Number.isNaN(parsed.getTime())) {
            return {
              year: parsed.getFullYear(),
              month: parsed.getMonth() + 1,
              day: parsed.getDate(),
              hours: parsed.getHours(),
              minutes: parsed.getMinutes(),
              seconds: parsed.getSeconds(),
              hasTime: true,
            };
          }
        }
        return { year, month, day, hours: h, minutes: m, seconds: s, hasTime: true };
      }
      return { year, month, day, hours: 9, minutes: 0, seconds: 0, hasTime: false };
    }
  }

  // 3. Formato DD/MM/YYYY ou DD-MM-YYYY ou DD.MM.YYYY (aceita prefixo de dia da semana, ex: "Qui, 26/11/2026 15:56")
  const brMatch = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/.exec(str);
  if (brMatch) {
    let first = Number(brMatch[1]);
    let second = Number(brMatch[2]);
    let year = Number(brMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;

    let day = first;
    let month = second;
    // Se o segundo número for > 12 e o primeiro <= 12, trata como formato americano MM/DD/YYYY
    if (second > 12 && first <= 12) {
      month = first;
      day = second;
    }

    if (year >= 1970 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const rest = str.slice(brMatch.index + brMatch[0].length);
      const timePart = extractTimeFromText(rest);
      return {
        year,
        month,
        day,
        hours: timePart ? timePart.hours : 9,
        minutes: timePart ? timePart.minutes : 0,
        seconds: timePart ? timePart.seconds : 0,
        hasTime: Boolean(timePart),
      };
    }
  }

  // 4. Data textual em português/inglês (ex: "26 de nov de 2026", "26 nov 2026", "26/nov/2026")
  const norm = normalizeText(str);
  const textDateMatch = /\b(\d{1,2})\s+(?:de\s+)?([a-z]{3,12})\s+(?:de\s+)?(\d{2,4})\b/.exec(norm);
  if (textDateMatch) {
    const day = Number(textDateMatch[1]);
    const month = PT_MONTHS[textDateMatch[2]];
    let year = Number(textDateMatch[3]);
    if (year < 100) year += 2000;
    if (month && day >= 1 && day <= 31 && year >= 1970 && year <= 2100) {
      const timePart = extractTimeFromText(str);
      return {
        year,
        month,
        day,
        hours: timePart ? timePart.hours : 9,
        minutes: timePart ? timePart.minutes : 0,
        seconds: timePart ? timePart.seconds : 0,
        hasTime: Boolean(timePart),
      };
    }
  }

  return null;
}

function parseDateTime(rawDate, rawTime, { fallbackOffsetSec = 0, date1904 = false } = {}) {
  // Tenta extrair data da coluna de data; se não houver, tenta extrair da coluna de hora (ex: coluna "Início" com data+hora)
  let dateParts = parseDateValue(rawDate, date1904);
  let timeOverride = extractTimeFromText(rawTime);

  if (!dateParts && rawTime !== undefined && rawTime !== null && String(rawTime).trim() !== '') {
    const fromTimeCol = parseDateValue(rawTime, date1904);
    if (fromTimeCol) {
      dateParts = fromTimeCol;
      timeOverride = null;
    }
  }

  if (dateParts) {
    const hours = timeOverride ? timeOverride.hours : dateParts.hours;
    const minutes = timeOverride ? timeOverride.minutes : dateParts.minutes;
    const seconds = timeOverride ? timeOverride.seconds : dateParts.seconds;
    const dt = new Date(dateParts.year, dateParts.month - 1, dateParts.day, hours, minutes, seconds);
    if (!Number.isNaN(dt.getTime())) {
      return { date: dt, parsedFromFile: true };
    }
  }

  return {
    date: new Date(Date.now() - fallbackOffsetSec * 1000),
    parsedFromFile: false,
  };
}

function parseDurationSeconds(rawDuration, rawSecondsCol) {
  const explicitSec = Number(String(rawSecondsCol ?? '').replace(',', '.').trim());
  if (Number.isFinite(explicitSec) && explicitSec > 0) {
    return Math.round(explicitSec);
  }

  const str = String(rawDuration ?? '').trim();
  if (!str) return 0;

  const colonMatch = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(str);
  if (colonMatch) {
    const h = Number(colonMatch[1]) || 0;
    const m = Number(colonMatch[2]) || 0;
    const s = Number(colonMatch[3]) || 0;
    return h * 3600 + m * 60 + s;
  }

  const norm = normalizeText(str);
  let total = 0;
  let matched = false;

  const hMatch = /(\d+(?:[.,]\d+)?)\s*(?:h|hr|hrs|hora|horas)\b/.exec(str.toLowerCase());
  const mMatch = /(\d+(?:[.,]\d+)?)\s*(?:m|min|mins|minuto|minutos)\b/.exec(str.toLowerCase());
  const sMatch = /(\d+(?:[.,]\d+)?)\s*(?:s|seg|segs|segundo|segundos)\b/.exec(str.toLowerCase());

  if (hMatch) {
    total += Math.round(Number(hMatch[1].replace(',', '.')) * 3600);
    matched = true;
  }
  if (mMatch) {
    total += Math.round(Number(mMatch[1].replace(',', '.')) * 60);
    matched = true;
  }
  if (sMatch) {
    total += Math.round(Number(sMatch[1].replace(',', '.')));
    matched = true;
  }

  if (hMatch && !mMatch) {
    const compactHm = /(\d+)h(\d{1,2})\b/i.exec(str);
    if (compactHm) {
      total = Number(compactHm[1]) * 3600 + Number(compactHm[2]) * 60;
      matched = true;
    }
  }

  if (matched) return Math.max(0, total);

  const num = Number(str.replace(',', '.'));
  if (Number.isFinite(num) && num > 0) {
    if (num < 1) {
      return Math.round(num * 86400);
    }
    if (norm.includes('seg')) return Math.round(num);
    return num <= 300 ? Math.round(num * 60) : Math.round(num);
  }

  return 0;
}

function scoreDateColumn(sampleRows, colIdx, date1904) {
  let nonEmpty = 0;
  let validDates = 0;
  let pureTimes = 0;

  for (const row of sampleRows) {
    const val = String(row[colIdx] ?? '').trim();
    if (!val) continue;
    nonEmpty += 1;

    if (parseDateValue(val, date1904)) {
      validDates += 1;
    } else if (extractTimeFromText(val)) {
      pureTimes += 1;
    }
  }

  return {
    nonEmpty,
    dateRatio: nonEmpty > 0 ? validDates / nonEmpty : 0,
    timeRatio: nonEmpty > 0 ? pureTimes / nonEmpty : 0,
  };
}

function detectColumns(rows, date1904 = false) {
  const aliases = {
    subject: ['materia', 'materias', 'disciplina', 'disciplinas', 'subject', 'curso'],
    content: ['conteudo', 'conteudos', 'assunto', 'topico', 'topicos', 'content', 'tema', 'subtema'],
    date: [
      'data',
      'dia',
      'date',
      'data inicio',
      'data de inicio',
      'data hora',
      'data e hora',
      'data horario',
      'data do estudo',
      'data estudo',
      'data atividade',
      'data da atividade',
      'dt inicio',
      'startedat',
      'quando',
      'realizado em',
      'iniciado em',
      'estudado em',
    ],
    time: [
      'horario',
      'hora',
      'horario inicio',
      'hora inicio',
      'horario de inicio',
      'hora de inicio',
      'hora inicial',
      'horario inicial',
      'time',
    ],
    duration: ['duracao', 'tempo', 'tempo estudado', 'tempo de estudo', 'duration', 'horas', 'carga horaria'],
    durationSeconds: ['duracao segundos', 'segundos', 'durationseconds', 'tempo segundos'],
    studyType: [
      'forma de estudo',
      'formas de estudo',
      'tipo de estudo',
      'tipo de estudos',
      'tipo',
      'modalidade',
      'metodo',
      'categoria',
      'studytype',
    ],
    exercisesTotal: [
      'questoes feitas',
      'questoes',
      'exercicios feitos',
      'exercicios',
      'quantidade',
      'total de questoes',
      'total de exercicios',
      'exercisestotal',
      'qtd questoes',
    ],
    exercisesCorrect: ['acertos', 'questoes certas', 'exercicios certos', 'corretas', 'exercisescorrect'],
    notes: [
      'anotacoes',
      'anotacao',
      'observacoes',
      'observacao',
      'notas',
      'nota',
      'descricao',
      'comentarios',
      'comentario',
      'notes',
    ],
  };

  const maxScan = Math.min(rows.length, 10);
  let best = null;

  for (let r = 0; r < maxScan; r += 1) {
    const row = rows[r];
    const sampleRows = rows.slice(r + 1, r + 25);
    const map = {};
    let score = 0;
    let inicioColIdx = null;

    row.forEach((cell, colIdx) => {
      const norm = normalizeText(cell);
      if (!norm) return;

      if (norm === 'inicio' || norm === 'inicio da atividade') {
        inicioColIdx = colIdx;
        return;
      }

      for (const [field, list] of Object.entries(aliases)) {
        if (map[field] !== undefined) continue;
        if (list.includes(norm)) {
          map[field] = colIdx;
          score += field === 'subject' ? 4 : 2;
          break;
        }
      }
    });

    // Trata coluna "Início" de forma inteligente: pode conter data+hora (ex.: Aprovado) ou só hora
    if (inicioColIdx !== null) {
      const stats = scoreDateColumn(sampleRows, inicioColIdx, date1904);
      if (stats.dateRatio >= 0.4 && map.date === undefined) {
        map.date = inicioColIdx;
        score += 3;
      } else if (map.date === undefined && stats.timeRatio < 0.5) {
        map.date = inicioColIdx;
        score += 2;
      } else if (map.time === undefined) {
        map.time = inicioColIdx;
        score += 2;
      }
    }

    // Segunda passagem por correspondência parcial para cabeçalhos compostos
    row.forEach((cell, colIdx) => {
      if (Object.values(map).includes(colIdx)) return;
      const norm = normalizeText(cell);
      if (!norm) return;

      if (map.subject === undefined && (norm.includes('materi') || norm.includes('disciplin'))) {
        map.subject = colIdx;
        score += 3;
      } else if (
        map.content === undefined &&
        (norm.includes('conteud') || norm.includes('assunt') || norm.includes('topic'))
      ) {
        map.content = colIdx;
        score += 1;
      } else if (
        map.notes === undefined &&
        (norm.includes('anotac') || norm.includes('observac') || norm.includes('coment'))
      ) {
        map.notes = colIdx;
        score += 1;
      } else if (
        map.studyType === undefined &&
        (norm.includes('forma') || norm.includes('tipo') || norm.includes('modalid'))
      ) {
        map.studyType = colIdx;
        score += 1;
      } else if (map.durationSeconds === undefined && norm.includes('segund')) {
        map.durationSeconds = colIdx;
        score += 1;
      } else if (map.duration === undefined && (norm.includes('durac') || norm.includes('tempo'))) {
        map.duration = colIdx;
        score += 1;
      } else if (map.date === undefined && (norm.includes('data') || norm.includes('inicio'))) {
        map.date = colIdx;
        score += 2;
      } else if (map.time === undefined && (norm.includes('horar') || norm.includes('hora'))) {
        map.time = colIdx;
        score += 1;
      } else if (map.exercisesCorrect === undefined && (norm.includes('acert') || norm.includes('corret'))) {
        map.exercisesCorrect = colIdx;
        score += 1;
      } else if (map.exercisesTotal === undefined && (norm.includes('quest') || norm.includes('exerc'))) {
        map.exercisesTotal = colIdx;
        score += 1;
      }
    });

    // Terceira passagem (baseada no conteúdo real das células):
    // Se map.date ainda não foi encontrado (ou não contém datas), procura qual coluna tem datas reais
    const currentDateStats =
      map.date !== undefined ? scoreDateColumn(sampleRows, map.date, date1904) : { dateRatio: 0 };

    if (currentDateStats.dateRatio < 0.3 && sampleRows.length > 0) {
      // Primeiro verifica se map.time na verdade contém datas completas
      if (map.time !== undefined) {
        const timeColStats = scoreDateColumn(sampleRows, map.time, date1904);
        if (timeColStats.dateRatio >= 0.4) {
          map.date = map.time;
          delete map.time;
          score += 2;
        }
      }
    }

    const updatedDateStats =
      map.date !== undefined ? scoreDateColumn(sampleRows, map.date, date1904) : { dateRatio: 0 };

    if (updatedDateStats.dateRatio < 0.3 && sampleRows.length > 0) {
      const protectedCols = new Set(
        [map.subject, map.content, map.notes, map.durationSeconds, map.exercisesTotal, map.exercisesCorrect].filter(
          (v) => v !== undefined
        )
      );

      let bestDateCol = null;
      let bestRatio = 0.4;
      const totalCols = Math.max(row.length, ...sampleRows.map((sr) => sr.length));

      for (let c = 0; c < totalCols; c += 1) {
        if (protectedCols.has(c)) continue;
        const stats = scoreDateColumn(sampleRows, c, date1904);
        if (stats.nonEmpty > 0 && stats.dateRatio >= bestRatio) {
          bestRatio = stats.dateRatio;
          bestDateCol = c;
        }
      }

      if (bestDateCol !== null) {
        map.date = bestDateCol;
        if (map.time === bestDateCol) delete map.time;
        score += 2;
      }
    }

    if (map.subject !== undefined && (!best || score > best.score)) {
      best = { headerRowIndex: r, map, score };
    }
  }

  return best;
}

function buildContentSignature(a) {
  return `${a.subjectId}|${a.contentId || ''}|${Number(a.durationSeconds || 0)}|${a.studyType}|${Number(
    a.exercisesTotal || 0
  )}|${Number(a.exercisesCorrect || 0)}|${String(a.notes || '').trim()}`;
}

function buildExactSignature(a) {
  const minBucket = Math.floor(new Date(a.startedAt).getTime() / 60000);
  return `${minBucket}|${buildContentSignature(a)}`;
}

/**
 * Identifica registros criados em lote com data incorreta (ex.: importação anterior onde
 * todos os itens caíram no mesmo dia da importação) para corrigi-los no lugar sem duplicar.
 */
function findMisdatedImportIds(existingActivities) {
  const misdatedIds = new Set();
  if (!existingActivities || existingActivities.length < 3) return misdatedIds;

  // 1. Detecta clusters criados em lote (3+ atividades criadas com intervalo <= 15s entre si)
  const sortedByCreated = [...existingActivities].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  let cluster = [sortedByCreated[0]];
  const clusters = [];

  for (let i = 1; i < sortedByCreated.length; i += 1) {
    const prevMs = new Date(sortedByCreated[i - 1].createdAt).getTime();
    const currMs = new Date(sortedByCreated[i].createdAt).getTime();
    if (currMs - prevMs <= 15000) {
      cluster.push(sortedByCreated[i]);
    } else {
      clusters.push(cluster);
      cluster = [sortedByCreated[i]];
    }
  }
  clusters.push(cluster);

  for (const grp of clusters) {
    if (grp.length < 3) continue;

    // Verifica quantos itens têm startedAt próximo de createdAt (sinal de fallback para Date.now())
    let nearCreatedCount = 0;
    const durationByDay = new Map();

    for (const act of grp) {
      const cMs = new Date(act.createdAt).getTime();
      const sMs = new Date(act.startedAt).getTime();
      if (Math.abs(cMs - sMs) <= 4 * 60 * 60 * 1000) {
        nearCreatedCount += 1;
      }
      const dayKey = getLocalDateKey(act.startedAt);
      durationByDay.set(dayKey, (durationByDay.get(dayKey) || 0) + (act.durationSeconds || 0));
    }

    const hasImpossibleDay = Array.from(durationByDay.values()).some((sec) => sec > 24 * 3600);
    if (nearCreatedCount / grp.length >= 0.7 || hasImpossibleDay) {
      for (const act of grp) {
        misdatedIds.add(act.id);
      }
    }
  }

  return misdatedIds;
}

// =====================================================================
// GET /api/history/export -> Exporta histórico real em .xlsx
// =====================================================================
router.get('/export', async (req, res) => {
  try {
    const { subjectId, contentId, startDate, endDate } = req.query;

    const where = { userId: req.userId };
    if (subjectId) where.subjectId = String(subjectId);
    if (contentId) where.contentId = String(contentId);

    const allActivities = await prisma.activity.findMany({
      where,
      include: {
        subject: true,
        content: true,
      },
      orderBy: { startedAt: 'desc' },
    });

    const filtered = allActivities.filter((act) => {
      const dayKey = getLocalDateKey(act.startedAt);
      if (startDate && dayKey < String(startDate)) return false;
      if (endDate && dayKey > String(endDate)) return false;
      return true;
    });

    const headers = [
      'Data',
      'Horário Início',
      'Matéria',
      'Conteúdo',
      'Duração',
      'Duração (segundos)',
      'Forma de Estudo',
      'Questões Feitas',
      'Acertos',
      'Anotações',
    ];

    const rows = filtered.map((act) => [
      formatDateBR(act.startedAt),
      formatTimeHHMM(act.startedAt),
      act.subject?.name || '',
      act.content?.title || '',
      formatDurationHuman(act.durationSeconds || 0),
      Number(act.durationSeconds || 0),
      STUDY_TYPE_LABELS[act.studyType] || act.studyType || 'Videoaula',
      Number(act.exercisesTotal || 0),
      Number(act.exercisesCorrect || 0),
      act.notes || '',
    ]);

    const xlsxBuf = buildXlsxBuffer({
      sheetName: 'Histórico de Estudos',
      headers,
      rows,
      colWidths: [14, 14, 26, 28, 14, 18, 18, 15, 12, 52],
    });

    const todayKey = getLocalDateKey(new Date()) || 'export';
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="historico-estudos-${todayKey}.xlsx"`
    );
    return res.send(xlsxBuf);
  } catch (err) {
    console.error('[History Export Error]', err);
    return res.status(500).json({ error: 'Erro ao gerar a planilha .xlsx do histórico.' });
  }
});

// =====================================================================
// POST /api/history/import -> Importa histórico exclusivamente em .xlsx
// =====================================================================
router.post('/import', async (req, res) => {
  try {
    const { filename = '', fileBase64 = '' } = req.body || {};

    if (!String(filename).toLowerCase().endsWith('.xlsx')) {
      return res.status(400).json({
        error: 'Formato inválido. Apenas arquivos .xlsx são permitidos na importação.',
      });
    }

    if (!fileBase64 || typeof fileBase64 !== 'string') {
      return res.status(400).json({ error: 'Nenhum arquivo .xlsx foi enviado.' });
    }

    const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',').pop() : fileBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50) {
      return res.status(400).json({
        error: 'Arquivo inválido. Envie uma planilha Excel real no formato .xlsx.',
      });
    }

    const sheets = parseXlsxBuffer(buffer);
    let selectedSheet = null;
    let detected = null;

    for (const sheet of sheets) {
      if (!sheet.rows || sheet.rows.length < 2) continue;
      const match = detectColumns(sheet.rows, sheet.date1904);
      if (match) {
        selectedSheet = sheet;
        detected = match;
        break;
      }
    }

    if (!selectedSheet || !detected) {
      return res.status(400).json({
        error:
          'Não foi possível identificar a coluna "Matéria" (ou "Disciplina") na planilha .xlsx. Exporte um modelo ou verifique os cabeçalhos.',
      });
    }

    const { headerRowIndex, map } = detected;
    const dataRows = selectedSheet.rows.slice(headerRowIndex + 1);
    const date1904 = Boolean(selectedSheet.date1904);

    // Carrega matérias e conteúdos existentes
    const existingSubjects = await prisma.subject.findMany({
      where: { userId: req.userId },
      include: { contents: true },
    });

    const subjectByNorm = new Map();
    const contentBySubAndNorm = new Map();

    existingSubjects.forEach((sub) => {
      subjectByNorm.set(normalizeText(sub.name), sub);
      const cntMap = new Map();
      (sub.contents || []).forEach((cnt) => {
        cntMap.set(normalizeText(cnt.title), cnt);
      });
      contentBySubAndNorm.set(sub.id, cntMap);
    });

    // Carrega atividades existentes para deduplicação exata e reparo de datas de importação anterior
    const existingActivities = await prisma.activity.findMany({
      where: { userId: req.userId },
      select: {
        id: true,
        subjectId: true,
        contentId: true,
        startedAt: true,
        createdAt: true,
        durationSeconds: true,
        studyType: true,
        exercisesTotal: true,
        exercisesCorrect: true,
        notes: true,
      },
    });

    const misdatedIds = findMisdatedImportIds(existingActivities);

    // Pool de registros com data incorreta (de importação anterior) que serão atualizados no lugar
    const repairPool = new Map();
    // Contagem de registros já existentes com data correta (para evitar qualquer duplicata)
    const exactCountMap = new Map();
    const seenExactInFile = new Map();

    for (const act of existingActivities) {
      if (misdatedIds.has(act.id)) {
        const sig = buildContentSignature(act);
        if (!repairPool.has(sig)) repairPool.set(sig, []);
        repairPool.get(sig).push(act.id);
      } else {
        const exactKey = buildExactSignature(act);
        exactCountMap.set(exactKey, (exactCountMap.get(exactKey) || 0) + 1);
      }
    }

    let colorIndex = existingSubjects.length;
    let createdSubjects = 0;
    let createdContents = 0;
    let importedActivities = 0;
    let updatedActivities = 0;
    let importedNotes = 0;
    let skippedDuplicates = 0;
    let ignoredEmptyRows = 0;
    let parsedDatesCount = 0;

    for (let i = 0; i < dataRows.length; i += 1) {
      const row = dataRows[i];
      const rawSubject = String(row[map.subject] ?? '').trim();
      if (!rawSubject) {
        ignoredEmptyRows += 1;
        continue;
      }

      const normSubject = normalizeText(rawSubject);
      let subject = subjectByNorm.get(normSubject);

      if (!subject) {
        const color = SUBJECT_COLOR_PALETTE[colorIndex % SUBJECT_COLOR_PALETTE.length];
        colorIndex += 1;
        subject = await prisma.subject.create({
          data: {
            userId: req.userId,
            name: rawSubject,
            color,
          },
          include: { contents: true },
        });
        subjectByNorm.set(normSubject, subject);
        contentBySubAndNorm.set(subject.id, new Map());
        createdSubjects += 1;
      }

      // Conteúdo (opcional)
      let contentId = null;
      if (map.content !== undefined) {
        const rawContent = String(row[map.content] ?? '').trim();
        if (rawContent) {
          const cntMap = contentBySubAndNorm.get(subject.id) || new Map();
          const normContent = normalizeText(rawContent);
          let content = cntMap.get(normContent);

          if (!content) {
            content = await prisma.content.create({
              data: {
                subjectId: subject.id,
                title: rawContent,
              },
            });
            cntMap.set(normContent, content);
            contentBySubAndNorm.set(subject.id, cntMap);
            createdContents += 1;
          }
          contentId = content.id;
        }
      }

      // Forma de estudo + Anotações
      const rawType = map.studyType !== undefined ? row[map.studyType] : '';
      const { code: studyType, customLabel } = mapStudyType(rawType);

      let notesText = map.notes !== undefined ? String(row[map.notes] ?? '').trim() : '';
      if (customLabel) {
        const prefix = `[${customLabel}]`;
        if (!notesText.toLowerCase().includes(customLabel.toLowerCase())) {
          notesText = notesText ? `${prefix} ${notesText}` : prefix;
        }
      }

      const rawDate = map.date !== undefined ? row[map.date] : '';
      const rawTime = map.time !== undefined ? row[map.time] : '';
      const { date: startedAt, parsedFromFile } = parseDateTime(rawDate, rawTime, {
        fallbackOffsetSec: dataRows.length - i,
        date1904,
      });
      if (parsedFromFile) parsedDatesCount += 1;

      const rawDuration = map.duration !== undefined ? row[map.duration] : '';
      const rawSecCol = map.durationSeconds !== undefined ? row[map.durationSeconds] : '';
      const durationSeconds = parseDurationSeconds(rawDuration, rawSecCol);

      const rawTotalEx =
        map.exercisesTotal !== undefined ? Number(String(row[map.exercisesTotal] ?? '').trim()) : 0;
      const rawCorrectEx =
        map.exercisesCorrect !== undefined
          ? Number(String(row[map.exercisesCorrect] ?? '').trim())
          : 0;
      const exercisesTotal = Number.isFinite(rawTotalEx) && rawTotalEx > 0 ? Math.round(rawTotalEx) : 0;
      const exercisesCorrect =
        Number.isFinite(rawCorrectEx) && rawCorrectEx > 0
          ? Math.min(Math.round(rawCorrectEx), exercisesTotal || Math.round(rawCorrectEx))
          : 0;

      const candidate = {
        subjectId: subject.id,
        contentId,
        startedAt,
        durationSeconds,
        studyType,
        exercisesTotal,
        exercisesCorrect,
        notes: notesText || null,
      };

      const exactKey = buildExactSignature(candidate);
      const seenCount = seenExactInFile.get(exactKey) || 0;
      const existingExactCount = exactCountMap.get(exactKey) || 0;

      // 1. Já existe exatamente igual com a data correta -> ignora sem duplicar
      if (seenCount < existingExactCount) {
        seenExactInFile.set(exactKey, seenCount + 1);
        skippedDuplicates += 1;
        continue;
      }

      // 2. Existe um registro da importação anterior com data errada -> atualiza a data no lugar (zero duplicatas)
      const contentSig = buildContentSignature(candidate);
      const repairQueue = parsedFromFile ? repairPool.get(contentSig) : null;

      if (repairQueue && repairQueue.length > 0) {
        const existingId = repairQueue.shift();
        await prisma.activity.update({
          where: { id: existingId },
          data: { startedAt },
        });
        exactCountMap.set(exactKey, existingExactCount + 1);
        seenExactInFile.set(exactKey, seenCount + 1);
        updatedActivities += 1;
        continue;
      }

      // 3. Novo registro -> insere no banco
      await prisma.activity.create({
        data: {
          userId: req.userId,
          ...candidate,
        },
      });

      exactCountMap.set(exactKey, existingExactCount + 1);
      seenExactInFile.set(exactKey, seenCount + 1);
      importedActivities += 1;
      if (notesText) importedNotes += 1;
    }

    return res.json({
      ok: true,
      createdSubjects,
      createdContents,
      importedActivities,
      updatedActivities,
      importedNotes,
      skippedDuplicates,
      ignoredEmptyRows,
      parsedDatesCount,
      totalRowsRead: dataRows.length,
    });
  } catch (err) {
    console.error('[History Import Error]', err);
    return res.status(400).json({
      error: err?.message || 'Erro ao processar a planilha .xlsx.',
    });
  }
});

export default router;
