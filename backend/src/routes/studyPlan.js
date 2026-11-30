import express from 'express';
import { prisma } from '../server.js';

const router = express.Router();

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
