import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

import prisma from './config/prisma.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import bikeRoutes from './routes/bikeRoutes.js';
import branchRoutes from './routes/branchRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import chatRoutes from './routes/chatRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 4000;

const app = express();
const server = http.createServer(app);

// Global middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// WebSocket Server
const wss = new WebSocketServer({ server });
const rooms: Record<string, Set<WebSocket>> = {};

function joinRoom(socket: WebSocket & { roomId?: string }, bikeId: string) {
  if (!rooms[bikeId]) rooms[bikeId] = new Set();
  rooms[bikeId].add(socket);
  socket.roomId = bikeId;
  console.log(`[WS] User joined ride channel: ${bikeId}`);
}

function broadcastToRoom(roomId: string, data: unknown) {
  if (!rooms[roomId]) return;
  rooms[roomId].forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(data));
    }
  });
}

wss.on('connection', (socket: WebSocket & { roomId?: string }) => {
  console.log('[WS] Client connected');

  socket.on('message', async (data) => {
    try {
      const parsed = JSON.parse(data.toString());

      if (parsed.type === 'join_chat') {
        joinRoom(socket, parsed.bikeId);
        return;
      }

      if (parsed.type === 'chat') {
        const savedMessage = await prisma.chatMessage.create({
          data: {
            bikeId: parsed.bikeId,
            senderId: parsed.sender || null,
            message: parsed.message,
            system: false,
          },
          include: {
            sender: {
              select: { id: true, username: true },
            },
          },
        });

        broadcastToRoom(parsed.bikeId, savedMessage);
      }
    } catch (err: any) {
      console.error('[WS] Message error:', err.message);
    }
  });

  socket.on('close', () => {
    if (socket.roomId && rooms[socket.roomId]) {
      rooms[socket.roomId].delete(socket);
    }
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/bikes', bikeRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/chat', chatRoutes);

// Health check endpoint
app.get('/api/health', async (_, res) => {
  try {
    const [userCount, bikeCount, branchCount, bookingCount] = await Promise.all([
      prisma.user.count(),
      prisma.bike.count(),
      prisma.branch.count(),
      prisma.booking.count(),
    ]);
    res.json({
      status: 'healthy',
      runtime: 'TypeScript (tsx)',
      database: 'PostgreSQL (Supabase via Prisma)',
      counts: { users: userCount, bikes: bikeCount, branches: branchCount, bookings: bookingCount },
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'unhealthy', error: err.message });
  }
});

// 404 for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

// Centralized error handling
app.use(errorHandler);

// Seed default branches if none exist yet
async function ensureDefaultBranches() {
  const count = await prisma.branch.count();
  if (count === 0) {
    await prisma.branch.createMany({
      data: [
        {
          name: 'Revora Central Hub',
          city: 'Bengaluru',
          address: '100 Feet Road, Indiranagar',
          phone: '+91-80-4000-1001',
          openingHours: '06:00 - 23:00',
        },
        {
          name: 'Revora Tech Park Station',
          city: 'Bengaluru',
          address: 'Outer Ring Road, Bellandur',
          phone: '+91-80-4000-1002',
          openingHours: '07:00 - 22:00',
        },
        {
          name: 'Revora Marine Drive Hub',
          city: 'Mumbai',
          address: 'Nariman Point Promenade',
          phone: '+91-22-4000-2001',
          openingHours: '06:30 - 22:30',
        },
      ],
    });
    console.log('[SEED] Created 3 default branches');
  }
}

// Bootstrap Server
async function startServer() {
  try {
    await prisma.$connect();
    console.log('[DB] PostgreSQL (Supabase) connected via Prisma');
    await ensureDefaultBranches();

    server.listen(PORT, () => {
      console.log(`[HTTP] Revora TypeScript server running at http://localhost:${PORT}`);
      console.log(`[WS]   WebSocket server listening on port ${PORT}`);
    });
  } catch (err: any) {
    console.error('[FATAL] Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
