import { Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../config/prisma.js';
import { AuthenticatedRequest } from '../types/index.js';
import { AppError } from '../middleware/errorHandler.js';

export const CreateBranchSchema = z.object({
  name: z.string().min(2, 'Branch name must be at least 2 characters').max(100),
  city: z.string().min(2, 'City is required').max(80),
  address: z.string().min(4, 'Address is required').max(250),
  phone: z.string().max(25).optional(),
  openingHours: z.string().max(80).optional(),
});

export const UpdateBranchSchema = CreateBranchSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export async function listBranches(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : undefined;
    const activeOnly = req.query.activeOnly !== 'false';

    const branches = await prisma.branch.findMany({
      where: {
        ...(activeOnly ? { isActive: true } : {}),
        ...(city ? { city: { contains: city, mode: 'insensitive' } } : {}),
      },
      include: {
        _count: {
          select: { bikes: true },
        },
      },
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
    });

    res.json({ branches });
  } catch (err) {
    next(err);
  }
}

export async function getBranch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const branch = await prisma.branch.findUnique({
      where: { id },
      include: {
        bikes: {
          where: { available: true },
          orderBy: { createdAt: 'desc' },
        },
        _count: { select: { bikes: true } },
      },
    });

    if (!branch) throw new AppError('Branch not found', 404);
    res.json({ branch });
  } catch (err) {
    next(err);
  }
}

export async function createBranch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = CreateBranchSchema.parse(req.body);
    const userId = req.user?.id || req.user?.userId || null;

    const branch = await prisma.branch.create({
      data: {
        name: validated.name.trim(),
        city: validated.city.trim(),
        address: validated.address.trim(),
        phone: validated.phone?.trim() || null,
        openingHours: validated.openingHours?.trim() || '07:00 - 22:00',
        managerId: userId,
      },
      include: {
        _count: { select: { bikes: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'BRANCH_CREATED',
        userId,
        details: { branchId: branch.id, name: branch.name, city: branch.city },
      },
    });

    res.status(201).json({ message: 'Branch created successfully', branch });
  } catch (err) {
    next(err);
  }
}

export async function updateBranch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const validated = UpdateBranchSchema.parse(req.body);
    const userId = req.user?.id || req.user?.userId;
    const userRole = (req.user?.role || '').toLowerCase();

    const existing = await prisma.branch.findUnique({ where: { id } });
    if (!existing) throw new AppError('Branch not found', 404);

    if (!['admin', 'staff'].includes(userRole) && existing.managerId && existing.managerId !== userId) {
      throw new AppError('Not authorized to modify this branch', 403);
    }

    const branch = await prisma.branch.update({
      where: { id },
      data: {
        ...(validated.name !== undefined ? { name: validated.name.trim() } : {}),
        ...(validated.city !== undefined ? { city: validated.city.trim() } : {}),
        ...(validated.address !== undefined ? { address: validated.address.trim() } : {}),
        ...(validated.phone !== undefined ? { phone: validated.phone } : {}),
        ...(validated.openingHours !== undefined ? { openingHours: validated.openingHours } : {}),
        ...(validated.isActive !== undefined ? { isActive: validated.isActive } : {}),
      },
      include: {
        _count: { select: { bikes: true } },
      },
    });

    res.json({ message: 'Branch updated successfully', branch });
  } catch (err) {
    next(err);
  }
}

export async function deleteBranch(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const userId = req.user?.id || req.user?.userId;
    const userRole = (req.user?.role || '').toLowerCase();

    const existing = await prisma.branch.findUnique({ where: { id } });
    if (!existing) throw new AppError('Branch not found', 404);

    if (userRole !== 'admin' && existing.managerId && existing.managerId !== userId) {
      throw new AppError('Not authorized to delete this branch', 403);
    }

    await prisma.branch.delete({ where: { id } });
    res.json({ message: 'Branch deleted successfully' });
  } catch (err) {
    next(err);
  }
}
