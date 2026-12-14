import dns from 'dns';
if (process.env.VERCEL !== '1') {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
}

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env locally, but do not exit if missing in production (Vercel injects process.env)
dotenv.config({ path: path.resolve(__dirname, '.env') });

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import documentRoutes from './routes/document.js';
import dashboardRoutes from './routes/dashboard.js';
import advisorRoutes from './routes/advisors.js';
import advisorPortalRoutes from './routes/advisor.js';
import adminRoutes from './routes/admin.js';
import { seedDummyAccounts } from './scripts/seed.js';
import { initKeyService } from './services/keyService.js';

const app = express();
const PORT = process.env.PORT || 5001;

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'https://sentinfi.vercel.app',
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (same-origin rewrites, mobile apps, curl) or allowed origins/previews
    if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json());

// Cached MongoDB connection for serverless cold/warm starts
let isConnected = false;
let isSeeded = false;

async function connectDB() {
  if (isConnected && mongoose.connection.readyState === 1) return;
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is missing from environment variables.');
  }
  await mongoose.connect(process.env.MONGO_URI);
  isConnected = true;
  if (!isSeeded) {
    await seedDummyAccounts();
    isSeeded = true;
  }
}

initKeyService();

// Ensure DB is connected before handling any /api request
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('[db] Connection error:', err.message);
    res.status(500).json({ error: 'Database connection failed', details: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/advisors', advisorRoutes);
app.use('/api/advisor', advisorPortalRoutes);
app.use('/api/admin', adminRoutes);
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

// Run local listener only outside Vercel
if (process.env.VERCEL !== '1') {
  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`[startup] Server listening on port ${PORT}`);
      });
    })
    .catch((err) => {
      console.error('[startup] MongoDB connection failed:', err.message);
      process.exit(1);
    });
}

export default app;