import { Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../config/prisma.js';
import { AuthenticatedRequest } from '../types/index.js';
import { AppError } from '../middleware/errorHandler.js';

export const AddBikeSchema = z.object({
  name: z.string().min(2, 'Bike name is required'),
  pricePerHour: z.coerce.number().positive('Price per hour must be greater than 0'),
  bikeNumber: z.string().min(1, 'Bike number/plate is required'),
});

export const BikeActionSchema = z.object({
  bikeId: z.string().uuid('Invalid bike ID format'),
});

function formatBike(bike: any) {
  if (!bike) return null;
  return {
    ...bike,
    _id: bike.id,
    pricePerHour: Number(bike.pricePerHour),
    verificationStatus: (bike.verificationStatus || '').toLowerCase(),
    rentedBy: bike.currentRentedById,
  };
}

export async function listBikes(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.user;
    const userId = user?.id || user?.userId;
    const userRole = (user?.role || '').toLowerCase();

    if (userRole === 'owner') {
      const bikes = await prisma.bike.findMany({
        where: { ownerId: userId },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ bikes: bikes.map(formatBike) });
      return;
    }

    if (userRole === 'renter') {
      const availableBikes = await prisma.bike.findMany({
        where: { available: true },
        orderBy: { createdAt: 'desc' },
      });

      const myRentals = await prisma.bike.findMany({
        where: { currentRentedById: userId },
        orderBy: { updatedAt: 'desc' },
      });

      res.json({
        availableBikes: availableBikes.map(formatBike),
        rentedByMe: myRentals.map(formatBike),
      });
      return;
    }

    const availableBikes = await prisma.bike.findMany({
      where: { available: true },
    });
    res.json({ availableBikes: availableBikes.map(formatBike), rentedByMe: [] });
  } catch (err) {
    next(err);
  }
}

export async function addBike(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = AddBikeSchema.parse(req.body);
    const userId = req.user?.id || req.user?.userId;

    if (!userId) {
      throw new AppError('Unauthorized', 401);
    }

    const existing = await prisma.bike.findUnique({
      where: { bikeNumber: validated.bikeNumber.trim() },
    });

    if (existing) {
      throw new AppError(`Bike with number ${validated.bikeNumber} already exists`, 409);
    }

    const bike = await prisma.bike.create({
      data: {
        name: validated.name,
        pricePerHour: validated.pricePerHour,
        bikeNumber: validated.bikeNumber.trim(),
        ownerId: userId,
        available: false,
        isVerified: false,
        verificationStatus: 'UNVERIFIED',
        status: 'AVAILABLE',
      },
    });

    res.status(201).json({
      message: 'Bike listed! Please upload document to complete verification.',
      bike: formatBike(bike),
    });
  } catch (err) {
    next(err);
  }
}

export async function rentBike(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = BikeActionSchema.parse(req.body);
    const userId = req.user?.id || req.user?.userId;

    if (!userId) {
      throw new AppError('Unauthorized', 401);
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (!user.isVerified) {
      res.status(403).json({
        error: 'Identity not verified. Please upload your driver’s license first.',
        verificationStatus: (user.verificationStatus || '').toLowerCase(),
      });
      return;
    }

    const targetBike = await prisma.bike.findUnique({ where: { id: validated.bikeId } });
    if (!targetBike || !targetBike.available || targetBike.currentRentedById) {
      throw new AppError('Bike not found or already rented', 400);
    }

    const bike = await prisma.bike.update({
      where: { id: validated.bikeId },
      data: {
        available: false,
        status: 'RENTED',
        currentRentedById: userId,
      },
    });

    res.json({ message: 'Bike rented successfully', bike: formatBike(bike) });
  } catch (err) {
    next(err);
  }
}

export async function returnBike(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = BikeActionSchema.parse(req.body);
    const userId = req.user?.id || req.user?.userId;

    if (!userId) {
      throw new AppError('Unauthorized', 401);
    }

    const bike = await prisma.bike.findUnique({ where: { id: validated.bikeId } });
    if (!bike) {
      throw new AppError('Bike not found', 404);
    }

    if (bike.currentRentedById !== userId) {
      throw new AppError('You are not the active renter of this bike', 403);
    }

    const updatedBike = await prisma.bike.update({
      where: { id: validated.bikeId },
      data: {
        available: true,
        status: 'AVAILABLE',
        currentRentedById: null,
      },
    });

    res.json({ message: 'Bike returned successfully', bike: formatBike(updatedBike) });
  } catch (err) {
    next(err);
  }
}

export async function deleteBike(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bikeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const userId = req.user?.id || req.user?.userId;

    if (!bikeId) throw new AppError('Bike ID is required', 400);

    const bike = await prisma.bike.findUnique({ where: { id: bikeId } });
    if (!bike) throw new AppError('Bike not found', 404);

    if (bike.ownerId !== userId) {
      throw new AppError('Not authorized to delete this bike', 403);
    }

    if (bike.currentRentedById) {
      throw new AppError('Cannot delete: bike is currently rented', 400);
    }

    await prisma.bike.delete({ where: { id: bikeId } });
    res.json({ message: 'Bike deleted successfully' });
  } catch (err) {
    next(err);
  }
}
