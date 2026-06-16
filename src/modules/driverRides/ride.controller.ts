import { Response } from "express";
import { Ride } from "./ride.model.js";
import { AuthRequest } from "../../shared/types/index.js";

// ─── GET /api/rides ────────────────────────────────────────────────────────────
// Placeholder — logic baad mein add hoga

export const getRides = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    return res.status(200).json({
      message: "Coming soon",
      rides: null,
    });
  } catch (error) {
    console.error("Error fetching rides:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
