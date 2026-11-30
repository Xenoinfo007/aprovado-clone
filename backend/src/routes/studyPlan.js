import express from 'express';
import crypto from 'crypto';
import { prisma } from '../server.js';
import {
  extractTextFromPdfBuffer,
  parseScheduleTextToWeeklyPlan,
} from '../utils/pdfTextExtractor.js';
import { parseXlsxBuffer } from '../utils/xlsxHelper.js';

const router = express.Router();

const AUTO_COLORS = [
  '#5252D4',
  '#CC2947',
  '#10B981',
  '#F59E0B',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#EA580C',
  '#14B8A6',
];

function getWeekBounds(referenceDateStr) {
  const ref = referenceDateStr ? new Date(`${referenceDateStr}T12:00:00`) : new Date();
  const base = Number.isNaN(ref.getTime()) ? new Date() : ref;
  const day = base.getDay(); // 0=Dom, 1=Seg...
  const diffToMonday = day === 0 ? -6 : 1 - day;

  const weekStart = new Date(base);
  weekStart.setDate(base.getDate() + diffToMonday);
  weekStart.setHours(0, 0, 0, 0);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);

  return { weekStart, weekEnd };
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function loadPlanPayload(userId, weekStart, weekEnd) {
  const plan = await prisma.studyPlan.findFirst({
    where: {
      userId,
      weekStart: {
        gte: new Date(weekStart.getTime() - 12 * 3600 * 1000),
        lte: new Date(weekStart.getTime() + 12 * 3600 * 1000),
      },
    },
  });

  const subjects = await prisma.subject.findMany({
    where: { userId },
    orderBy: { name: 'asc' },
  });
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const weekActivities = await prisma.activity.findMany({
    where: {
      userId,
      startedAt: {
        gte: weekStart,
        lte: weekEnd,
      },
    },
    select: { subjectId: true, durationSeconds: true },
  });

  const studiedBySubject = new Map();
  weekActivities.forEach((a) => {
    studiedBySubject.set(
      a.subjectId,
      (studiedBySubject.get(a.subjectId) || 0) + (a.durationSeconds || 0)
    );
  });

  let items = [];
  let dailySlots = [];

  if (plan) {
    const rawItems = await prisma.studyPlanItem.findMany({
      where: { planId: plan.id },
    });

    items = rawItems
      .map((it) => ({
        id: it.id,
        planId: it.planId,
        subjectId: it.subjectId,
        targetSeconds: it.targetSeconds,
        studiedSeconds: studiedBySubject.get(it.subjectId) || 0,
        subject: subjectMap.get(it.subjectId) || null,
      }))
      .filter((it) => it.subject !== null);

    try {
      const slotRows = await prisma.$queryRawUnsafe(
        `SELECT * FROM "StudyPlanDaySlot" WHERE "planId" = ? ORDER BY "dayOfWeek" ASC, "orderIndex" ASC`,
        plan.id
      );
      dailySlots = slotRows.map((s) => ({
        id: s.id,
        planId: s.planId,
        dayOfWeek: Number(s.dayOfWeek),
        subjectId: s.subjectId,
        subject: subjectMap.get(s.subjectId) || null,
        durationSeconds: Number(s.durationSeconds || 0),
        topic: s.topic || '',
      }));
    } catch {
      dailySlots = [];
    }
  }

  return {
    id: plan?.id || null,
    weekStart: (plan?.weekStart || weekStart).toISOString(),
    weekEnd: (plan?.weekEnd || weekEnd).toISOString(),
    items,
    dailySlots,
  };
}

// GET /api/study-plan?weekDate=YYYY-MM-DD
router.get('/', async (req, res) => {
  try {
    const { weekDate } = req.query;
    const { weekStart, weekEnd } = getWeekBounds(weekDate ? String(weekDate) : null);
    const payload = await loadPlanPayload(req.userId, weekStart, weekEnd);
    res.json(payload);
  } catch (err) {
    console.error('[StudyPlan GET Error]', err);
    res.status(500).json({ error: 'Erro ao carregar planejamento semanal.' });
  }
});

// POST /api/study-plan -> salva ou atualiza as metas semanais da semana selecionada
router.post('/', async (req, res) => {
  try {
    const { weekDate, items = [], dailySlots = null } = req.body || {};
    const { weekStart, weekEnd } = getWeekBounds(weekDate ? String(weekDate) : null);

    let plan = await prisma.studyPlan.findFirst({
      where: {
        userId: req.userId,
        weekStart: {
          gte: new Date(weekStart.getTime() - 12 * 3600 * 1000),
          lte: new Date(weekStart.getTime() + 12 * 3600 * 1000),
        },
      },
    });

    if (!plan) {
      plan = await prisma.studyPlan.create({
        data: {
          userId: req.userId,
          weekStart,
          weekEnd,
        },
      });
    }

    await prisma.studyPlanItem.deleteMany({ where: { planId: plan.id } });

    const validItems = Array.isArray(items)
      ? items.filter((it) => it.subjectId && Number(it.targetSeconds) > 0)
      : [];

    for (const it of validItems) {
      await prisma.studyPlanItem.create({
        data: {
          planId: plan.id,
          subjectId: it.subjectId,
          targetSeconds: Math.round(Number(it.targetSeconds)),
        },
      });
    }

    if (Array.isArray(dailySlots)) {
      await prisma.$executeRawUnsafe(
        `DELETE FROM "StudyPlanDaySlot" WHERE "planId" = ?`,
        plan.id
      );
      for (let i = 0; i < dailySlots.length; i += 1) {
        const slot = dailySlots[i];
        if (!slot.subjectId) continue;
        await prisma.$executeRawUnsafe(
          `INSERT INTO "StudyPlanDaySlot" ("id", "planId", "dayOfWeek", "subjectId", "durationSeconds", "topic", "orderIndex")
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          `slot-${crypto.randomBytes(6).toString('hex')}`,
          plan.id,
          Number(slot.dayOfWeek) || 1,
          slot.subjectId,
          Math.max(900, Math.round(Number(slot.durationSeconds) || 3600)),
          String(slot.topic || '').slice(0, 160),
          i
        );
      }
    }

    const payload = await loadPlanPayload(req.userId, weekStart, weekEnd);
    res.json(payload);
  } catch (err) {
    console.error('[StudyPlan POST Error]', err);
    res.status(500).json({ error: 'Erro ao salvar planejamento semanal.' });
  }
});

// POST /api/study-plan/import-pdf -> lê cronograma em PDF (ou texto colado) e gera pré-visualização automática
router.post('/import-pdf', async (req, res) => {
  try {
    const { filename = '', fileBase64 = '', rawText = '' } = req.body || {};

    let extractedText = String(rawText || '').trim();

    if (!extractedText) {
      const lowerName = String(filename).toLowerCase();
      if (!fileBase64 || typeof fileBase64 !== 'string') {
        return res.status(400).json({ error: 'Arquivo do cronograma não recebido.' });
      }

      const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',').pop() : fileBase64;
      const fileBuffer = Buffer.from(cleanBase64, 'base64');

      if (lowerName.endsWith('.pdf')) {
        extractedText = await extractTextFromPdfBuffer(fileBuffer);
      } else if (lowerName.endsWith('.xlsx')) {
        const sheets = parseXlsxBuffer(fileBuffer);
        const lines = [];
        for (const sh of sheets) {
          for (const row of sh.rows || []) {
            const joined = row.map((c) => String(c || '').trim()).filter(Boolean).join(' - ');
            if (joined) lines.push(joined);
          }
        }
        extractedText = lines.join('\n');
      } else if (lowerName.endsWith('.txt') || lowerName.endsWith('.csv')) {
        extractedText = fileBuffer.toString('utf8');
      } else {
        return res.status(400).json({
          error: 'Envie um arquivo .pdf, .xlsx ou .txt (ou cole o texto do cronograma).',
        });
      }
    }

    const existingSubjects = await prisma.subject.findMany({
      where: { userId: req.userId },
      orderBy: { name: 'asc' },
    });

    const parsed = parseScheduleTextToWeeklyPlan(extractedText, existingSubjects);

    let warning = null;
    const letterCount = (extractedText.match(/[a-zA-ZÀ-ÿ]/g) || []).length;
    if (!extractedText || extractedText.length < 20 || letterCount < 10) {
      warning =
        'Este PDF parece ser escaneado como imagem ou usar codificação protegida (sem texto legível). Você pode copiar/colar o texto do cronograma no campo abaixo ou adicionar as matérias diretamente na lista abaixo.';
    } else if (parsed.weeklyItems.length === 0) {
      warning =
        'Texto lido com sucesso, mas não reconhecemos automaticamente os nomes das matérias. Ajuste o texto abaixo (ex.: "Segunda: Direito Penal - 2h") e clique em Reanalisar, ou clique em "+ Adicionar linha".';
    }

    res.json({
      ok: true,
      extractedChars: extractedText.length,
      warning,
      ...parsed,
    });
  } catch (err) {
    console.error('[StudyPlan Import PDF Error]', err);
    res.status(400).json({
      error: err?.message || 'Erro ao ler o cronograma em PDF.',
    });
  }
});

// POST /api/study-plan/apply-import -> cria matérias novas (se necessário) e aplica ao Planejamento Semanal
router.post('/apply-import', async (req, res) => {
  try {
    const { weekDate, weeklyItems = [], dailySchedule = [] } = req.body || {};
    if (!Array.isArray(weeklyItems) || weeklyItems.length === 0) {
      return res.status(400).json({ error: 'Adicione ao menos uma matéria antes de aplicar.' });
    }

    const { weekStart, weekEnd } = getWeekBounds(weekDate ? String(weekDate) : null);

    const existingSubjects = await prisma.subject.findMany({
      where: { userId: req.userId },
    });
    const subjectByNorm = new Map(existingSubjects.map((s) => [normalizeText(s.name), s]));
    const subjectById = new Map(existingSubjects.map((s) => [s.id, s]));

    let colorIdx = existingSubjects.length;
    let createdSubjects = 0;

    async function resolveOrCreateSubject(name, preferredId = null) {
      if (preferredId && subjectById.has(preferredId)) {
        return subjectById.get(preferredId);
      }
      const cleanName = String(name || '').trim();
      if (!cleanName) return null;

      const norm = normalizeText(cleanName);
      if (subjectByNorm.has(norm)) return subjectByNorm.get(norm);

      const created = await prisma.subject.create({
        data: {
          userId: req.userId,
          name: cleanName,
          color: AUTO_COLORS[colorIdx % AUTO_COLORS.length],
        },
      });
      colorIdx += 1;
      createdSubjects += 1;
      subjectByNorm.set(norm, created);
      subjectById.set(created.id, created);
      return created;
    }

    let plan = await prisma.studyPlan.findFirst({
      where: {
        userId: req.userId,
        weekStart: {
          gte: new Date(weekStart.getTime() - 12 * 3600 * 1000),
          lte: new Date(weekStart.getTime() + 12 * 3600 * 1000),
        },
      },
    });

    if (!plan) {
      plan = await prisma.studyPlan.create({
        data: {
          userId: req.userId,
          weekStart,
          weekEnd,
        },
      });
    }

    // Agrega por subjectId caso duas linhas apontem para a mesma matéria
    const targetBySubjectId = new Map();
    for (const item of weeklyItems) {
      const sub = await resolveOrCreateSubject(item.subjectName, item.matchedSubjectId);
      if (!sub) continue;
      const secs = Math.max(900, Math.round(Number(item.targetSeconds) || 3600));
      targetBySubjectId.set(sub.id, (targetBySubjectId.get(sub.id) || 0) + secs);
    }

    await prisma.studyPlanItem.deleteMany({ where: { planId: plan.id } });
    for (const [subjectId, targetSeconds] of targetBySubjectId.entries()) {
      await prisma.studyPlanItem.create({
        data: {
          planId: plan.id,
          subjectId,
          targetSeconds,
        },
      });
    }

    // Salva a grade diária (Segunda a Domingo)
    await prisma.$executeRawUnsafe(
      `DELETE FROM "StudyPlanDaySlot" WHERE "planId" = ?`,
      plan.id
    );

    if (Array.isArray(dailySchedule)) {
      for (let i = 0; i < dailySchedule.length; i += 1) {
        const slot = dailySchedule[i];
        const sub = await resolveOrCreateSubject(slot.subjectName, slot.matchedSubjectId);
        if (!sub) continue;
        await prisma.$executeRawUnsafe(
          `INSERT INTO "StudyPlanDaySlot" ("id", "planId", "dayOfWeek", "subjectId", "durationSeconds", "topic", "orderIndex")
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          `slot-${crypto.randomBytes(6).toString('hex')}`,
          plan.id,
          Number(slot.dayOfWeek ?? 1),
          sub.id,
          Math.max(900, Math.round(Number(slot.durationSeconds) || 3600)),
          String(slot.topic || '').slice(0, 160),
          i
        );
      }
    }

    const payload = await loadPlanPayload(req.userId, weekStart, weekEnd);
    res.json({
      ok: true,
      createdSubjects,
      plan: payload,
    });
  } catch (err) {
    console.error('[StudyPlan Apply Import Error]', err);
    res.status(500).json({ error: 'Erro ao aplicar o cronograma ao planejamento semanal.' });
  }
});

export default router;
