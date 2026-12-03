export type BikeCategory = 'COMMUTER' | 'SPORTS' | 'CRUISER' | 'ELECTRIC' | 'SCOOTER' | 'MOUNTAIN';
export type BikeStatus = 'AVAILABLE' | 'RENTED' | 'MAINTENANCE' | 'RESERVED';
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface UserProfile {
  id: string;
  userId?: string;
  email: string;
  username: string;
  role: 'customer' | 'renter' | 'owner' | 'staff' | 'admin';
  fullName?: string | null;
  phone?: string | null;
  address?: string | null;
  licenseNumber?: string | null;
  emergencyContact?: string | null;
  isVerified?: boolean;
  verificationStatus?: string;
  licenseImage?: string | null;
  createdAt?: string;
  exp?: number;
}

export interface Branch {
  id: string;
  name: string;
  city: string;
  address: string;
  phone?: string | null;
  openingHours?: string | null;
  isActive: boolean;
  _count?: {
    bikes: number;
  };
}

export interface Bike {
  _id: string;
  id: string;
  name: string;
  brand?: string | null;
  category?: BikeCategory;
  modelYear?: number | null;
  description?: string | null;
  imageUrl?: string | null;
  bikeNumber: string;
  pricePerHour: number;
  pricePerDay?: number;
  available: boolean;
  status: BikeStatus;
  isVerified: boolean;
  verificationStatus: string;
  ownershipDocument?: string | null;
  rentedBy?: string | null;
  ownerId?: string;
  branchId?: string | null;
  branch?: {
    id: string;
    name: string;
    city: string;
    address: string;
  } | null;
  owner?: {
    id: string;
    username: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface Booking {
  id: string;
  bookingCode: string;
  startTime: string;
  endTime: string;
  actualReturn?: string | null;
  totalPrice: number;
  status: BookingStatus;
  notes?: string | null;
  cancellationReason?: string | null;
  userId: string;
  bikeId: string;
  bike?: Bike;
  user?: {
    id: string;
    username: string;
    email: string;
    phone?: string | null;
  };
  createdAt: string;
}

export interface AvailabilityResult {
  available: boolean;
  reason?: string | null;
  hours: number;
  estimatedPrice: number;
  conflictingBookings: Array<{
    id: string;
    bookingCode: string;
    startTime: string;
    endTime: string;
    status: BookingStatus;
  }>;
}

export interface ChatMessage {
  id?: string;
  _id?: string;
  bikeId: string;
  message: string;
  system?: boolean;
  sender?: {
    id?: string;
    _id?: string;
    username: string;
  } | string;
  createdAt?: string;
  timestamp?: string | number;
}

export interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  login: (newToken: string) => void;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  loading: boolean;
  API_URL: string;
}
