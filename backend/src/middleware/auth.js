import { prisma } from '../server.js';

const DEFAULT_EMAIL = 'estudante@aprovado.local';
let cachedUserId = null;

export async function ensureLocalUser() {
  if (cachedUserId) return cachedUserId;

  let user = await prisma.user.findUnique({
    where: { email: DEFAULT_EMAIL },
  });

  if (!user) {
    user = await prisma.user.findFirst();
  }

  if (!user) {
    user = await prisma.user.create({
      data: {
        name: 'Estudante',
        email: DEFAULT_EMAIL,
        passwordHash: 'local-no-auth',
        role: 'ADMIN',
        emailVerified: true,
      },
    });
  }

  cachedUserId = user.id;
  return cachedUserId;
}

export async function directAccessMiddleware(req, res, next) {
  try {
    req.userId = await ensureLocalUser();
    next();
  } catch (error) {
    console.error('Erro ao inicializar perfil local:', error);
    res.status(500).json({ error: 'Erro interno ao acessar banco de dados local.' });
  }
}
