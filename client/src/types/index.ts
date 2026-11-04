export interface UserProfile {
  id: string;
  userId?: string;
  email: string;
  username: string;
  role: 'customer' | 'renter' | 'owner' | 'staff' | 'admin';
  isVerified?: boolean;
  exp?: number;
}

export interface Bike {
  _id: string;
  id?: string;
  name: string;
  bikeNumber: string;
  pricePerHour: number;
  available: boolean;
  status: 'AVAILABLE' | 'RENTED' | 'MAINTENANCE' | 'RESERVED';
  isVerified: boolean;
  verificationStatus: string;
  ownershipDocument?: string | null;
  rentedBy?: string | null;
  ownerId?: string;
  createdAt?: string;
  updatedAt?: string;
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
  loading: boolean;
  API_URL: string;
}
