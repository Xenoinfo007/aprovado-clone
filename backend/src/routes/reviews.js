import express from 'express';
import { prisma } from '../server.js';

const router = express.Router();

const VALID_METHODS = new Set(['FLASHCARDS', 'QUESTOES', 'RESUMOS']);

function sanitizeMethod(raw) {
  const upper = String(raw || '').toUpperCase().trim();
  return VALID_METHODS.has(upper) ? upper : 'QUESTOES';
}

async function getReviewMethodsMap() {
  const map = new Map();
  try {
    const rows = await prisma.$queryRawUnsafe(`SELECT "reviewId", "method" FROM "ReviewMethod"`);
    if (Array.isArray(rows)) {
      rows.forEach((row) => {
        map.set(row.reviewId, sanitizeMethod(row.method));
      });
    }
  } catch {
    // Tabela ainda não criada em instâncias antigas
  }
  return map;
}

async function saveReviewMethod(reviewId, method) {
  const safeMethod = sanitizeMethod(method);
  await prisma.$executeRawUnsafe(
    `INSERT INTO "ReviewMethod" ("reviewId", "method") VALUES (?, ?)
     ON CONFLICT("reviewId") DO UPDATE SET "method" = excluded."method"`,
    reviewId,
    safeMethod
  );
  return safeMethod;
}

// GET /api/reviews
router.get('/', async (req, res) => {
  try {
    const [reviews, methodsMap] = await Promise.all([
      prisma.review.findMany({
        where: { userId: req.userId },
        include: {
          subject: true,
          content: true,
        },
        orderBy: { scheduledFor: 'asc' },
      }),
      getReviewMethodsMap(),
    ]);

    const enriched = reviews.map((r) => ({
      ...r,
      method: methodsMap.get(r.id) || 'QUESTOES',
    }));

    res.json(enriched);
  } catch (err) {
    console.error('[Reviews GET Error]', err);
    res.status(500).json({ error: 'Erro ao carregar revisões.' });
  }
});

// POST /api/reviews -> cria uma revisão ou ciclo espaçado (ex: [1, 7, 30]) com método escolhido
router.post('/', async (req, res) => {
  try {
    const {
      subjectId,
      contentId = null,
      scheduledFor,
      intervalDays = 1,
      intervals,
      method = 'QUESTOES',
    } = req.body || {};

    if (!subjectId) {
      return res.status(400).json({ error: 'Selecione uma matéria para agendar a revisão.' });
    }

    const safeMethod = sanitizeMethod(method);

    // Criação de múltiplas revisões espaçadas (ex.: 24h, 7d, 30d)
    if (Array.isArray(intervals) && intervals.length > 0) {
      const baseDate = scheduledFor ? new Date(scheduledFor) : new Date();
      const createdList = [];

      for (let idx = 0; idx < intervals.length; idx += 1) {
        const days = Math.max(1, Number(intervals[idx]) || 1);
        const dt = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);
        const created = await prisma.review.create({
          data: {
            userId: req.userId,
            subjectId,
            contentId: contentId || null,
            scheduledFor: dt,
            intervalDays: days,
            reviewNumber: idx + 1,
            status: 'PENDENTE',
          },
          include: { subject: true, content: true },
        });
        await saveReviewMethod(created.id, safeMethod);
        createdList.push({ ...created, method: safeMethod });
      }

      return res.status(201).json(createdList);
    }

    const targetDate = scheduledFor
      ? new Date(scheduledFor)
      : new Date(Date.now() + Math.max(1, Number(intervalDays) || 1) * 24 * 60 * 60 * 1000);

    const created = await prisma.review.create({
      data: {
        userId: req.userId,
        subjectId,
        contentId: contentId || null,
        scheduledFor: targetDate,
        intervalDays: Math.max(1, Number(intervalDays) || 1),
        reviewNumber: 1,
        status: 'PENDENTE',
      },
      include: { subject: true, content: true },
    });

    await saveReviewMethod(created.id, safeMethod);
    return res.status(201).json({ ...created, method: safeMethod });
  } catch (err) {
    console.error('[Reviews POST Error]', err);
    res.status(500).json({ error: 'Erro ao criar revisão.' });
  }
});

// PATCH /api/reviews/:id/complete -> marca revisão como concluída
router.patch('/:id/complete', async (req, res) => {
  try {
    const { id } = req.params;
    const { method } = req.body || {};

    const updated = await prisma.review.update({
      where: { id },
      data: {
        status: 'CONCLUIDA',
        completedAt: new Date(),
      },
      include: { subject: true, content: true },
    });

    let savedMethod = (await getReviewMethodsMap()).get(id) || 'QUESTOES';
    if (method) {
      savedMethod = await saveReviewMethod(id, method);
    }

    res.json({ ...updated, method: savedMethod });
  } catch (err) {
    console.error('[Reviews Complete Error]', err);
    res.status(500).json({ error: 'Erro ao concluir revisão.' });
  }
});

// PATCH & PUT /api/reviews/:id -> atualiza status, data ou método de revisão
async function handleUpdateReview(req, res) {
  try {
    const { id } = req.params;
    const { status, scheduledFor, intervalDays, method } = req.body || {};

    const data = {};
    if (status) {
      data.status = status;
      data.completedAt = status === 'CONCLUIDA' ? new Date() : null;
    }
    if (scheduledFor) data.scheduledFor = new Date(scheduledFor);
    if (intervalDays !== undefined) data.intervalDays = Math.max(1, Number(intervalDays) || 1);

    const updated =
      Object.keys(data).length > 0
        ? await prisma.review.update({
            where: { id },
            data,
            include: { subject: true, content: true },
          })
        : await prisma.review.findUnique({
            where: { id },
            include: { subject: true, content: true },
          });

    if (!updated) {
      return res.status(404).json({ error: 'Revisão não encontrada.' });
    }

    let savedMethod = (await getReviewMethodsMap()).get(id) || 'QUESTOES';
    if (method) {
      savedMethod = await saveReviewMethod(id, method);
    }

    res.json({ ...updated, method: savedMethod });
  } catch (err) {
    console.error('[Reviews Update Error]', err);
    res.status(500).json({ error: 'Erro ao atualizar revisão.' });
  }
}

router.patch('/:id', handleUpdateReview);
router.put('/:id', handleUpdateReview);

// DELETE /api/reviews/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.$executeRawUnsafe(`DELETE FROM "ReviewMethod" WHERE "reviewId" = ?`, id).catch(() => {});
    await prisma.review.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    console.error('[Reviews DELETE Error]', err);
    res.status(500).json({ error: 'Erro ao excluir revisão.' });
  }
});

export default router;
