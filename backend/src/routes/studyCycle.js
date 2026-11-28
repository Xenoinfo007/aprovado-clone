import { Router } from 'express';
import { prisma } from '../server.js';

const router = Router();

async function getOrCreateActiveCycle(userId) {
  let cycle = await prisma.studyCycle.findFirst({
    where: { userId, active: true },
    include: {
      items: {
        include: { subject: true },
        orderBy: { orderIndex: 'asc' },
      },
    },
  });

  if (!cycle) {
    // Inicia o primeiro ciclo a partir do começo de hoje para já aproveitar atividades do dia
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    cycle = await prisma.studyCycle.create({
      data: {
        userId,
        title: 'Ciclo Principal',
        createdAt: startOfToday,
      },
      include: {
        items: {
          include: { subject: true },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });
  }

  return cycle;
}

// Obter ciclo ativo com progresso calculado automaticamente pelas atividades
router.get('/', async (req, res) => {
  try {
    const cycle = await getOrCreateActiveCycle(req.userId);

    // Soma o tempo estudado por matéria desde o início do ciclo atual
    const recentActivities = await prisma.activity.findMany({
      where: {
        userId: req.userId,
        createdAt: { gte: cycle.createdAt },
      },
      orderBy: { startedAt: 'asc' },
    });

    const poolBySubject = {};
    recentActivities.forEach((act) => {
      poolBySubject[act.subjectId] =
        (poolBySubject[act.subjectId] || 0) + (act.durationSeconds || 0);
    });

    // Distribui o tempo estudado na ordem das etapas do ciclo
    const enrichedItems = cycle.items.map((item) => {
      const available = poolBySubject[item.subjectId] || 0;
      const needed = Math.max(0, item.targetSeconds - item.studiedSeconds);
      const applied = Math.min(available, needed);

      poolBySubject[item.subjectId] = Math.max(0, available - applied);

      return {
        ...item,
        studiedSeconds: item.studiedSeconds + applied,
      };
    });

    res.json({
      ...cycle,
      items: enrichedItems,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao carregar ciclo de estudos' });
  }
});

// Adicionar etapa ao ciclo
router.post('/items', async (req, res) => {
  try {
    const { subjectId, targetSeconds } = req.body;
    if (!subjectId || !targetSeconds) {
      return res.status(400).json({ error: 'Matéria e duração são obrigatórias' });
    }

    const cycle = await getOrCreateActiveCycle(req.userId);
    const nextOrder =
      cycle.items.length > 0
        ? Math.max(...cycle.items.map((i) => i.orderIndex)) + 1
        : 0;

    const item = await prisma.studyCycleItem.create({
      data: {
        cycleId: cycle.id,
        subjectId,
        targetSeconds: Number(targetSeconds),
        orderIndex: nextOrder,
      },
      include: { subject: true },
    });

    res.status(201).json(item);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao adicionar etapa ao ciclo' });
  }
});

// Remover etapa do ciclo
router.delete('/items/:itemId', async (req, res) => {
  try {
    const { itemId } = req.params;
    await prisma.studyCycleItem.delete({ where: { id: itemId } });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao remover etapa' });
  }
});

// Concluir ciclo atual e reiniciar contagem para o próximo
router.post('/complete', async (req, res) => {
  try {
    const cycle = await getOrCreateActiveCycle(req.userId);

    await prisma.studyCycleItem.updateMany({
      where: { cycleId: cycle.id },
      data: { studiedSeconds: 0 },
    });

    const updated = await prisma.studyCycle.update({
      where: { id: cycle.id },
      data: {
        completedCount: { increment: 1 },
        createdAt: new Date(),
      },
      include: {
        items: {
          include: { subject: true },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });

    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao concluir ciclo' });
  }
});

export default router;