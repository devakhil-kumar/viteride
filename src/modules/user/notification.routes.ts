import express from "express";
import {
  getCustomerNotifications,
  markAllAsRead,
} from "./notification.controller.js";
import { authenticate, authorize } from "../../middleware/auth.js";

export const notificationRouter = express.Router();

// Sirf customers hi dekh sakte hain apni alerts
notificationRouter.use(authenticate, authorize("customer"));

notificationRouter.get("/", getCustomerNotifications);
notificationRouter.patch("/read-all", markAllAsRead);
