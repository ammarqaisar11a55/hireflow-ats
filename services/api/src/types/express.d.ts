import type { Types } from 'mongoose';
import type { Role } from '../domain/constants.js';

export interface AuthContext {
  userId: Types.ObjectId;
  role: Role;
  organizationId: Types.ObjectId | null;
  email: string;
  name: string;
  sessionId?: string;
}

declare global {
   
  namespace Express {
    interface Request {
      auth?: AuthContext;
      requestId?: string;
    }
  }
}

export {};
