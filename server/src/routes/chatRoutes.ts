import { Router, Response, NextFunction } from 'express';
import prisma from '../config/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { AuthenticatedRequest } from '../types/index.js';

const router = Router();

router.get('/:bikeId', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const bikeId = Array.isArray(req.params.bikeId) ? req.params.bikeId[0] : req.params.bikeId;
    const messages = await prisma.chatMessage.findMany({
      where: { bikeId },
      include: {
        sender: {
          select: { id: true, username: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

router.get('/history/:bikeId', authenticate, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const bikeId = Array.isArray(req.params.bikeId) ? req.params.bikeId[0] : req.params.bikeId;
    const messages = await prisma.chatMessage.findMany({
      where: { bikeId },
      include: {
        sender: {
          select: { id: true, username: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    res.json(messages);
  } catch (err) {
    next(err);
  }
});

export default router;
