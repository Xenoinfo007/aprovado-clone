import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';

import { directAccessMiddleware, ensureLocalUser } from './middleware/auth.js';
import subjectsRouter from './routes/subjects.js';
import activitiesRouter from './routes/activities.js';
import reviewsRouter from './routes/reviews.js';
import studyPlanRouter from './routes/studyPlan.js';
import studyCycleRouter from './routes/studyCycle.js';
import historyRouter from './routes/history.js';
import articlesRouter from './routes/articles.js';
import jurisprudenceRouter from './routes/jurisprudence.js';

if (!process.env.DATABASE_URL) {
  dotenv.config();
}

const app = express();
export const prisma = new PrismaClient();

// Desabilita frameguard/CSP no servidor 127.0.0.1 para permitir exibir o PDF do cronograma dentro do app
app.use(
  helmet({
    crossOriginResourcePolicy: false,
    frameguard: false,
    contentSecurityPolicy: false,
  })
);
app.use(cors());
app.use(express.json({ limit: '45mb' }));

async function initDatabaseSchema() {
  const pragmas = [
    'PRAGMA journal_mode = WAL;',
    'PRAGMA synchronous = NORMAL;',
    'PRAGMA temp_store = MEMORY;',
    'PRAGMA cache_size = -16000;',
    'PRAGMA busy_timeout = 5000;',
  ];

  for (const pragma of pragmas) {
    try {
      await prisma.$queryRawUnsafe(pragma);
    } catch (err) {
      console.warn(`[SQLite] Aviso ao aplicar ${pragma}:`, err?.message || err);
    }
  }

  const statements = [
    `CREATE TABLE IF NOT EXISTS "User" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL,
      "passwordHash" TEXT NOT NULL,
      "role" TEXT NOT NULL DEFAULT 'USER',
      "emailVerified" BOOLEAN NOT NULL DEFAULT false,
      "verificationCode" TEXT,
      "verificationExpires" DATETIME,
      "isBlocked" BOOLEAN NOT NULL DEFAULT false,
      "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
      "lockUntil" DATETIME,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");`,
    `CREATE TABLE IF NOT EXISTS "Subject" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "color" TEXT NOT NULL DEFAULT '#3B82F6',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Subject_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS "Content" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "subjectId" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Content_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS "Activity" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "subjectId" TEXT NOT NULL,
      "contentId" TEXT,
      "startedAt" DATETIME NOT NULL,
      "durationSeconds" INTEGER NOT NULL,
      "exercisesTotal" INTEGER NOT NULL DEFAULT 0,
      "exercisesCorrect" INTEGER NOT NULL DEFAULT 0,
      "studyType" TEXT NOT NULL DEFAULT 'VIDEO',
      "notes" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Activity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "Activity_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "Activity_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS "Review" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "subjectId" TEXT NOT NULL,
      "contentId" TEXT,
      "scheduledFor" DATETIME NOT NULL,
      "intervalDays" INTEGER NOT NULL,
      "reviewNumber" INTEGER NOT NULL DEFAULT 1,
      "status" TEXT NOT NULL DEFAULT 'PENDENTE',
      "completedAt" DATETIME,
      CONSTRAINT "Review_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "Review_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "Review_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS "ReviewMethod" (
      "reviewId" TEXT NOT NULL PRIMARY KEY,
      "method" TEXT NOT NULL DEFAULT 'QUESTOES',
      CONSTRAINT "ReviewMethod_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS "StudyCycle" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "title" TEXT NOT NULL DEFAULT 'Ciclo Principal',
      "completedCount" INTEGER NOT NULL DEFAULT 0,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "StudyCycle_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS "StudyCycleItem" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "cycleId" TEXT NOT NULL,
      "subjectId" TEXT NOT NULL,
      "orderIndex" INTEGER NOT NULL,
      "targetSeconds" INTEGER NOT NULL,
      "studiedSeconds" INTEGER NOT NULL DEFAULT 0,
      CONSTRAINT "StudyCycleItem_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "StudyCycle" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "StudyCycleItem_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS "StudyPlan" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "weekStart" DATETIME NOT NULL,
      "weekEnd" DATETIME NOT NULL,
      CONSTRAINT "StudyPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS "StudyPlanItem" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "planId" TEXT NOT NULL,
      "subjectId" TEXT NOT NULL,
      "targetSeconds" INTEGER NOT NULL,
      CONSTRAINT "StudyPlanItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "StudyPlan" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "StudyPlanItem_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS "SchedulePdf" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "filename" TEXT NOT NULL,
      "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
      "filePath" TEXT NOT NULL,
      "sizeBytes" INTEGER NOT NULL DEFAULT 0,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE TABLE IF NOT EXISTS "ArticleSource" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "url" TEXT NOT NULL,
      "category" TEXT NOT NULL DEFAULT 'Notícias Jurídicas',
      "enabled" INTEGER NOT NULL DEFAULT 1,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE TABLE IF NOT EXISTS "CachedArticle" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "sourceId" TEXT NOT NULL,
      "sourceName" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "summary" TEXT,
      "fullContent" TEXT DEFAULT '',
      "categoriesJson" TEXT DEFAULT '[]',
      "url" TEXT NOT NULL,
      "imageUrl" TEXT,
      "publishedAt" DATETIME NOT NULL,
      "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE TABLE IF NOT EXISTS "JurisprudenceItem" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "court" TEXT NOT NULL,
      "kind" TEXT NOT NULL DEFAULT 'DECISAO',
      "sourceName" TEXT DEFAULT '',
      "referenceCode" TEXT,
      "area" TEXT NOT NULL,
      "topicsJson" TEXT NOT NULL DEFAULT '[]',
      "title" TEXT NOT NULL,
      "summary" TEXT,
      "fullContent" TEXT DEFAULT '',
      "url" TEXT,
      "publishedAt" DATETIME NOT NULL,
      "publishedYear" INTEGER DEFAULT 2026,
      "relevance" TEXT DEFAULT 'ALTA',
      "scheduledDate" TEXT DEFAULT '',
      "notifyEnabled" INTEGER NOT NULL DEFAULT 0,
      "isRead" INTEGER NOT NULL DEFAULT 0,
      "notes" TEXT DEFAULT ''
    );`,
    `CREATE INDEX IF NOT EXISTS "idx_subject_user" ON "Subject"("userId");`,
    `CREATE INDEX IF NOT EXISTS "idx_content_subject" ON "Content"("subjectId");`,
    `CREATE INDEX IF NOT EXISTS "idx_activity_user_date" ON "Activity"("userId", "startedAt" DESC);`,
    `CREATE INDEX IF NOT EXISTS "idx_review_user_status" ON "Review"("userId", "status");`,
    `CREATE INDEX IF NOT EXISTS "idx_cached_article_date" ON "CachedArticle"("publishedAt" DESC);`,
    `CREATE INDEX IF NOT EXISTS "idx_juris_area_court" ON "JurisprudenceItem"("court", "area", "publishedAt" DESC);`,
    `CREATE INDEX IF NOT EXISTS "idx_schedule_pdf_user" ON "SchedulePdf"("userId", "createdAt" DESC);`
  ];

  for (const sql of statements) {
    await prisma.$executeRawUnsafe(sql);
  }

  // Migrações seguras para bancos existentes
  const alterStatements = [
    `ALTER TABLE "CachedArticle" ADD COLUMN "fullContent" TEXT DEFAULT '';`,
    `ALTER TABLE "CachedArticle" ADD COLUMN "categoriesJson" TEXT DEFAULT '[]';`,
    `ALTER TABLE "JurisprudenceItem" ADD COLUMN "fullContent" TEXT DEFAULT '';`,
    `ALTER TABLE "JurisprudenceItem" ADD COLUMN "sourceName" TEXT DEFAULT '';`,
    `ALTER TABLE "JurisprudenceItem" ADD COLUMN "scheduledDate" TEXT DEFAULT '';`,
    `ALTER TABLE "JurisprudenceItem" ADD COLUMN "notifyEnabled" INTEGER NOT NULL DEFAULT 0;`,
    `ALTER TABLE "JurisprudenceItem" ADD COLUMN "publishedYear" INTEGER DEFAULT 2026;`,
    `ALTER TABLE "JurisprudenceItem" ADD COLUMN "relevance" TEXT DEFAULT 'ALTA';`,
  ];

  for (const alterSql of alterStatements) {
    try {
      await prisma.$executeRawUnsafe(alterSql);
    } catch {
      // Coluna já existe
    }
  }
}

app.get('/api/health', (_, res) => res.json({ status: 'ok' }));

app.get('/api/profile', directAccessMiddleware, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { id: true, name: true, email: true, createdAt: true },
  });
  res.json(user);
});

app.use('/api/subjects', directAccessMiddleware, subjectsRouter);
app.use('/api/activities', directAccessMiddleware, activitiesRouter);
app.use('/api/reviews', directAccessMiddleware, reviewsRouter);
app.use('/api/study-plan', directAccessMiddleware, studyPlanRouter);
app.use('/api/study-cycle', directAccessMiddleware, studyCycleRouter);
app.use('/api/history', directAccessMiddleware, historyRouter);
app.use('/api/articles', directAccessMiddleware, articlesRouter);
app.use('/api/jurisprudence', directAccessMiddleware, jurisprudenceRouter);

let httpServer = null;

function listenOnPort(port) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: typeof addr === 'object' && addr ? addr.port : port });
    });
    server.once('error', reject);
  });
}

export async function startServer({ port = Number(process.env.PORT) || 3333 } = {}) {
  if (httpServer) {
    const addr = httpServer.address();
    return { server: httpServer, port: typeof addr === 'object' && addr ? addr.port : port };
  }

  await initDatabaseSchema();
  await ensureLocalUser();

  try {
    const result = await listenOnPort(port);
    httpServer = result.server;
    console.log(`🚀 Aprovado Backend ativo em http://127.0.0.1:${result.port}`);
    return result;
  } catch (err) {
    if (err?.code === 'EADDRINUSE' && port !== 0) {
      const result = await listenOnPort(0);
      httpServer = result.server;
      console.log(`🚀 Aprovado Backend ativo (porta alternativa) em http://127.0.0.1:${result.port}`);
      return result;
    }
    throw err;
  }
}

export async function stopServer() {
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(() => resolve()));
    httpServer = null;
  }
  await prisma.$disconnect().catch(() => {});
}

const currentFile = fileURLToPath(import.meta.url);
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile);

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Falha crítica ao iniciar banco local:', err);
    process.exit(1);
  });
}
