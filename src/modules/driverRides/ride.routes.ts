import express from "express";
import { getRides } from "./ride.controller.js";
import { authenticate } from "../../middleware/auth.js";

export const rideRouter = express.Router();

rideRouter.use(authenticate);

// ─── Placeholder ───────────────────────────────────────────────────────────────
rideRouter.get("/", getRides);
