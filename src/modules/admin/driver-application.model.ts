import mongoose from 'mongoose';
import {
  IDriverApplication,
  IDriverApplicationModel,
  ApplicationStatus,
  VehicleType,
} from '../../shared/types/index.js';

const driverApplicationSchema = new mongoose.Schema<IDriverApplication>({
  userId:           { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status:           { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  vehicleType:      { type: String, enum: ['auto', 'bike', 'sedan', 'suv'], required: true },
  vehicleNumber:    { type: String, required: true, trim: true, uppercase: true },
  vehicleModel:     { type: String, required: true, trim: true },
  licenseNumber:    { type: String, required: true, trim: true, uppercase: true },
  licenseImageUrl:  { type: String, default: null },
  vehicleImageUrl:  { type: String, default: null },
  rejectionReason:  { type: String, default: null },
  submittedAt:      { type: Date, default: Date.now },
  reviewedAt:       { type: Date, default: null },
  reviewedBy:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
});

export const DriverApplication = (
  mongoose.models.DriverApplication ||
  mongoose.model<IDriverApplication, IDriverApplicationModel>('DriverApplication', driverApplicationSchema)
) as IDriverApplicationModel;

// Convenience type re-export for controllers
export type { ApplicationStatus, VehicleType };
