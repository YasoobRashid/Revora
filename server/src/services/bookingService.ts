import { BookingStatus } from '@prisma/client';
import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { safeCacheDel, safePublish } from '../utils/redis.js';

const CACHE_AVAILABLE_BIKES = 'available_bikes';

export const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function calculateBookingPricing(
  startTime: Date,
  endTime: Date,
  pricePerHour: number,
  pricePerDay?: number | null
) {
  const diffMs = endTime.getTime() - startTime.getTime();
  const hours = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));

  let totalPrice = hours * pricePerHour;
  if (pricePerDay && hours >= 8) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    const dayBased = days * pricePerDay + Math.min(remHours * pricePerHour, pricePerDay);
    if (dayBased > 0 && dayBased < totalPrice) {
      totalPrice = dayBased;
    }
  }

  return {
    hours,
    totalPrice: Number(totalPrice.toFixed(2)),
  };
}

export async function checkBikeAvailability(
  bikeId: string,
  startTime: Date,
  endTime: Date
) {
  if (startTime >= endTime) {
    throw new AppError('End time must be after start time', 400);
  }

  const bike = await prisma.bike.findUnique({
    where: { id: bikeId },
    include: {
      branch: { select: { id: true, name: true, city: true, address: true } },
    },
  });

  if (!bike) {
    throw new AppError('Bike not found', 404);
  }

  if (bike.status === 'MAINTENANCE' || !bike.isVerified) {
    return {
      available: false,
      reason:
        bike.status === 'MAINTENANCE'
          ? 'Bike is currently undergoing maintenance'
          : 'Bike ownership is not yet verified',
      conflictingBookings: [],
      hours: 0,
      estimatedPrice: 0,
    };
  }

  const conflicts = await prisma.booking.findMany({
    where: {
      bikeId,
      status: { in: ['PENDING', 'CONFIRMED', 'ACTIVE'] },
      startTime: { lt: endTime },
      endTime: { gt: startTime },
    },
    select: {
      id: true,
      bookingCode: true,
      startTime: true,
      endTime: true,
      status: true,
    },
  });

  const pricing = calculateBookingPricing(
    startTime,
    endTime,
    Number(bike.pricePerHour),
    bike.pricePerDay ? Number(bike.pricePerDay) : null
  );

  return {
    available: conflicts.length === 0,
    reason: conflicts.length > 0 ? 'Bike is already booked for this time window' : null,
    conflictingBookings: conflicts,
    hours: pricing.hours,
    estimatedPrice: pricing.totalPrice,
  };
}

export async function createBooking(params: {
  userId: string;
  bikeId: string;
  startTime: Date;
  endTime: Date;
  notes?: string;
}) {
  const { userId, bikeId, startTime, endTime, notes } = params;

  if (startTime >= endTime) {
    throw new AppError('End time must be after start time', 400);
  }

  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  if (startTime < fiveMinutesAgo) {
    throw new AppError('Pickup time cannot be in the past', 400);
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError('User not found', 404);

  if (!user.isVerified) {
    throw new AppError("Identity not verified. Please upload your driver's license first.", 403);
  }

  const booking = await prisma.$transaction(async (tx) => {
    const bike = await tx.bike.findUnique({ where: { id: bikeId } });
    if (!bike) throw new AppError('Bike not found', 404);
    if (!bike.isVerified) throw new AppError('Bike is not verified for booking yet', 400);
    if (bike.status === 'MAINTENANCE') {
      throw new AppError('Bike is currently under maintenance', 400);
    }

    const overlapping = await tx.booking.findFirst({
      where: {
        bikeId,
        status: { in: ['PENDING', 'CONFIRMED', 'ACTIVE'] },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });

    if (overlapping) {
      throw new AppError(
        'Selected time window conflicts with an existing booking. Please choose different dates/times.',
        409
      );
    }

    const pricing = calculateBookingPricing(
      startTime,
      endTime,
      Number(bike.pricePerHour),
      bike.pricePerDay ? Number(bike.pricePerDay) : null
    );

    const created = await tx.booking.create({
      data: {
        userId,
        bikeId,
        startTime,
        endTime,
        totalPrice: pricing.totalPrice,
        status: 'PENDING',
        notes: notes?.trim() || null,
      },
      include: {
        bike: {
          include: {
            branch: { select: { id: true, name: true, city: true, address: true } },
            owner: { select: { id: true, username: true, email: true } },
          },
        },
        user: { select: { id: true, username: true, email: true, phone: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        action: 'BOOKING_CREATED',
        userId,
        details: {
          bookingId: created.id,
          bookingCode: created.bookingCode,
          bikeId,
          totalPrice: pricing.totalPrice,
        },
      },
    });

    return created;
  });

  await safePublish('bike_events', {
    action: 'booked',
    bikeId,
    bookingId: booking.id,
    message: `New booking (${booking.bookingCode}) requested for "${booking.bike.name}".`,
    timestamp: Date.now(),
  });

  return booking;
}

export async function transitionBookingStatus(params: {
  bookingId: string;
  nextStatus: BookingStatus;
  actorId: string;
  actorRole: string;
  reason?: string;
}) {
  const { bookingId, nextStatus, actorId, actorRole, reason } = params;
  const role = actorRole.toLowerCase();

  const updated = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { bike: true, user: { select: { id: true, username: true } } },
    });

    if (!booking) throw new AppError('Booking not found', 404);

    const isRenter = booking.userId === actorId;
    const isOwner = booking.bike.ownerId === actorId;
    const isAdminOrStaff = role === 'admin' || role === 'staff';

    if (!isRenter && !isOwner && !isAdminOrStaff) {
      throw new AppError('You are not authorized to modify this booking', 403);
    }

    const allowed = ALLOWED_TRANSITIONS[booking.status] || [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(
        `Invalid booking transition from ${booking.status} to ${nextStatus}`,
        400
      );
    }

    if (nextStatus === 'CONFIRMED' && !isOwner && !isAdminOrStaff) {
      throw new AppError('Only the bike owner, staff, or admin can confirm a booking', 403);
    }

    const now = new Date();
    const updateData: any = { status: nextStatus };

    if (nextStatus === 'CONFIRMED') {
      updateData.confirmedAt = now;
    }

    if (nextStatus === 'CANCELLED') {
      updateData.cancelledAt = now;
      updateData.cancellationReason = reason?.trim() || 'Cancelled by user';
    }

    if (nextStatus === 'ACTIVE') {
      if (booking.bike.status === 'RENTED' && booking.bike.currentRentedById !== booking.userId) {
        throw new AppError('Bike is currently rented out on another active trip', 409);
      }
      updateData.startedAt = now;
      await tx.bike.update({
        where: { id: booking.bikeId },
        data: {
          available: false,
          status: 'RENTED',
          currentRentedById: booking.userId,
        },
      });
    }

    if (nextStatus === 'COMPLETED') {
      updateData.actualReturn = now;
      await tx.bike.update({
        where: { id: booking.bikeId },
        data: {
          available: booking.bike.isVerified,
          status: 'AVAILABLE',
          currentRentedById: null,
        },
      });
    }

    const saved = await tx.booking.update({
      where: { id: bookingId },
      data: updateData,
      include: {
        bike: {
          include: {
            branch: { select: { id: true, name: true, city: true, address: true } },
            owner: { select: { id: true, username: true, email: true } },
          },
        },
        user: { select: { id: true, username: true, email: true, phone: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        action: `BOOKING_${nextStatus}`,
        userId: actorId,
        details: {
          bookingId: saved.id,
          fromStatus: booking.status,
          toStatus: nextStatus,
          reason: reason || null,
        },
      },
    });

    return saved;
  });

  await safeCacheDel(CACHE_AVAILABLE_BIKES);
  await safePublish('bike_events', {
    action: `booking_${nextStatus.toLowerCase()}`,
    bikeId: updated.bikeId,
    bookingId: updated.id,
    message: `Booking ${updated.bookingCode} for "${updated.bike.name}" is now ${nextStatus}.`,
    timestamp: Date.now(),
  });

  return updated;
}
