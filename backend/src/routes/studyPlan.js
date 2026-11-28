import { Router } from 'express';
import { prisma } from '../server.js';

const router = Router();

function getCurrentWeekBounds() {
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - now.getDay()); // Domingo
  weekStart.setHours(0, 0, 0, 0);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6); // Sábado
  weekEnd.setHours(23, 59, 59, 999);

  return { weekStart, weekEnd };
}

async function getOrCreateCurrentPlan(userId) {
  const { weekStart, weekEnd } = getCurrentWeekBounds();

  let plan = await prisma.studyPlan.findFirst({
    where: {
      userId,
      weekStart: { gte: weekStart },
      weekEnd: { lte: weekEnd },
    },
    include: {
      items: {
        include: { subject: true },
      },
    },
  });

  if (!plan) {
    plan = await prisma.studyPlan.create({
      data: {
        userId,
        weekStart,
        weekEnd,
      },
      include: {
        items: {
          include: { subject: true },
        },
      },
    });
  }

  return plan;
}

// Obter planejamento da semana atual
router.get('/', async (req, res) => {
  try {
    const plan = await getOrCreateCurrentPlan(req.userId);
    res.json(plan);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao buscar planejamento semanal' });
  }
});

// Adicionar ou atualizar meta semanal de uma matéria
router.post('/items', async (req, res) => {
  try {
    const { subjectId, targetSeconds } = req.body;
    if (!subjectId || !targetSeconds) {
      return res.status(400).json({ error: 'Matéria e meta de tempo são obrigatórias' });
    }

    const plan = await getOrCreateCurrentPlan(req.userId);

    const existingItem = await prisma.studyPlanItem.findFirst({
      where: { planId: plan.id, subjectId },
    });

    let item;
    if (existingItem) {
      item = await prisma.studyPlanItem.update({
        where: { id: existingItem.id },
        data: { targetSeconds: Number(targetSeconds) },
        include: { subject: true },
      });
    } else {
      item = await prisma.studyPlanItem.create({
        data: {
          planId: plan.id,
          subjectId,
          targetSeconds: Number(targetSeconds),
        },
        include: { subject: true },
      });
    }

    res.status(201).json(item);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao salvar meta semanal' });
  }
});

// Remover meta do planejamento
router.delete('/items/:itemId', async (req, res) => {
  try {
    const { itemId } = req.params;
    await prisma.studyPlanItem.delete({ where: { id: itemId } });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao remover meta' });
  }
});

export default router;