import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

import { authMiddleware } from './middleware/auth.js';
import authRouter from './routes/auth.js';
import subjectsRouter from './routes/subjects.js';
import activitiesRouter from './routes/activities.js';
import reviewsRouter from './routes/reviews.js';
import studyPlanRouter from './routes/studyPlan.js';
import studyCycleRouter from './routes/studyCycle.js';

dotenv.config();

const app = express();
export const prisma = new PrismaClient();

app.use(cors());
app.use(express.json());

// Rotas públicas de autenticação
app.use('/api/auth', authRouter);

// Rotas protegidas por JWT
app.use('/api/subjects', authMiddleware, subjectsRouter);
app.use('/api/activities', authMiddleware, activitiesRouter);
app.use('/api/reviews', authMiddleware, reviewsRouter);
app.use('/api/study-plan', authMiddleware, studyPlanRouter);
app.use('/api/study-cycle', authMiddleware, studyCycleRouter);

const PORT = process.env.PORT || 3333;
app.listen(PORT, () => {
  console.log(`🚀 API Aprovado rodando em http://localhost:${PORT}`);
});