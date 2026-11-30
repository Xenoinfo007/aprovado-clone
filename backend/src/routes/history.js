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
  if (
    norm.includes('video') ||
    norm.includes('youtube') ||
    norm.includes('gravad')
  ) {
    return { code: 'VIDEO', customLabel: null };
  }
  if (
    norm.includes('leitura') ||
    norm.includes('pdf') ||
    norm.includes('livro') ||
    norm.includes('apostila') ||
    norm.includes('lei seca') ||
    norm.includes('artigo') ||
    norm.includes('texto')
  ) {
    return {
      code: 'LEITURA',
      customLabel: norm.includes('lei seca') ? raw : null,
    };
  }
  if (
    norm.includes('quest') ||
    norm.includes('exerc') ||
    norm.includes('simulad') ||
    norm.includes('prova') ||
    norm.includes('banca')
  ) {
    return {
      code: 'QUESTOES',
      customLabel: norm.includes('simulad') ? raw : null,
    };
  }
  if (
    norm.includes('revis') ||
    norm.includes('flashcard') ||
    norm.includes('anki')
  ) {
    return {
      code: 'REVISAO',
      customLabel: norm.includes('flashcard') || norm.includes('anki') ? raw : null,
    };
  }
  if (
    norm.includes('resumo') ||
    norm.includes('mapa') ||
    norm.includes('esquema') ||
    norm.includes('fichamento') ||
    norm.includes('caderno')
  ) {
    return {
      code: 'RESUMO',
      customLabel: norm.includes('mapa') || norm.includes('esquema') ? raw : null,
    };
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

  // Preserva forma de estudo personalizada na anotação para não perder a informação
  return { code: 'LEITURA', customLabel: raw };
}

function excelSerialToDateParts(serial) {
  const wholeDays = Math.floor(serial);
  const fracDay = serial - wholeDays;
  const epochMs = Date.UTC(1899, 11, 30) + wholeDays * 86400 * 1000;
  const dt = new Date(epochMs);
  const totalSeconds = Math.round(fracDay * 86400);
  const hours = Math.floor(totalSeconds / 3600) % 24;
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
    hours,
    minutes,
    seconds,
    hasTime: fracDay > 0.0001,
  };
}

function parseTimeString(rawTime) {
  if (rawTime === null || rawTime === undefined || String(rawTime).trim() === '') {
    return null;
  }
  const str = String(rawTime).trim();

  // Fração decimal do Excel (ex: 0.38125 = 09:09)
  const num = Number(str.replace(',', '.'));
  if (!Number.isNaN(num) && num >= 0 && num < 1) {
    const totalSec = Math.round(num * 86400);
    return {
      hours: Math.floor(totalSec / 3600) % 24,
      minutes: Math.floor((totalSec % 3600) / 60),
      seconds: totalSec % 60,
    };
  }

  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(str);
  if (m) {
    return {
      hours: Math.min(23, Number(m[1]) || 0),
      minutes: Math.min(59, Number(m[2]) || 0),
      seconds: Math.min(59, Number(m[3]) || 0),
    };
  }
  return null;
}

function parseDateTime(rawDate, rawTime, fallbackOffsetSec = 0) {
  const timeOverride = parseTimeString(rawTime);
  const dateStr = String(rawDate ?? '').trim();

  let year;
  let month;
  let day;
  let hours = timeOverride ? timeOverride.hours : 9;
  let minutes = timeOverride ? timeOverride.minutes : 0;
  let seconds = timeOverride ? timeOverride.seconds : 0;

  if (dateStr) {
    // 1. Número serial do Excel (ex: 46352 ou 46352.66388)
    const numeric = Number(dateStr.replace(',', '.'));
    if (!Number.isNaN(numeric) && numeric > 20000 && numeric < 80000) {
      const parts = excelSerialToDateParts(numeric);
      year = parts.year;
      month = parts.month;
      day = parts.day;
      if (!timeOverride && parts.hasTime) {
        hours = parts.hours;
        minutes = parts.minutes;
        seconds = parts.seconds;
      }
    } else {
      // 2. Formato brasileiro DD/MM/YYYY [HH:mm[:ss]]
      const brMatch = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(
        dateStr
      );
      if (brMatch) {
        day = Number(brMatch[1]);
        month = Number(brMatch[2]);
        year = Number(brMatch[3]);
        if (year < 100) year += 2000;
        if (!timeOverride && brMatch[4] !== undefined) {
          hours = Number(brMatch[4]) || 0;
          minutes = Number(brMatch[5]) || 0;
          seconds = Number(brMatch[6]) || 0;
        }
      } else {
        // 3. Formato ISO YYYY-MM-DD[T| ]HH:mm[:ss]
        const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(
          dateStr
        );
        if (isoMatch) {
          year = Number(isoMatch[1]);
          month = Number(isoMatch[2]);
          day = Number(isoMatch[3]);
          if (!timeOverride && isoMatch[4] !== undefined) {
            hours = Number(isoMatch[4]) || 0;
            minutes = Number(isoMatch[5]) || 0;
            seconds = Number(isoMatch[6]) || 0;
          }
        } else {
          const parsed = new Date(dateStr);
          if (!Number.isNaN(parsed.getTime())) {
            return parsed;
          }
        }
      }
    }
  }

  if (year && month && day) {
    const dt = new Date(year, month - 1, day, hours, minutes, seconds);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  return new Date(Date.now() - fallbackOffsetSec * 1000);
}

function parseDurationSeconds(rawDuration, rawSecondsCol) {
  const explicitSec = Number(String(rawSecondsCol ?? '').replace(',', '.').trim());
  if (Number.isFinite(explicitSec) && explicitSec > 0) {
    return Math.round(explicitSec);
  }

  const str = String(rawDuration ?? '').trim();
  if (!str) return 0;

  // Formato HH:MM:SS ou HH:MM
  const colonMatch = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(str);
  if (colonMatch) {
    const h = Number(colonMatch[1]) || 0;
    const m = Number(colonMatch[2]) || 0;
    const s = Number(colonMatch[3]) || 0;
    return h * 3600 + m * 60 + s;
  }

  // Formato textual: "1h 2m 25s", "2h 1s", "58m 11s", "1h30", "45 min"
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

  // Caso "1h30" (sem o "m")
  if (hMatch && !mMatch) {
    const compactHm = /(\d+)h(\d{1,2})\b/i.exec(str);
    if (compactHm) {
      total = Number(compactHm[1]) * 3600 + Number(compactHm[2]) * 60;
      matched = true;
    }
  }

  if (matched) return Math.max(0, total);

  // Número puro ou fração de dia do Excel
  const num = Number(str.replace(',', '.'));
  if (Number.isFinite(num) && num > 0) {
    if (num < 1) {
      return Math.round(num * 86400);
    }
    if (norm.includes('seg')) return Math.round(num);
    // Assume minutos quando é um número inteiro pequeno (ex: 45, 60, 90)
    return num <= 300 ? Math.round(num * 60) : Math.round(num);
  }

  return 0;
}

function detectColumns(rows) {
  const aliases = {
    subject: ['materia', 'materias', 'disciplina', 'disciplinas', 'subject', 'curso'],
    content: ['conteudo', 'conteudos', 'assunto', 'topico', 'topicos', 'content', 'tema', 'subtema'],
    date: ['data', 'dia', 'date', 'data inicio', 'data de inicio', 'startedat'],
    time: ['horario', 'hora', 'horario inicio', 'hora inicio', 'horario de inicio', 'hora de inicio', 'inicio', 'time'],
    duration: ['duracao', 'tempo', 'tempo estudado', 'tempo de estudo', 'duration', 'horas', 'carga horaria'],
    durationSeconds: ['duracao segundos', 'segundos', 'durationseconds', 'tempo segundos'],
    studyType: ['forma de estudo', 'formas de estudo', 'tipo de estudo', 'tipo de estudos', 'tipo', 'modalidade', 'metodo', 'categoria', 'studytype'],
    exercisesTotal: ['questoes feitas', 'questoes', 'exercicios feitos', 'exercicios', 'quantidade', 'total de questoes', 'total de exercicios', 'exercisestotal', 'qtd questoes'],
    exercisesCorrect: ['acertos', 'questoes certas', 'exercicios certos', 'corretas', 'exercisescorrect'],
    notes: ['anotacoes', 'anotacao', 'observacoes', 'observacao', 'notas', 'nota', 'descricao', 'comentarios', 'comentario', 'notes'],
  };

  const maxScan = Math.min(rows.length, 10);
  let best = null;

  for (let r = 0; r < maxScan; r += 1) {
    const row = rows[r];
    const map = {};
    let score = 0;

    row.forEach((cell, colIdx) => {
      const norm = normalizeText(cell);
      if (!norm) return;

      for (const [field, list] of Object.entries(aliases)) {
        if (map[field] !== undefined) continue;
        if (list.includes(norm)) {
          map[field] = colIdx;
          score += field === 'subject' ? 4 : 2;
          break;
        }
      }
    });

    // Segunda passagem por correspondência parcial para cabeçalhos compostos
    row.forEach((cell, colIdx) => {
      const norm = normalizeText(cell);
      if (!norm) return;
      if (map.subject === undefined && (norm.includes('materi') || norm.includes('disciplin'))) {
        map.subject = colIdx;
        score += 3;
      } else if (map.content === undefined && (norm.includes('conteud') || norm.includes('assunt') || norm.includes('topic'))) {
        map.content = colIdx;
        score += 1;
      } else if (map.notes === undefined && (norm.includes('anotac') || norm.includes('observac') || norm.includes('coment'))) {
        map.notes = colIdx;
        score += 1;
      } else if (map.studyType === undefined && (norm.includes('forma') || norm.includes('tipo') || norm.includes('modalid'))) {
        map.studyType = colIdx;
        score += 1;
      } else if (map.durationSeconds === undefined && norm.includes('segund')) {
        map.durationSeconds = colIdx;
        score += 1;
      } else if (map.duration === undefined && (norm.includes('durac') || norm.includes('tempo'))) {
        map.duration = colIdx;
        score += 1;
      } else if (map.date === undefined && norm.includes('data')) {
        map.date = colIdx;
        score += 1;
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

    if (map.subject !== undefined && (!best || score > best.score)) {
      best = { headerRowIndex: r, map, score };
    }
  }

  return best;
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
      const match = detectColumns(sheet.rows);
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

    // Carrega matérias, conteúdos e atividades existentes para evitar duplicações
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

    const existingActivities = await prisma.activity.findMany({
      where: { userId: req.userId },
      select: {
        subjectId: true,
        startedAt: true,
        durationSeconds: true,
        studyType: true,
        notes: true,
      },
    });

    const existingKeys = new Set(
      existingActivities.map((a) => {
        const minBucket = Math.floor(new Date(a.startedAt).getTime() / 60000);
        return `${a.subjectId}|${minBucket}|${a.durationSeconds}|${a.studyType}|${String(
          a.notes || ''
        ).trim()}`;
      })
    );

    let colorIndex = existingSubjects.length;
    let createdSubjects = 0;
    let createdContents = 0;
    let importedActivities = 0;
    let importedNotes = 0;
    let skippedDuplicates = 0;
    let ignoredEmptyRows = 0;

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
      const startedAt = parseDateTime(rawDate, rawTime, dataRows.length - i);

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

      const minBucket = Math.floor(startedAt.getTime() / 60000);
      const dedupKey = `${subject.id}|${minBucket}|${durationSeconds}|${studyType}|${notesText}`;

      if (existingKeys.has(dedupKey)) {
        skippedDuplicates += 1;
        continue;
      }

      await prisma.activity.create({
        data: {
          userId: req.userId,
          subjectId: subject.id,
          contentId,
          startedAt,
          durationSeconds,
          studyType,
          exercisesTotal,
          exercisesCorrect,
          notes: notesText || null,
        },
      });

      existingKeys.add(dedupKey);
      importedActivities += 1;
      if (notesText) importedNotes += 1;
    }

    return res.json({
      ok: true,
      createdSubjects,
      createdContents,
      importedActivities,
      importedNotes,
      skippedDuplicates,
      ignoredEmptyRows,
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
