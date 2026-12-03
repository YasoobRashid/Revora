import { Response, NextFunction } from 'express';
import { BookingStatus } from '@prisma/client';
import { z } from 'zod';
import prisma from '../config/prisma.js';
import { AuthenticatedRequest } from '../types/index.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  checkBikeAvailability,
  createBooking,
  transitionBookingStatus,
} from '../services/bookingService.js';

export const CreateBookingSchema = z.object({
  bikeId: z.string().uuid('Invalid bikeId'),
  startTime: z.string().datetime({ message: 'Valid ISO startTime is required' }),
  endTime: z.string().datetime({ message: 'Valid ISO endTime is required' }),
  notes: z.string().max(300).optional(),
});

export const TransitionStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'ACTIVE', 'COMPLETED', 'CANCELLED']),
  reason: z.string().max(300).optional(),
});

function formatBooking(b: any) {
  return {
    ...b,
    totalPrice: Number(b.totalPrice),
    bike: b.bike
      ? {
          ...b.bike,
          _id: b.bike.id,
          pricePerHour: Number(b.bike.pricePerHour),
          pricePerDay: b.bike.pricePerDay ? Number(b.bike.pricePerDay) : undefined,
        }
      : undefined,
  };
}

export async function checkAvailability(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bikeId = typeof req.query.bikeId === 'string' ? req.query.bikeId : '';
    const startRaw = typeof req.query.startTime === 'string' ? req.query.startTime : '';
    const endRaw = typeof req.query.endTime === 'string' ? req.query.endTime : '';

    if (!bikeId || !startRaw || !endRaw) {
      throw new AppError('bikeId, startTime, and endTime query parameters are required', 400);
    }

    const startTime = new Date(startRaw);
    const endTime = new Date(endRaw);

    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
      throw new AppError('Invalid startTime or endTime format', 400);
    }

    const result = await checkBikeAvailability(bikeId, startTime, endTime);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function createNewBooking(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id || req.user?.userId;
    if (!userId) throw new AppError('Unauthorized', 401);

    const validated = CreateBookingSchema.parse(req.body);

    const booking = await createBooking({
      userId,
      bikeId: validated.bikeId,
      startTime: new Date(validated.startTime),
      endTime: new Date(validated.endTime),
      notes: validated.notes,
    });

    res.status(201).json({
      message: 'Booking created and pending confirmation',
      booking: formatBooking(booking),
    });
  } catch (err) {
    next(err);
  }
}

export async function listBookings(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id || req.user?.userId;
    const userRole = (req.user?.role || '').toLowerCase();
    if (!userId) throw new AppError('Unauthorized', 401);

    const statusParam = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    const validStatuses: BookingStatus[] = ['PENDING', 'CONFIRMED', 'ACTIVE', 'COMPLETED', 'CANCELLED'];
    const statusFilter = (validStatuses as string[]).includes(statusParam)
      ? (statusParam as BookingStatus)
      : undefined;

    let where: any = {};
    if (userRole === 'owner') {
      where = { bike: { ownerId: userId } };
    } else if (userRole === 'admin' || userRole === 'staff') {
      where = {};
    } else {
      where = { userId };
    }

    if (statusFilter) {
      where.status = statusFilter;
    }

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        bike: {
          include: {
            branch: { select: { id: true, name: true, city: true, address: true } },
            owner: { select: { id: true, username: true, email: true } },
          },
        },
        user: { select: { id: true, username: true, email: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ bookings: bookings.map(formatBooking) });
  } catch (err) {
    next(err);
  }
}

export async function getBookingById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const userId = req.user?.id || req.user?.userId;
    const userRole = (req.user?.role || '').toLowerCase();

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: {
        bike: {
          include: {
            branch: true,
            owner: { select: { id: true, username: true, email: true, phone: true } },
          },
        },
        user: { select: { id: true, username: true, email: true, phone: true } },
      },
    });

    if (!booking) throw new AppError('Booking not found', 404);

    const allowed =
      booking.userId === userId ||
      booking.bike.ownerId === userId ||
      ['admin', 'staff'].includes(userRole);

    if (!allowed) throw new AppError('Access forbidden', 403);

    res.json({ booking: formatBooking(booking) });
  } catch (err) {
    next(err);
  }
}

export async function updateBookingStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const userId = req.user?.id || req.user?.userId;
    const userRole = (req.user?.role || '').toLowerCase();
    if (!userId) throw new AppError('Unauthorized', 401);

    const validated = TransitionStatusSchema.parse(req.body);
    const updated = await transitionBookingStatus({
      bookingId: id,
      nextStatus: validated.status,
      actorId: userId,
      actorRole: userRole,
      reason: validated.reason,
    });

    res.json({
      message: `Booking transitioned to ${updated.status.toLowerCase()}`,
      booking: formatBooking(updated),
    });
  } catch (err) {
    next(err);
  }
}

export function makeLifecycleAction(targetStatus: BookingStatus) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const userId = req.user?.id || req.user?.userId;
      const userRole = (req.user?.role || '').toLowerCase();
      if (!userId) throw new AppError('Unauthorized', 401);

      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const updated = await transitionBookingStatus({
        bookingId: id,
        nextStatus: targetStatus,
        actorId: userId,
        actorRole: userRole,
        reason,
      });

      res.json({
        message: `Booking ${targetStatus.toLowerCase()}`,
        booking: formatBooking(updated),
      });
    } catch (err) {
      next(err);
    }
  };
}
