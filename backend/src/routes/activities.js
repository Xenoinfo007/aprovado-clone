import { Router } from 'express';
import { prisma } from '../server.js';

const router = Router();

// Listar atividades (aceita filtros ?startDate=&endDate=&subjectId=)
router.get('/', async (req, res) => {
  const { startDate, endDate, subjectId } = req.query;

  const where = { userId: req.userId };
  if (subjectId) where.subjectId = subjectId;
  if (startDate || endDate) {
    where.startedAt = {};
    if (startDate) where.startedAt.gte = new Date(startDate);
    if (endDate) where.startedAt.lte = new Date(endDate);
  }

  const activities = await prisma.activity.findMany({
    where,
    include: { subject: true, content: true },
    orderBy: { startedAt: 'desc' },
  });

  res.json(activities);
});

// Criar atividade
router.post('/', async (req, res) => {
  const {
    subjectId,
    contentId,
    startedAt,
    durationSeconds,
    exercisesTotal,
    exercisesCorrect,
    studyType,
    notes,
  } = req.body;

  const activity = await prisma.activity.create({
    data: {
      userId: req.userId,
      subjectId,
      contentId: contentId || null,
      startedAt: new Date(startedAt),
      durationSeconds: Number(durationSeconds) || 0,
      exercisesTotal: Number(exercisesTotal) || 0,
      exercisesCorrect: Number(exercisesCorrect) || 0,
      studyType: studyType || 'VIDEO',
      notes: notes || '',
    },
    include: { subject: true, content: true },
  });

  res.status(201).json(activity);
});

// Editar atividade
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const {
    subjectId,
    contentId,
    startedAt,
    durationSeconds,
    exercisesTotal,
    exercisesCorrect,
    studyType,
    notes,
  } = req.body;

  const updated = await prisma.activity.update({
    where: { id },
    data: {
      subjectId,
      contentId: contentId || null,
      startedAt: new Date(startedAt),
      durationSeconds: Number(durationSeconds) || 0,
      exercisesTotal: Number(exercisesTotal) || 0,
      exercisesCorrect: Number(exercisesCorrect) || 0,
      studyType,
      notes,
    },
    include: { subject: true, content: true },
  });

  res.json(updated);
});

// Excluir atividade
router.delete('/:id', async (req, res) => {
  await prisma.activity.delete({ where: { id: req.params.id } });
  res.status(204).send();
});

export default router;