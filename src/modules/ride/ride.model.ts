import mongoose, { Types } from 'mongoose';
import { IRideDocument, IRideModel, RideStatus, AppError } from '../../shared/types/index.js';

const rideSchema = new mongoose.Schema<IRideDocument, IRideModel>({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  pickup: { type: String, required: true },
  dropoff: { type: String, required: true },
  driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  status: { type: String, enum: ['requested', 'assigned', 'started', 'completed', 'cancelled'], default: 'requested' },
  distanceKm: { type: Number, default: null },
  durationMin: { type: Number, default: null },
  estimatedFare: { type: Number, default: null },
  requestedAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

rideSchema.pre('save', function setUpdatedAt(next) {
  this.updatedAt = new Date();
  next();
});

rideSchema.statics.getRides = function () {
  return this.find();
};

rideSchema.statics.findRideById = function (id: string) {
  return this.findById(id);
};

rideSchema.methods.assignDriver = function (driverId: string | Types.ObjectId): Promise<void> {
  this.driverId = driverId;
  this.status = 'assigned' as RideStatus;
  return this.save();
};

rideSchema.methods.updateStatus = function (status: string): Promise<void> {
  const valid: RideStatus[] = ['requested', 'assigned', 'started', 'completed', 'cancelled'];
  if (!valid.includes(status as RideStatus)) {
    throw new AppError('Invalid ride status', 400);
  }
  this.status = status as RideStatus;
  return this.save();
};

export const Ride = (mongoose.models.Ride || mongoose.model<IRideDocument, IRideModel>('Ride', rideSchema)) as IRideModel;
