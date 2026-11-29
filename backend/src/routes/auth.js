import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../server.js';
import { authMiddleware, JWT_SECRET } from '../middleware/auth.js';
import { sendVerificationEmail } from '../utils/mailer.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde 15 minutos e tente novamente.' },
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'O nome deve ter pelo menos 2 caracteres.').max(80),
  email: z.string().trim().email('Informe um e-mail válido.').toLowerCase(),
  password: z
    .string()
    .min(8, 'A senha deve ter no mínimo 8 caracteres.')
    .regex(/[A-Z]/, 'A senha deve conter pelo menos 1 letra maiúscula.')
    .regex(/[0-9]/, 'A senha deve conter pelo menos 1 número.'),
});

const hashCode = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');

function generateToken(user) {
  return jwt.sign({ sub: user.id, userId: user.id, role: user.role }, JWT_SECRET, {
    expiresIn: '7d',
  });
}

// Cadastro com envio de código real por e-mail
router.post('/register', authLimiter, async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const { name, email, password } = parsed.data;
    const existing = await prisma.user.findUnique({ where: { email } });

    if (existing) {
      return res.status(409).json({ error: 'Já existe uma conta cadastrada com este e-mail.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const rawCode = String(crypto.randomInt(100000, 999999));

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        verificationCode: hashCode(rawCode),
        verificationExpires: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    await sendVerificationEmail(email, rawCode);

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'REGISTER',
        ip: req.ip,
        details: 'Conta criada aguardando verificação de e-mail',
      },
    });

    res.status(201).json({
      requiresVerification: true,
      email: user.email,
      message: 'Enviamos um código de 6 dígitos para o seu e-mail.',
    });
  } catch (error) {
    console.error('Erro no cadastro:', error);
    res.status(500).json({ error: 'Erro ao criar conta ou enviar e-mail de verificação.' });
  }
});

// Validar código de 6 dígitos enviado por e-mail
router.post('/verify-email', authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();

    if (!email || !code) {
      return res.status(400).json({ error: 'Informe o e-mail e o código de 6 dígitos.' });
    }

    const user = await prisma.user.findUnique({ where: { email } });

    if (
      !user ||
      !user.verificationCode ||
      !user.verificationExpires ||
      user.verificationExpires < new Date() ||
      user.verificationCode !== hashCode(code)
    ) {
      return res.status(400).json({ error: 'Código inválido ou expirado.' });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        verificationCode: null,
        verificationExpires: null,
      },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'EMAIL_VERIFIED',
        ip: req.ip,
      },
    });

    const token = generateToken(updated);
    res.json({ token, user: updated });
  } catch (error) {
    console.error('Erro na verificação:', error);
    res.status(500).json({ error: 'Erro ao verificar e-mail.' });
  }
});

// Reenviar código de verificação
router.post('/resend-code', authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Informe seu e-mail.' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerified) {
      return res.json({ message: 'Se o e-mail estiver pendente, um novo código foi enviado.' });
    }

    const rawCode = String(crypto.randomInt(100000, 999999));
    await prisma.user.update({
      where: { id: user.id },
      data: {
        verificationCode: hashCode(rawCode),
        verificationExpires: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    await sendVerificationEmail(email, rawCode);
    res.json({ message: 'Novo código enviado para o seu e-mail.' });
  } catch (error) {
    console.error('Erro ao reenviar código:', error);
    res.status(500).json({ error: 'Erro ao reenviar código.' });
  }
});

// Login com proteção contra força bruta e checagem de bloqueio/verificação
router.post('/login', authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Informe e-mail e senha.' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    if (user.isBlocked) {
      return res.status(403).json({ error: 'Esta conta foi suspensa pelo administrador.' });
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      return res
        .status(423)
        .json({ error: 'Conta temporariamente bloqueada por excesso de tentativas. Aguarde 15 min.' });
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      const attempts = user.failedLoginAttempts + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: attempts,
          lockUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });

      await prisma.auditLog.create({
        data: {
          userId: user.id,
          action: 'LOGIN_FAILED',
          ip: req.ip,
          details: `Tentativa ${attempts}/5`,
        },
      });

      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    if (!user.emailVerified) {
      return res.status(403).json({
        error: 'Confirme o código enviado para o seu e-mail antes de entrar.',
        requiresVerification: true,
        email: user.email,
      });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockUntil: null },
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'LOGIN_SUCCESS',
        ip: req.ip,
      },
    });

    const token = generateToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error('Erro no login:', error);
    res.status(500).json({ error: 'Erro ao fazer login.' });
  }
});

// Dados do usuário autenticado
router.get('/me', authMiddleware, async (req, res) => {
  res.json(req.user);
});

export default router;
