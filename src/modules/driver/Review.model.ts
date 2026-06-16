import mongoose, { Document } from "mongoose";

// ─── Interface ─────────────────────────────────────────────────────────────────

export interface IReview extends Document {
  driver: mongoose.Types.ObjectId; // who was reviewed
  customer: mongoose.Types.ObjectId; // who gave the review
  ride: mongoose.Types.ObjectId; // which ride it was for
  rating: number; // 1–5
  comment: string | null;
  createdAt: Date;
}

// ─── Schema ────────────────────────────────────────────────────────────────────

const reviewSchema = new mongoose.Schema<IReview>(
  {
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    ride: { type: mongoose.Schema.Types.ObjectId, ref: "Ride", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: null, trim: true },
  },
  {
    timestamps: true,
  },
);

// One review per ride (customer can't review same ride twice)
reviewSchema.index({ ride: 1, customer: 1 }, { unique: true });

// ─── Export ────────────────────────────────────────────────────────────────────

export const Review =
  mongoose.models.Review || mongoose.model<IReview>("Review", reviewSchema);
