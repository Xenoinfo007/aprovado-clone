import { Router } from 'express';
import { prisma } from '../server.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();
router.use(requireAdmin);

// Visão geral do painel administrativo
router.get('/overview', async (req, res) => {
  try {
    const [totalUsers, verifiedUsers, blockedUsers, totalActivities, users, logs] =
      await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { emailVerified: true } }),
        prisma.user.count({ where: { isBlocked: true } }),
        prisma.activity.count(),
        prisma.user.findMany({
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            emailVerified: true,
            isBlocked: true,
            createdAt: true,
            _count: {
              select: { activities: true, subjects: true },
            },
          },
        }),
        prisma.auditLog.findMany({
          take: 30,
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { email: true } },
          },
        }),
      ]);

    res.json({
      stats: { totalUsers, verifiedUsers, blockedUsers, totalActivities },
      users,
      logs,
    });
  } catch (error) {
    console.error('Erro ao carregar painel admin:', error);
    res.status(500).json({ error: 'Erro ao carregar dados administrativos.' });
  }
});

// Bloquear ou desbloquear usuário
router.patch('/users/:id/toggle-block', async (req, res) => {
  try {
    if (req.params.id === req.userId) {
      return res.status(400).json({ error: 'Você não pode bloquear sua própria conta.' });
    }

    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' });

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: { isBlocked: !target.isBlocked },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.userId,
        action: updated.isBlocked ? 'ADMIN_BLOCK_USER' : 'ADMIN_UNBLOCK_USER',
        ip: req.ip,
        details: `Usuário: ${target.email}`,
      },
    });

    res.json({ id: updated.id, isBlocked: updated.isBlocked });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao alterar bloqueio.' });
  }
});

// Alterar papel (USER <-> ADMIN)
router.patch('/users/:id/role', async (req, res) => {
  try {
    if (req.params.id === req.userId) {
      return res.status(400).json({ error: 'Você não pode alterar seu próprio perfil.' });
    }

    const role = req.body?.role === 'ADMIN' ? 'ADMIN' : 'USER';
    const target = await prisma.user.update({
      where: { id: req.params.id },
      data: { role },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.userId,
        action: 'ADMIN_CHANGE_ROLE',
        ip: req.ip,
        details: `${target.email} -> ${role}`,
      },
    });

    res.json({ id: target.id, role: target.role });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao alterar permissão.' });
  }
});

// Excluir conta de usuário
router.delete('/users/:id', async (req, res) => {
  try {
    if (req.params.id === req.userId) {
      return res.status(400).json({ error: 'Você não pode excluir sua própria conta.' });
    }

    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' });

    await prisma.user.delete({ where: { id: target.id } });

    await prisma.auditLog.create({
      data: {
        userId: req.userId,
        action: 'ADMIN_DELETE_USER',
        ip: req.ip,
        details: `Conta excluída: ${target.email}`,
      },
    });

    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao excluir usuário.' });
  }
});

export default router;
