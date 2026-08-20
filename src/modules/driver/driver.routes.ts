

import express from "express";
import {
  getDriverProfile,
  updateDriverProfile,
  getVehicles,
  addVehicle,
  activateVehicle,
  upload,
  editVehicle,
  deleteVehicle,
  goOnline,
  updateLocation,
  goOffline,
  getStatus,
  applyAsDriver,
} from "./driver.controller.js";
import { authenticate, authorize } from "../../middleware/auth.js";

export const driverRouter = express.Router();

// Apply route — for users wanting to become drivers (before driver-only guard)
driverRouter.post("/apply", authenticate, authorize("customer"), applyAsDriver);

driverRouter.use(authenticate, authorize("driver"));

// ─── Status & Location ────────────────────────────────────────────────────────
driverRouter.post("/online", goOnline);
driverRouter.post("/location", updateLocation);
driverRouter.post("/offline", goOffline);
driverRouter.get("/status", getStatus);

// ─── Profile ───────────────────────────────────────────────────────────────────
driverRouter.get("/profile", getDriverProfile);
driverRouter.put(
  "/profile",
  upload.single("profilePicture"),
  updateDriverProfile,
);

// ─── Vehicles ──────────────────────────────────────────────────────────────────
driverRouter.get("/vehicles", getVehicles);
driverRouter.post("/vehicles", addVehicle);
driverRouter.patch("/vehicles/:vehicleId", editVehicle);
driverRouter.patch("/vehicles/:vehicleId/activate", activateVehicle);
driverRouter.delete("/vehicles/:vehicleId", deleteVehicle);
