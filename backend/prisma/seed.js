import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL || 'admin@aprovado.local').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'Admin@2026Seguro';

  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.user.upsert({
    where: { email },
    update: {
      role: 'ADMIN',
      emailVerified: true,
      isBlocked: false,
      passwordHash,
    },
    create: {
      name: 'Administrador',
      email,
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
    },
  });

  console.log(`✅ Conta Admin pronta: ${email}`);
}

main()
  .catch((e) => {
    console.error('Erro ao criar admin:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
