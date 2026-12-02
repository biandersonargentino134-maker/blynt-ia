import express from 'express';
import cors from 'cors';
import healthRouter from './routes/health.js';

const app = express();

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json());

app.use('/api/health', healthRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
});

export default app;
