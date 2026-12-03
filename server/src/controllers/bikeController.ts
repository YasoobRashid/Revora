import fs from 'fs';
import { Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import Tesseract from 'tesseract.js';
import { z } from 'zod';
import prisma from '../config/prisma.js';
import { AuthenticatedRequest } from '../types/index.js';
import { AppError } from '../middleware/errorHandler.js';
import { safeCacheDel, safePublish } from '../utils/redis.js';

const CACHE_AVAILABLE_BIKES = 'available_bikes';
const BIKE_CATEGORIES = ['COMMUTER', 'SPORTS', 'CRUISER', 'ELECTRIC', 'SCOOTER', 'MOUNTAIN'] as const;
const BIKE_STATUSES = ['AVAILABLE', 'RENTED', 'MAINTENANCE', 'RESERVED'] as const;

export const AddBikeSchema = z.object({
  name: z.string().min(2, 'Bike name is required').max(120),
  brand: z.string().max(60).optional(),
  category: z.enum(BIKE_CATEGORIES).optional(),
  modelYear: z.coerce.number().int().min(1990).max(2030).optional(),
  description: z.string().max(500).optional(),
  imageUrl: z.string().url().optional().or(z.literal('')),
  pricePerHour: z.coerce.number().positive('Price per hour must be greater than 0'),
  pricePerDay: z.coerce.number().positive().optional(),
  bikeNumber: z.string().min(1, 'Bike number/plate is required').max(40),
  branchId: z.string().uuid('Invalid branch ID').optional().nullable(),
});

export const UpdateBikeSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  brand: z.string().max(60).nullable().optional(),
  category: z.enum(BIKE_CATEGORIES).optional(),
  modelYear: z.coerce.number().int().min(1990).max(2030).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  imageUrl: z.string().url().nullable().optional().or(z.literal('')),
  pricePerHour: z.coerce.number().positive().optional(),
  pricePerDay: z.coerce.number().positive().nullable().optional(),
  status: z.enum(BIKE_STATUSES).optional(),
  branchId: z.string().uuid().nullable().optional(),
});

export const BikeActionSchema = z.object({
  bikeId: z.string().uuid('Invalid bike ID format'),
});

export function formatBike(bike: any) {
  if (!bike) return null;
  return {
    ...bike,
    _id: bike.id,
    pricePerHour: Number(bike.pricePerHour),
    pricePerDay: bike.pricePerDay ? Number(bike.pricePerDay) : Number(bike.pricePerHour) * 8,
    verificationStatus: (bike.verificationStatus || '').toLowerCase(),
    rentedBy: bike.currentRentedById,
  };
}

function buildBikeFilters(query: Record<string, any>) {
  const q = typeof query.q === 'string' ? query.q.trim() : '';
  const category = typeof query.category === 'string' ? query.category.toUpperCase() : '';
  const branchId = typeof query.branchId === 'string' ? query.branchId.trim() : '';
  const city = typeof query.city === 'string' ? query.city.trim() : '';
  const status = typeof query.status === 'string' ? query.status.toUpperCase() : '';
  const minPrice = query.minPrice ? Number(query.minPrice) : undefined;
  const maxPrice = query.maxPrice ? Number(query.maxPrice) : undefined;

  const where: Prisma.BikeWhereInput = {};

  if (q) {
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { brand: { contains: q, mode: 'insensitive' } },
      { bikeNumber: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
    ];
  }

  if (category && (BIKE_CATEGORIES as readonly string[]).includes(category)) {
    where.category = category as any;
  }

  if (branchId) {
    where.branchId = branchId;
  }

  if (city) {
    where.branch = {
      city: { contains: city, mode: 'insensitive' },
    };
  }

  if (status && (BIKE_STATUSES as readonly string[]).includes(status)) {
    where.status = status as any;
  }

  if (minPrice !== undefined && !Number.isNaN(minPrice)) {
    where.pricePerHour = { ...(where.pricePerHour as object), gte: minPrice };
  }
  if (maxPrice !== undefined && !Number.isNaN(maxPrice)) {
    where.pricePerHour = { ...(where.pricePerHour as object), lte: maxPrice };
  }

  // Filter out bikes that have overlapping bookings for requested window
  if (typeof query.startTime === 'string' && typeof query.endTime === 'string') {
    const start = new Date(query.startTime);
    const end = new Date(query.endTime);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && start < end) {
      where.bookings = {
        none: {
          status: { in: ['PENDING', 'CONFIRMED', 'ACTIVE'] },
          startTime: { lt: end },
          endTime: { gt: start },
        },
      };
    }
  }

  return where;
}

function getOrderBy(sortBy?: unknown): Prisma.BikeOrderByWithRelationInput {
  switch (sortBy) {
    case 'price_asc':
      return { pricePerHour: 'asc' };
    case 'price_desc':
      return { pricePerHour: 'desc' };
    default:
      return { createdAt: 'desc' };
  }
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
    const scope = typeof req.query.scope === 'string' ? req.query.scope : '';

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 24));
    const skip = (page - 1) * limit;

    const filterWhere = buildBikeFilters(req.query as Record<string, any>);
    const orderBy = getOrderBy(req.query.sortBy);

    // Owner fleet view
    if (userRole === 'owner' && scope !== 'marketplace') {
      const ownerWhere: Prisma.BikeWhereInput = {
        ...filterWhere,
        ownerId: userId,
      };

      const [bikes, total] = await Promise.all([
        prisma.bike.findMany({
          where: ownerWhere,
          include: {
            branch: { select: { id: true, name: true, city: true, address: true } },
            _count: { select: { bookings: true } },
          },
          orderBy,
          skip,
          take: limit,
        }),
        prisma.bike.count({ where: ownerWhere }),
      ]);

      res.json({
        bikes: bikes.map(formatBike),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
      });
      return;
    }

    // Marketplace / Renter / Customer / Admin search view
    const includeInactive = req.query.includeAll === 'true' && ['admin', 'staff'].includes(userRole);
    const marketplaceWhere: Prisma.BikeWhereInput = {
      ...filterWhere,
      ...(includeInactive ? {} : { available: true, status: { not: 'MAINTENANCE' } }),
    };

    const [availableBikes, total, myRentals] = await Promise.all([
      prisma.bike.findMany({
        where: marketplaceWhere,
        include: {
          branch: { select: { id: true, name: true, city: true, address: true } },
          owner: { select: { id: true, username: true } },
        },
        orderBy,
        skip,
        take: limit,
      }),
      prisma.bike.count({ where: marketplaceWhere }),
      userId
        ? prisma.bike.findMany({
            where: { currentRentedById: userId },
            include: {
              branch: { select: { id: true, name: true, city: true, address: true } },
            },
            orderBy: { updatedAt: 'desc' },
          })
        : Promise.resolve([]),
    ]);

    res.json({
      availableBikes: availableBikes.map(formatBike),
      rentedByMe: myRentals.map(formatBike),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    next(err);
  }
}

export async function getBikeById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bikeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const bike = await prisma.bike.findUnique({
      where: { id: bikeId },
      include: {
        branch: true,
        owner: { select: { id: true, username: true, email: true } },
        bookings: {
          where: {
            status: { in: ['PENDING', 'CONFIRMED', 'ACTIVE'] },
            endTime: { gte: new Date() },
          },
          select: { id: true, startTime: true, endTime: true, status: true },
          orderBy: { startTime: 'asc' },
        },
      },
    });

    if (!bike) throw new AppError('Bike not found', 404);
    res.json({ bike: formatBike(bike) });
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

    if (!userId) throw new AppError('Unauthorized', 401);

    const existing = await prisma.bike.findUnique({
      where: { bikeNumber: validated.bikeNumber.trim() },
    });

    if (existing) {
      throw new AppError(`Bike with number ${validated.bikeNumber} already exists`, 409);
    }

    if (validated.branchId) {
      const branch = await prisma.branch.findUnique({ where: { id: validated.branchId } });
      if (!branch) throw new AppError('Selected branch not found', 404);
    }

    const bike = await prisma.bike.create({
      data: {
        name: validated.name.trim(),
        brand: validated.brand?.trim() || null,
        category: validated.category || 'COMMUTER',
        modelYear: validated.modelYear || null,
        description: validated.description?.trim() || null,
        imageUrl: validated.imageUrl || null,
        pricePerHour: validated.pricePerHour,
        pricePerDay: validated.pricePerDay || validated.pricePerHour * 8,
        bikeNumber: validated.bikeNumber.trim(),
        ownerId: userId,
        branchId: validated.branchId || null,
        available: false,
        isVerified: false,
        verificationStatus: 'UNVERIFIED',
        status: 'AVAILABLE',
      },
      include: {
        branch: { select: { id: true, name: true, city: true, address: true } },
      },
    });

    res.status(201).json({
      message: 'Bike listed! Please upload ownership document to complete verification.',
      bike: formatBike(bike),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateBike(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bikeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const userId = req.user?.id || req.user?.userId;
    const userRole = (req.user?.role || '').toLowerCase();
    const validated = UpdateBikeSchema.parse(req.body);

    const bike = await prisma.bike.findUnique({ where: { id: bikeId } });
    if (!bike) throw new AppError('Bike not found', 404);

    if (!['admin', 'staff'].includes(userRole) && bike.ownerId !== userId) {
      throw new AppError('Not authorized to edit this bike', 403);
    }

    if (validated.branchId) {
      const branch = await prisma.branch.findUnique({ where: { id: validated.branchId } });
      if (!branch) throw new AppError('Selected branch not found', 404);
    }

    let nextAvailable = bike.available;
    if (validated.status) {
      if (validated.status === 'MAINTENANCE' || validated.status === 'RENTED' || validated.status === 'RESERVED') {
        nextAvailable = false;
      } else if (validated.status === 'AVAILABLE') {
        nextAvailable = bike.isVerified && !bike.currentRentedById;
      }
    }

    const updated = await prisma.bike.update({
      where: { id: bikeId },
      data: {
        ...(validated.name !== undefined ? { name: validated.name.trim() } : {}),
        ...(validated.brand !== undefined ? { brand: validated.brand } : {}),
        ...(validated.category !== undefined ? { category: validated.category } : {}),
        ...(validated.modelYear !== undefined ? { modelYear: validated.modelYear } : {}),
        ...(validated.description !== undefined ? { description: validated.description } : {}),
        ...(validated.imageUrl !== undefined ? { imageUrl: validated.imageUrl || null } : {}),
        ...(validated.pricePerHour !== undefined ? { pricePerHour: validated.pricePerHour } : {}),
        ...(validated.pricePerDay !== undefined ? { pricePerDay: validated.pricePerDay } : {}),
        ...(validated.branchId !== undefined ? { branchId: validated.branchId } : {}),
        ...(validated.status !== undefined ? { status: validated.status, available: nextAvailable } : {}),
      },
      include: {
        branch: { select: { id: true, name: true, city: true, address: true } },
      },
    });

    await safeCacheDel(CACHE_AVAILABLE_BIKES);
    res.json({ message: 'Bike updated successfully', bike: formatBike(updated) });
  } catch (err) {
    next(err);
  }
}

export async function verifyOwnership(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bikeId = req.body?.bikeId;
    const userId = req.user?.id || req.user?.userId;
    const userRole = (req.user?.role || '').toLowerCase();

    if (!req.file) throw new AppError('Document image required', 400);
    if (!bikeId) {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      throw new AppError('Bike ID required', 400);
    }

    const bike = await prisma.bike.findUnique({ where: { id: bikeId } });
    if (!bike || (bike.ownerId !== userId && userRole !== 'admin')) {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      throw new AppError('Bike not found or unauthorized', 404);
    }

    const owner = await prisma.user.findUnique({ where: { id: bike.ownerId } });
    const targetName = (owner?.username || '').toUpperCase();
    const plateNumber = (bike.bikeNumber || '').toUpperCase().trim();

    let extractedText = '';
    try {
      const {
        data: { text },
      } = await Tesseract.recognize(req.file.path, 'eng');
      extractedText = (text || '').toUpperCase();
    } catch (ocrErr: any) {
      console.warn('[OCR] Bike ownership warning:', ocrErr.message);
    }

    const hasNameMatch = targetName.length > 0 && extractedText.includes(targetName);
    const hasPlateMatch = plateNumber.length > 0 && extractedText.includes(plateNumber);
    const isMatch = hasNameMatch || hasPlateMatch;

    const updatedBike = await prisma.bike.update({
      where: { id: bikeId },
      data: {
        ownershipDocument: req.file.filename,
        isVerified: isMatch,
        verificationStatus: isMatch ? 'VERIFIED' : 'PENDING',
        available: isMatch,
      },
      include: {
        branch: { select: { id: true, name: true, city: true, address: true } },
      },
    });

    await safeCacheDel(CACHE_AVAILABLE_BIKES);
    if (isMatch) {
      await safePublish('bike_events', {
        action: 'verified',
        bikeId: updatedBike.id,
        ownerId: bike.ownerId,
        message: `Bike "${updatedBike.name}" has been verified and is available for rent!`,
        timestamp: Date.now(),
      });
    }

    res.json({
      status: isMatch ? 'verified' : 'pending',
      message: isMatch
        ? 'Ownership Verified! Your bike is now visible to renters.'
        : 'Document submitted! Sent for Admin manual review.',
      bike: formatBike(updatedBike),
    });
  } catch (err) {
    next(err);
  }
}

export async function reviewBikeVerification(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bikeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const status = z.enum(['VERIFIED', 'REJECTED', 'PENDING']).parse(req.body?.status);

    const updated = await prisma.bike.update({
      where: { id: bikeId },
      data: {
        verificationStatus: status,
        isVerified: status === 'VERIFIED',
        available: status === 'VERIFIED',
      },
    });

    await safeCacheDel(CACHE_AVAILABLE_BIKES);
    res.json({ message: `Bike verification set to ${status.toLowerCase()}`, bike: formatBike(updated) });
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
    if (!userId) throw new AppError('Unauthorized', 401);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);

    if (!user.isVerified) {
      res.status(403).json({
        error: 'Identity not verified. Please upload your driver’s license first.',
        verificationStatus: (user.verificationStatus || '').toLowerCase(),
      });
      return;
    }

    const now = new Date();
    const defaultEnd = new Date(now.getTime() + 2 * 60 * 60 * 1000);

    const result = await prisma.$transaction(async (tx) => {
      const targetBike = await tx.bike.findUnique({ where: { id: validated.bikeId } });
      if (!targetBike || !targetBike.available || targetBike.currentRentedById || targetBike.status === 'MAINTENANCE') {
        throw new AppError('Bike not found or already rented', 400);
      }

      const conflict = await tx.booking.findFirst({
        where: {
          bikeId: validated.bikeId,
          status: { in: ['CONFIRMED', 'ACTIVE'] },
          startTime: { lt: defaultEnd },
          endTime: { gt: now },
        },
      });
      if (conflict) {
        throw new AppError('Bike has an overlapping scheduled booking', 409);
      }

      const bike = await tx.bike.update({
        where: { id: validated.bikeId },
        data: {
          available: false,
          status: 'RENTED',
          currentRentedById: userId,
        },
      });

      const booking = await tx.booking.create({
        data: {
          userId,
          bikeId: validated.bikeId,
          startTime: now,
          endTime: defaultEnd,
          startedAt: now,
          confirmedAt: now,
          totalPrice: Number(targetBike.pricePerHour) * 2,
          status: 'ACTIVE',
          notes: 'Quick instant rental',
        },
      });

      return { bike, booking };
    });

    await safeCacheDel(CACHE_AVAILABLE_BIKES);
    await safePublish('bike_events', {
      action: 'rented',
      bikeId: result.bike.id,
      renterId: userId,
      message: `Bike "${result.bike.name}" has been rented by ${user.username}.`,
      timestamp: Date.now(),
    });

    res.json({
      message: 'Bike rented successfully',
      bike: formatBike(result.bike),
      booking: result.booking,
    });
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
    if (!userId) throw new AppError('Unauthorized', 401);

    const updatedBike = await prisma.$transaction(async (tx) => {
      const bike = await tx.bike.findUnique({ where: { id: validated.bikeId } });
      if (!bike) throw new AppError('Bike not found', 404);
      if (bike.currentRentedById !== userId) {
        throw new AppError('You are not the active renter of this bike', 403);
      }

      const activeBooking = await tx.booking.findFirst({
        where: {
          bikeId: validated.bikeId,
          userId,
          status: 'ACTIVE',
        },
        orderBy: { createdAt: 'desc' },
      });

      const now = new Date();
      if (activeBooking) {
        const hours = Math.max(
          1,
          Math.ceil((now.getTime() - activeBooking.startTime.getTime()) / (1000 * 60 * 60))
        );
        await tx.booking.update({
          where: { id: activeBooking.id },
          data: {
            status: 'COMPLETED',
            actualReturn: now,
            totalPrice: hours * Number(bike.pricePerHour),
          },
        });
      }

      return tx.bike.update({
        where: { id: validated.bikeId },
        data: {
          available: true,
          status: 'AVAILABLE',
          currentRentedById: null,
        },
      });
    });

    await safeCacheDel(CACHE_AVAILABLE_BIKES);
    await safePublish('bike_events', {
      action: 'returned',
      bikeId: updatedBike.id,
      userId,
      message: `Bike "${updatedBike.name}" has been returned and is available again.`,
      timestamp: Date.now(),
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
    const userRole = (req.user?.role || '').toLowerCase();

    if (!bikeId) throw new AppError('Bike ID is required', 400);

    const bike = await prisma.bike.findUnique({ where: { id: bikeId } });
    if (!bike) throw new AppError('Bike not found', 404);

    if (bike.ownerId !== userId && userRole !== 'admin') {
      throw new AppError('Not authorized to delete this bike', 403);
    }

    if (bike.currentRentedById) {
      throw new AppError('Cannot delete: bike is currently rented', 400);
    }

    const activeBooking = await prisma.booking.findFirst({
      where: { bikeId, status: { in: ['PENDING', 'CONFIRMED', 'ACTIVE'] } },
    });
    if (activeBooking) {
      throw new AppError('Cannot delete: bike has active or upcoming bookings', 400);
    }

    await prisma.bike.delete({ where: { id: bikeId } });
    await safeCacheDel(CACHE_AVAILABLE_BIKES);

    res.json({ message: 'Bike deleted successfully' });
  } catch (err) {
    next(err);
  }
}
