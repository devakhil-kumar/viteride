import mongoose, { Document, Model } from "mongoose";

// ─── Interface ─────────────────────────────────────────────────────────────────

export interface ILocation {
  address: string;
  coordinates: {
    lat: number;
    lng: number;
  };
}

export interface IRide extends Document {
  customer: mongoose.Types.ObjectId;
  driver: mongoose.Types.ObjectId | null;
  pickup: ILocation;
  dropoff: ILocation;
  distanceKm: number;
  durationMin: number;
  price: number;
  status: "pending" | "accepted" | "ongoing" | "completed" | "cancelled";
  createdAt: Date;
  updatedAt: Date;
}

export interface IRideModel extends Model<IRide> {}

// ─── Schema ────────────────────────────────────────────────────────────────────

const locationSchema = new mongoose.Schema<ILocation>(
  {
    address: { type: String, required: true, trim: true },
    coordinates: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
  },
  { _id: false },
);

const rideSchema = new mongoose.Schema<IRide, IRideModel>(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    pickup: { type: locationSchema, required: true },
    dropoff: { type: locationSchema, required: true },
    distanceKm: { type: Number, default: 0 },
    durationMin: { type: Number, default: 0 },
    price: { type: Number, required: true },
    status: {
      type: String,
      enum: ["pending", "accepted", "ongoing", "completed", "cancelled"],
      default: "pending",
    },
  },
  {
    timestamps: true,
  },
);

// Index for fast driver history queries
rideSchema.index({ driver: 1, status: 1, createdAt: -1 });

// ─── Export ────────────────────────────────────────────────────────────────────

export const Ride = (mongoose.models.Ride ||
  mongoose.model<IRide, IRideModel>("Ride", rideSchema)) as IRideModel;
