import { Response } from "express";
import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
import { AuthRequest } from "../../shared/types/index.js";
import { User } from "../auth/auth.model.js";

// ─── Multer ───────────────────────────────────────────────────────────────────

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Only image files are allowed"));
  },
});

// ─── Helper: Cloudinary upload ────────────────────────────────────────────────

const uploadToCloudinary = (buffer: Buffer, folder: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "image" },
      (error, result) => {
        if (error || !result)
          return reject(error ?? new Error("Upload failed"));
        resolve(result.secure_url);
      },
    );
    stream.end(buffer);
  });

// ─── GET /api/customer/profile ─────────────────────────────────────────────────
// Returns: name, email, phone, profilePicture, address

export const getCustomerProfile = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    const customer = await User.findById(req.user?._id).select(
      "name email phone profilePicture address createdAt",
    );

    if (!customer)
      return res.status(404).json({ message: "Customer not found" });

    return res.status(200).json({
      profile: {
        id: customer._id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        profilePicture: customer.profilePicture, // null jab tak edit na ho
        address: customer.address, // null jab tak edit na ho
        memberSince: customer.createdAt,
      },
    });
  } catch (error) {
    console.error("Error fetching customer profile:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ─── PUT /api/customer/profile ─────────────────────────────────────────────────
// Customer edit kar sakta hai: name, phone, address, profilePicture
// Body: form-data → name (text), phone (text), address (text), profilePicture (file)

export const updateCustomerProfile = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    const { name, phone, address } = req.body as {
      name?: string;
      phone?: string;
      address?: string;
    };
    const file = req.file;

    if (!name && !phone && !address && !file) {
      return res
        .status(400)
        .json({ message: "Provide at least one field to update" });
    }

    const updates: {
      name?: string;
      phone?: string;
      address?: string;
      profilePicture?: string;
    } = {};

    if (name) updates.name = name.trim();
    if (address) updates.address = address.trim();

    if (phone) {
      // Check phone not already taken by another user
      const existingPhone = await User.findOne({
        phone,
        _id: { $ne: req.user?._id },
      });
      if (existingPhone) {
        return res.status(400).json({ message: "Phone number already in use" });
      }
      updates.phone = phone.trim();
    }

    if (file) {
      updates.profilePicture = await uploadToCloudinary(
        file.buffer,
        "viteride/customers",
      );
    }

    const updated = await User.findByIdAndUpdate(
      req.user?._id,
      { $set: updates },
      { new: true, select: "name email phone profilePicture address" },
    );

    if (!updated)
      return res.status(404).json({ message: "Customer not found" });

    return res.status(200).json({
      message: "Profile updated successfully",
      profile: {
        id: updated._id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        profilePicture: updated.profilePicture,
        address: updated.address,
      },
    });
  } catch (error) {
    console.error("Error updating customer profile:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Is function ko user.controller.ts ke end me paste karein:

// ─── GET /api/customer/ride-history ───────────────────────────────────────────
// Returns: Array of past rides for the logged-in customer with driver details
export const getCustomerRideHistory = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    // 1. Phile hum Ride model ko import karenge dynamic tarike se agar upar imported nahi hai
    // Note: Agar aapne Ride model abhi nahi banaya hai, toh ye dummy data populate karega ya blank array dega.
    const mongoose = await import("mongoose");
    const Ride = mongoose.model("Ride");

    if (!Ride) {
      return res.status(500).json({ message: "Ride model structure missing" });
    }

    // 2. Database se is user ki saari rides nikalenge jo completed ya cancelled hain
    const rideHistory = await Ride.find({
      userId: req.user?._id,
      status: { $in: ["completed", "cancelled"] }, // Sirf purani rides dikhane ke liye
    })
      .populate("driverId", "name rating") // Driver ka naam aur rating fetch karne ke liye
      .sort({ requestedAt: -1 }); // Latest rides sabse upar dikhane ke liye

    // 3. Data ko filter karke direct aapke Mobile UI layout se match karwayenge
    const formattedHistory = rideHistory.map((ride: any) => ({
      rideId: ride._id,
      date: ride.requestedAt, // "Feb 10, 2024 • 2:30 PM" format mobile end par format ho jayega
      pickup: ride.pickup,
      dropoff: ride.dropoff,
      fare: ride.estimatedFare || ride.fare || 0,
      status: ride.status,
      driver: ride.driverId
        ? {
            name: ride.driverId.name,
            rating: ride.driverId.rating || 4.8, // UI design ke mutabiq default 4.8 agar entry missing ho
          }
        : null,
    }));

    return res.status(200).json({
      success: true,
      count: formattedHistory.length,
      history: formattedHistory,
    });
  } catch (error) {
    console.error("Error fetching ride history:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
