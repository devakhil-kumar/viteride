import { Request } from "express";
import { Document, Model, Types } from "mongoose";

// ── Custom Error ────────────────────────────────────────────────
export class AppError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "AppError";
  }
}

// ── Ride ────────────────────────────────────────────────────────
export type RideStatus =
  | "requested"
  | "assigned"
  | "started"
  | "completed"
  | "cancelled";

export interface IRide {
  userId: Types.ObjectId;
  pickup: string;
  dropoff: string;
  driverId: Types.ObjectId | null;
  status: RideStatus;
  distanceKm?: number;
  durationMin?: number;
  estimatedFare?: number;
  requestedAt: Date;
  updatedAt: Date;
}

export interface IRideMethods {
  assignDriver(driverId: string | Types.ObjectId): Promise<void>;
  updateStatus(status: string): Promise<void>;
}

export interface IRideStatics {
  getRides(): ReturnType<Model<IRide>["find"]>;
  findRideById(id: string): ReturnType<Model<IRide>["findById"]>;
}

export type IRideDocument = IRide & IRideMethods & Document;
export type IRideModel = Model<IRide, Record<string, never>, IRideMethods> &
  IRideStatics;

// ── User ────────────────────────────────────────────────────────
// ── User ────────────────────────────────────────────────────────
export interface IUser extends Document {
  name: string;
  phone: string;
  email?: string;
  role: "customer" | "driver" | "superadmin"; // 'user' ko 'customer' se replace kar diya
  isBanned: boolean;
  isVerified: boolean;
  createdAt: Date;
}

export interface IUserStatics {
  createUser(data: {
    name: string;
    phone: string;
    email?: string;
    role?: "customer" | "driver" | "superadmin"; // Yahan bhi update kiya
  }): Promise<IUser>;
}

export type IUserModel = Model<IUser> & IUserStatics;

// ── Auth ────────────────────────────────────────────────────────
export interface IAuthUser {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  role: "customer" | "driver" | "superadmin"; // Yahan bhi replace kar diya
  isBanned?: boolean;
  isVerified?: boolean;
}

// ── Driver Application ───────────────────────────────────────────
export type ApplicationStatus = "pending" | "approved" | "rejected";
export type VehicleType = "auto" | "bike" | "sedan" | "suv";

export interface IDriverApplication extends Document {
  userId: Types.ObjectId;
  status: ApplicationStatus;
  vehicleType: VehicleType;
  vehicleNumber: string;
  vehicleModel: string;
  licenseNumber: string;
  licenseImageUrl?: string;
  vehicleImageUrl?: string;
  rejectionReason?: string;
  submittedAt: Date;
  reviewedAt?: Date;
  reviewedBy?: Types.ObjectId;
}

export type IDriverApplicationModel = Model<IDriverApplication>;

export interface AuthRequest extends Request {
  user?: IAuthUser;
}

export interface IJwtPayload {
  sub: string;
  iat?: number;
  exp?: number;
}
