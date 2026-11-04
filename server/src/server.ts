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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 4000;

const app = express();
const server = http.createServer(app);

// Global middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// WebSocket Server
const wss = new WebSocketServer({ server });
const rooms: Record<string, Set<WebSocket>> = {};

function joinRoom(socket: WebSocket & { roomId?: string }, bikeId: string) {
  if (!rooms[bikeId]) rooms[bikeId] = new Set();
  rooms[bikeId].add(socket);
  socket.roomId = bikeId;
  console.log(`[WS] User joined ride channel: ${bikeId}`);
}

function broadcastToRoom(roomId: string, data: any) {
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

// Health check endpoint
app.get('/api/health', async (_, res) => {
  try {
    const userCount = await prisma.user.count();
    res.json({
      status: 'healthy',
      runtime: 'TypeScript (tsx)',
      database: 'PostgreSQL (Supabase via Prisma)',
      userCount,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'unhealthy', error: err.message });
  }
});

// Centralized error handling
app.use(errorHandler);

// Bootstrap Server
async function startServer() {
  try {
    await prisma.$connect();
    console.log('[DB] PostgreSQL (Supabase) connected via Prisma');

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
