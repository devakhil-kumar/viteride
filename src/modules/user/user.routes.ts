import express from "express";
import {
  getCustomerProfile,
  getCustomerRideHistory,
  updateCustomerProfile,
  upload,
} from "./user.controller.js";
import { authenticate, authorize } from "../../middleware/auth.js";

export const customerRouter = express.Router();

customerRouter.use(authenticate, authorize("customer"));

customerRouter.get("/profile", getCustomerProfile);
customerRouter.put(
  "/profile",
  upload.single("profilePicture"),
  updateCustomerProfile,
);
customerRouter.get("/ride-history", getCustomerRideHistory);
