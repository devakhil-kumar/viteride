import { Response } from "express";
import { AuthRequest } from "../../shared/types/index.js";
import { Notification } from "./notification.model.js";

// ─── GET /api/customer/notifications ───────────────────────────────────────────
// Returns: Array of notifications for the logged-in customer
export const getCustomerNotifications = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    // Sirf login kiye hue customer ki notifications nikalenge, latest pehle (-1)
    const notifications = await Notification.find({ userId: req.user?._id })
      .sort({ createdAt: -1 })
      .limit(50); // Safe limit taaki database par load na pade

    return res.status(200).json({
      success: true,
      count: notifications.length,
      notifications,
    });
  } catch (error) {
    console.error("Error fetching notifications:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ─── PATCH /api/customer/notifications/read-all ───────────────────────────────
// Marks all unread notifications as read for the customer
export const markAllAsRead = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    await Notification.updateMany(
      { userId: req.user?._id, isRead: false },
      { $set: { isRead: true } },
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("Error marking notifications as read:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
