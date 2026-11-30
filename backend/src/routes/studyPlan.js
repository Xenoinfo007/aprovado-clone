import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { prisma } from '../server.js';

const router = express.Router();

function getSchedulesStorageDir() {
  const dbUrl = process.env.DATABASE_URL || '';
  let baseDir = path.join(process.cwd(), 'prisma');
  if (dbUrl.startsWith('file:')) {
    const rawPath = dbUrl.replace(/^file:/, '');
    baseDir = path.dirname(rawPath);
  }
  const dir = path.join(baseDir, 'schedules');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getWeekBounds(referenceDateStr) {
  const ref = referenceDateStr ? new Date(`${referenceDateStr}T12:00:00`) : new Date();
  const base = Number.isNaN(ref.getTime()) ? new Date() : ref;
  const day = base.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;

  const weekStart = new Date(base);
  weekStart.setDate(base.getDate() + diffToMonday);
  weekStart.setHours(0, 0, 0, 0);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);

  return { weekStart, weekEnd };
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
      startedAt: { gte: weekStart, lte: weekEnd },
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
  }

  return {
    id: plan?.id || null,
    weekStart: (plan?.weekStart || weekStart).toISOString(),
    weekEnd: (plan?.weekEnd || weekEnd).toISOString(),
    items,
  };
}

// =====================================================================
// ROTAS DE CRONOGRAMA VISUAL (PDF / IMAGEM EXIBIDO DIRETAMENTE NA ABA)
// =====================================================================

// GET /api/study-plan/pdfs -> lista cronogramas PDF/Imagem salvos
router.get('/pdfs', async (req, res) => {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT "id", "title", "filename", "mimeType", "sizeBytes", "createdAt"
       FROM "SchedulePdf"
       WHERE "userId" = ?
       ORDER BY "createdAt" DESC`,
      req.userId
    );
    res.json(Array.isArray(rows) ? rows : []);
  } catch (err) {
    console.error('[SchedulePdf GET Error]', err);
    res.status(500).json({ error: 'Erro ao listar cronogramas salvos.' });
  }
});

// POST /api/study-plan/pdfs -> salva PDF ou imagem localmente para exibição visual direta
router.post('/pdfs', async (req, res) => {
  try {
    const { title = '', filename = '', fileBase64 = '' } = req.body || {};
    const lowerName = String(filename).toLowerCase();

    let mimeType = 'application/pdf';
    let ext = '.pdf';
    if (lowerName.endsWith('.pdf')) {
      mimeType = 'application/pdf';
      ext = '.pdf';
    } else if (lowerName.endsWith('.png')) {
      mimeType = 'image/png';
      ext = '.png';
    } else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
      mimeType = 'image/jpeg';
      ext = '.jpg';
    } else if (lowerName.endsWith('.webp')) {
      mimeType = 'image/webp';
      ext = '.webp';
    } else {
      return res.status(400).json({
        error: 'Envie um arquivo .PDF (ou imagem .PNG/.JPG) do seu cronograma.',
      });
    }

    if (!fileBase64 || typeof fileBase64 !== 'string') {
      return res.status(400).json({ error: 'Arquivo não recebido.' });
    }

    const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',').pop() : fileBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length < 32) {
      return res.status(400).json({ error: 'Arquivo vazio ou corrompido.' });
    }

    if (ext === '.pdf' && !buffer.subarray(0, 1024).toString('latin1').includes('%PDF-')) {
      return res.status(400).json({ error: 'O arquivo enviado não é um PDF válido.' });
    }

    const id = `pdf-${crypto.randomBytes(8).toString('hex')}`;
    const storageDir = getSchedulesStorageDir();
    const diskPath = path.join(storageDir, `${id}${ext}`);
    fs.writeFileSync(diskPath, buffer);

    const displayTitle =
      String(title).trim() ||
      path.basename(filename, path.extname(filename)) ||
      'Meu Cronograma';

    await prisma.$executeRawUnsafe(
      `INSERT INTO "SchedulePdf" ("id", "userId", "title", "filename", "mimeType", "filePath", "sizeBytes", "createdAt")
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      id,
      req.userId,
      displayTitle,
      filename,
      mimeType,
      diskPath,
      buffer.length
    );

    res.status(201).json({
      id,
      title: displayTitle,
      filename,
      mimeType,
      sizeBytes: buffer.length,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[SchedulePdf POST Error]', err);
    res.status(500).json({ error: 'Erro ao salvar o arquivo do cronograma.' });
  }
});

// GET /api/study-plan/pdfs/:id/file -> entrega o PDF/imagem inline para visualização direta na tela
router.get('/pdfs/:id/file', async (req, res) => {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "SchedulePdf" WHERE "id" = ?`,
      req.params.id
    );
    const doc = rows?.[0];
    if (!doc || !doc.filePath || !fs.existsSync(doc.filePath)) {
      return res.status(404).json({ error: 'Arquivo do cronograma não encontrado.' });
    }

    res.setHeader('Content-Type', doc.mimeType || 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(doc.filename || 'cronograma.pdf')}"`
    );
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(path.resolve(doc.filePath));
  } catch (err) {
    console.error('[SchedulePdf File Error]', err);
    return res.status(500).json({ error: 'Erro ao abrir arquivo do cronograma.' });
  }
});

// DELETE /api/study-plan/pdfs/:id -> remove o PDF salvo
router.delete('/pdfs/:id', async (req, res) => {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT "filePath" FROM "SchedulePdf" WHERE "id" = ?`,
      req.params.id
    );
    const filePath = rows?.[0]?.filePath;
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    await prisma.$executeRawUnsafe(`DELETE FROM "SchedulePdf" WHERE "id" = ?`, req.params.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('[SchedulePdf DELETE Error]', err);
    res.status(500).json({ error: 'Erro ao excluir cronograma.' });
  }
});

// =====================================================================
// ROTAS DE METAS SEMANAIS
// =====================================================================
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

router.post('/', async (req, res) => {
  try {
    const { weekDate, items = [] } = req.body || {};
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
        data: { userId: req.userId, weekStart, weekEnd },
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

    const payload = await loadPlanPayload(req.userId, weekStart, weekEnd);
    res.json(payload);
  } catch (err) {
    console.error('[StudyPlan POST Error]', err);
    res.status(500).json({ error: 'Erro ao salvar planejamento semanal.' });
  }
});

export default router;
