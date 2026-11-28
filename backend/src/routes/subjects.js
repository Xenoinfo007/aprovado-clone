import { Router } from 'express';
import { prisma } from '../server.js';

const router = Router();

// Listar todas as matérias do usuário com seus conteúdos
router.get('/', async (req, res) => {
  try {
    const subjects = await prisma.subject.findMany({
      where: { userId: req.userId },
      include: {
        contents: {
          orderBy: { createdAt: 'asc' },
        },
        _count: {
          select: { activities: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    res.json(subjects);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao listar matérias' });
  }
});

// Criar nova matéria
router.post('/', async (req, res) => {
  try {
    const { name, color } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Nome da matéria é obrigatório' });
    }

    const subject = await prisma.subject.create({
      data: {
        userId: req.userId,
        name: name.trim(),
        color: color || '#5252D4',
      },
      include: {
        contents: true,
        _count: { select: { activities: true } },
      },
    });

    res.status(201).json(subject);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao criar matéria' });
  }
});

// Atualizar nome ou cor de uma matéria
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, color } = req.body;

    const existing = await prisma.subject.findFirst({
      where: { id, userId: req.userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Matéria não encontrada' });
    }

    const updated = await prisma.subject.update({
      where: { id },
      data: {
        name: name !== undefined ? name.trim() : existing.name,
        color: color || existing.color,
      },
      include: {
        contents: { orderBy: { createdAt: 'asc' } },
        _count: { select: { activities: true } },
      },
    });

    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao atualizar matéria' });
  }
});

// Excluir matéria (remove conteúdos e atividades associadas em cascata)
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.subject.findFirst({
      where: { id, userId: req.userId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Matéria não encontrada' });
    }

    await prisma.subject.delete({ where: { id } });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao excluir matéria' });
  }
});

// Adicionar conteúdo/tópico dentro de uma matéria
router.post('/:id/contents', async (req, res) => {
  try {
    const { id } = req.params;
    const { title } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Título do conteúdo é obrigatório' });
    }

    const subject = await prisma.subject.findFirst({
      where: { id, userId: req.userId },
    });
    if (!subject) {
      return res.status(404).json({ error: 'Matéria não encontrada' });
    }

    const content = await prisma.content.create({
      data: {
        subjectId: id,
        title: title.trim(),
      },
    });

    res.status(201).json(content);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao adicionar conteúdo' });
  }
});

// Editar título de um conteúdo
router.put('/contents/:contentId', async (req, res) => {
  try {
    const { contentId } = req.params;
    const { title } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Título do conteúdo é obrigatório' });
    }

    const updated = await prisma.content.update({
      where: { id: contentId },
      data: { title: title.trim() },
    });

    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao atualizar conteúdo' });
  }
});

// Excluir conteúdo
router.delete('/contents/:contentId', async (req, res) => {
  try {
    const { contentId } = req.params;
    await prisma.content.delete({ where: { id: contentId } });
    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao excluir conteúdo' });
  }
});

export default router;