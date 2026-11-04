import { Request } from 'express';

export type UserRole = 'CUSTOMER' | 'RENTER' | 'OWNER' | 'STAFF' | 'ADMIN';

export interface AuthUserPayload {
  id: string;
  userId: string;
  email: string;
  username: string;
  role: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUserPayload;
}
