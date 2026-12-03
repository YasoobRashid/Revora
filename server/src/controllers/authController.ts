import fs from 'fs';
import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Tesseract from 'tesseract.js';
import { z } from 'zod';
import prisma from '../config/prisma.js';
import { AuthenticatedRequest } from '../types/index.js';
import { AppError } from '../middleware/errorHandler.js';

const JWT_SECRET = process.env.JWT_SECRET || 'revora_jwt_secret_dev';

export const SignupSchema = z.object({
  username: z.string().min(2, 'Username must be at least 2 characters').max(50),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['CUSTOMER', 'RENTER', 'OWNER', 'customer', 'renter', 'owner']).optional(),
  fullName: z.string().min(2).max(100).optional(),
  phone: z.string().min(6).max(20).optional(),
});

export const LoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const UpdateProfileSchema = z.object({
  username: z.string().min(2).max(50).optional(),
  fullName: z.string().max(100).nullable().optional(),
  phone: z.string().max(20).nullable().optional(),
  address: z.string().max(250).nullable().optional(),
  licenseNumber: z.string().max(50).nullable().optional(),
  emergencyContact: z.string().max(100).nullable().optional(),
});

export const VerificationReviewSchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED', 'PENDING']),
});

function normalizeSignupRole(role?: string) {
  if (!role) return 'RENTER' as const;
  const upper = role.toUpperCase();
  if (upper === 'CUSTOMER' || upper === 'RENTER' || upper === 'OWNER') {
    return upper;
  }
  return 'RENTER' as const;
}

function serializeUser(user: any) {
  return {
    id: user.id,
    userId: user.id,
    username: user.username,
    email: user.email,
    role: user.role.toLowerCase(),
    fullName: user.fullName,
    phone: user.phone,
    address: user.address,
    licenseNumber: user.licenseNumber,
    emergencyContact: user.emergencyContact,
    isVerified: user.isVerified,
    verificationStatus: (user.verificationStatus || 'UNVERIFIED').toLowerCase(),
    licenseImage: user.licenseImage,
    createdAt: user.createdAt,
  };
}

export async function signup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = SignupSchema.parse(req.body);
    const normalizedEmail = validated.email.toLowerCase().trim();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new AppError('Email already registered', 409);
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(validated.password, salt);

    const user = await prisma.user.create({
      data: {
        username: validated.username.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: normalizeSignupRole(validated.role),
        fullName: validated.fullName?.trim() || null,
        phone: validated.phone?.trim() || null,
      },
    });

    res.status(201).json({
      message: 'Signup successful',
      userId: user.id,
      username: user.username,
      role: user.role.toLowerCase(),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = LoginSchema.parse(req.body);
    const normalizedEmail = validated.email.toLowerCase().trim();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    const isMatch = await bcrypt.compare(validated.password, user.password);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401);
    }

    const roleLower = user.role.toLowerCase();

    const token = jwt.sign(
      {
        id: user.id,
        userId: user.id,
        email: user.email,
        username: user.username,
        role: roleLower,
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      message: 'Login successful',
      token,
      ...serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function getProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id || req.user?.userId;
    if (!userId) throw new AppError('Unauthorized', 401);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        _count: {
          select: {
            bookings: true,
            ownedBikes: true,
          },
        },
      },
    });

    if (!user) throw new AppError('User not found', 404);

    res.json({
      user: serializeUser(user),
      stats: {
        totalBookings: user._count.bookings,
        totalOwnedBikes: user._count.ownedBikes,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user?.id || req.user?.userId;
    if (!userId) throw new AppError('Unauthorized', 401);

    const validated = UpdateProfileSchema.parse(req.body);

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(validated.username !== undefined ? { username: validated.username.trim() } : {}),
        ...(validated.fullName !== undefined ? { fullName: validated.fullName } : {}),
        ...(validated.phone !== undefined ? { phone: validated.phone } : {}),
        ...(validated.address !== undefined ? { address: validated.address } : {}),
        ...(validated.licenseNumber !== undefined ? { licenseNumber: validated.licenseNumber } : {}),
        ...(validated.emergencyContact !== undefined
          ? { emergencyContact: validated.emergencyContact }
          : {}),
      },
    });

    res.json({
      message: 'Profile updated successfully',
      user: serializeUser(updated),
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadLicense(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userRole = (req.user?.role || '').toLowerCase();
    if (!['renter', 'customer'].includes(userRole)) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      throw new AppError("Access denied. Only renters/customers need driver's license verification.", 403);
    }

    if (!req.file) {
      throw new AppError('No license image file uploaded', 400);
    }

    const userId = req.user?.id || req.user?.userId;
    if (!userId) throw new AppError('Unauthorized', 401);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);

    let extractedText = '';
    try {
      const {
        data: { text },
      } = await Tesseract.recognize(req.file.path, 'eng');
      extractedText = text || '';
    } catch (ocrErr: any) {
      console.warn('[OCR] License scan warning:', ocrErr.message);
    }

    const scanned = extractedText.toLowerCase();
    const matchUsername = scanned.includes(user.username.toLowerCase());
    const matchFullName = user.fullName ? scanned.includes(user.fullName.toLowerCase()) : false;
    const isMatch = scanned.length > 0 && (matchUsername || matchFullName);

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        licenseImage: req.file.filename,
        isVerified: isMatch,
        verificationStatus: isMatch ? 'VERIFIED' : 'PENDING',
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'USER_LICENSE_UPLOAD',
        userId,
        details: {
          status: updatedUser.verificationStatus,
          filename: req.file.filename,
        },
      },
    });

    res.status(200).json({
      message: updatedUser.isVerified
        ? 'Identity Verified Successfully!'
        : 'Could not auto-verify name. Marked for manual review.',
      status: updatedUser.verificationStatus.toLowerCase(),
      isVerified: updatedUser.isVerified,
      user: serializeUser(updatedUser),
    });
  } catch (err) {
    next(err);
  }
}

export async function reviewUserVerification(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetUserId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const validated = VerificationReviewSchema.parse(req.body);

    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: {
        verificationStatus: validated.status,
        isVerified: validated.status === 'VERIFIED',
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'USER_VERIFICATION_REVIEWED',
        userId: req.user?.id || null,
        details: { targetUserId, status: validated.status },
      },
    });

    res.json({
      message: `User verification updated to ${validated.status.toLowerCase()}`,
      user: serializeUser(updated),
    });
  } catch (err) {
    next(err);
  }
}
