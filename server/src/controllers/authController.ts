import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';

const JWT_SECRET = process.env.JWT_SECRET || 'revora_jwt_secret_dev';

export const SignupSchema = z.object({
  username: z.string().min(2, 'Username must be at least 2 characters').max(50),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['CUSTOMER', 'RENTER', 'OWNER', 'STAFF', 'ADMIN', 'renter', 'owner']).optional(),
  phone: z.string().optional(),
});

export const LoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

function normalizeRole(role?: string) {
  if (!role) return 'RENTER' as const;
  const upper = role.toUpperCase();
  if (['CUSTOMER', 'RENTER', 'OWNER', 'STAFF', 'ADMIN'].includes(upper)) {
    return upper as 'CUSTOMER' | 'RENTER' | 'OWNER' | 'STAFF' | 'ADMIN';
  }
  return 'RENTER' as const;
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
        username: validated.username,
        email: normalizedEmail,
        password: hashedPassword,
        role: normalizeRole(validated.role),
        phone: validated.phone || null,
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
      userId: user.id,
      username: user.username,
      role: roleLower,
      isVerified: user.isVerified,
    });
  } catch (err) {
    next(err);
  }
}
