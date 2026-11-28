import { Router } from 'express';
import { prisma } from '../server.js';

const router = Router();
const INTERVALS = [1, 7, 30, 60, 90, 120];

// Listar revisões do usuário
router.get('/', async (req, res) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { userId: req.userId },
      include: {
        subject: true,
        content: true,
      },
      orderBy: { scheduledFor: 'asc' },
    });

    // Atualiza revisões agendadas cuja data já chegou para PENDENTE
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const normalized = reviews.map((rev) => {
      if (rev.status === 'AGENDADA' && new Date(rev.scheduledFor) <= endOfToday) {
        return { ...rev, status: 'PENDENTE' };
      }
      return rev;
    });

    res.json(normalized);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao listar revisões' });
  }
});

// Criar nova revisão
router.post('/', async (req, res) => {
  try {
    const { subjectId, contentId, intervalDays = 1, scheduledFor } = req.body;
    if (!subjectId) {
      return res.status(400).json({ error: 'Matéria é obrigatória' });
    }

    const days = Number(intervalDays) || 1;
    const targetDate = scheduledFor ? new Date(scheduledFor) : new Date();

    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const status = targetDate > endOfToday ? 'AGENDADA' : 'PENDENTE';

    const review = await prisma.review.create({
      data: {
        userId: req.userId,
        subjectId,
        contentId: contentId || null,
        intervalDays: days,
        scheduledFor: targetDate,
        reviewNumber: Math.max(1, INTERVALS.indexOf(days) + 1),
        status,
      },
      include: {
        subject: true,
        content: true,
      },
    });

    res.status(201).json(review);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao criar revisão' });
  }
});

// Concluir revisão (e agendar automaticamente a próxima repetição espaçada)
router.patch('/:id/complete', async (req, res) => {
  try {
    const { id } = req.params;
    const { scheduleNext = true } = req.body || {};

    const existing = await prisma.review.findFirst({
      where: { id, userId: req.userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Revisão não encontrada' });
    }

    const completed = await prisma.review.update({
      where: { id },
      data: {
        status: 'CONCLUIDA',
        completedAt: new Date(),
      },
      include: { subject: true, content: true },
    });

    let nextReview = null;
    if (scheduleNext) {
      const currentIdx = INTERVALS.indexOf(existing.intervalDays);
      if (currentIdx !== -1 && currentIdx < INTERVALS.length - 1) {
        const nextDays = INTERVALS[currentIdx + 1];
        const nextDate = new Date();
        nextDate.setDate(nextDate.getDate() + nextDays);

        nextReview = await prisma.review.create({
          data: {
            userId: req.userId,
            subjectId: existing.subjectId,
            contentId: existing.contentId,
            intervalDays: nextDays,
            reviewNumber: currentIdx + 2,
            scheduledFor: nextDate,
            status: 'AGENDADA',
          },
          include: { subject: true, content: true },
        });
      }
    }

    res.json({ completed, nextReview });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao concluir revisão' });
  }
});

// Excluir revisão
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.review.findFirst({
      where: { id, userId: req.userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Revisão não encontrada' });
    }

    await prisma.review.delete({ where: { id } });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao excluir revisão' });
  }
});

export default router;