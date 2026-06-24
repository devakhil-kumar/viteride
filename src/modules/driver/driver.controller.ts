// import { Response } from "express";
// import { AuthRequest, VehicleType } from "../../shared/types/index.js";
// import {
//   setDriverOnline,
//   setDriverLocation,
//   setDriverOffline,
//   isDriverOnline,
//   getDriverLocation,
// } from "./driver.service.js";
// import { DriverApplication } from "../admin/driver-application.model.js";

// export const goOnline = async (
//   req: AuthRequest,
//   res: Response,
// ): Promise<Response> => {
//   await setDriverOnline(req.user!._id);
//   return res.json({ message: "You are now online" });
// };

// export const updateLocation = async (
//   req: AuthRequest,
//   res: Response,
// ): Promise<Response> => {
//   const { lat, lng } = req.body as { lat: number; lng: number };
//   if (lat === undefined || lng === undefined) {
//     return res.status(400).json({ message: "lat and lng are required" });
//   }
//   await setDriverLocation(req.user!._id, lat, lng);
//   return res.json({ message: "Location updated" });
// };

// export const goOffline = async (
//   req: AuthRequest,
//   res: Response,
// ): Promise<Response> => {
//   await setDriverOffline(req.user!._id);
//   return res.json({ message: "You are now offline" });
// };

// export const getStatus = async (
//   req: AuthRequest,
//   res: Response,
// ): Promise<Response> => {
//   const driverId = req.user!._id;
//   const online = await isDriverOnline(driverId);
//   const location = online ? await getDriverLocation(driverId) : null;
//   return res.json({ online, location });
// };

// export const applyAsDriver = async (
//   req: AuthRequest,
//   res: Response,
// ): Promise<Response> => {
//   const {
//     vehicleType,
//     vehicleNumber,
//     vehicleModel,
//     licenseNumber,
//     licenseImageUrl,
//     vehicleImageUrl,
//   } = req.body as {
//     vehicleType: VehicleType;
//     vehicleNumber: string;
//     vehicleModel: string;
//     licenseNumber: string;
//     licenseImageUrl?: string;
//     vehicleImageUrl?: string;
//   };

//   if (!vehicleType || !vehicleNumber || !vehicleModel || !licenseNumber) {
//     return res.status(400).json({
//       message:
//         "vehicleType, vehicleNumber, vehicleModel, licenseNumber are required",
//     });
//   }

//   const validTypes: VehicleType[] = ["auto", "bike", "sedan", "suv"];
//   if (!validTypes.includes(vehicleType)) {
//     return res
//       .status(400)
//       .json({ message: "vehicleType must be auto, bike, sedan or suv" });
//   }

//   const userId = req.user!._id;

//   // Block if a pending or approved application already exists
//   const existing = await DriverApplication.findOne({
//     userId,
//     status: { $in: ["pending", "approved"] },
//   });
//   if (existing?.status === "approved") {
//     return res
//       .status(409)
//       .json({ message: "You are already approved as a driver" });
//   }
//   if (existing?.status === "pending") {
//     return res
//       .status(409)
//       .json({ message: "Your application is already under review" });
//   }

//   const application = await DriverApplication.create({
//     userId,
//     vehicleType,
//     vehicleNumber,
//     vehicleModel,
//     licenseNumber,
//     licenseImageUrl: licenseImageUrl ?? null,
//     vehicleImageUrl: vehicleImageUrl ?? null,
//   });

//   return res
//     .status(201)
//     .json({ message: "Application submitted successfully", application });
// };

import { Response } from "express";
import { v2 as cloudinary } from "cloudinary";
import multer from "multer";
import { AuthRequest } from "../../shared/types/index.js";
import { User } from "../auth/auth.model.js";
import { Review } from "./Review.model.js";
import mongoose from "mongoose";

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

// ─── GET /api/driver/profile ───────────────────────────────────────────────────

export const getDriverProfile = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    const driver = await User.findById(req.user?._id).select(
      "name email phone profilePicture vehicles createdAt",
    );
    if (!driver) return res.status(404).json({ message: "Driver not found" });

    const reviews = await Review.find({ driver: driver._id })
      .populate("customer", "name profilePicture")
      .select("rating comment createdAt customer")
      .sort({ createdAt: -1 });

    const averageRating =
      reviews.length > 0
        ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
        : null;

    return res.status(200).json({
      profile: {
        id: driver._id,
        name: driver.name,
        email: driver.email,
        profilePicture: driver.profilePicture,
        phone: driver.phone || "N/A",
        memberSince: driver.createdAt,
        activeVehicle: driver.vehicles.find((v) => v.isActive) ?? null,
      },
      reviews: {
        averageRating: averageRating
          ? parseFloat(averageRating.toFixed(1))
          : null,
        totalReviews: reviews.length,
        list: reviews.map((r) => ({
          id: r._id,
          rating: r.rating,
          comment: r.comment,
          reviewedBy: r.customer,
          date: r.createdAt,
        })),
      },
    });
  } catch (error) {
    console.error("Error fetching driver profile:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ─── PUT /api/driver/profile ───────────────────────────────────────────────────

export const updateDriverProfile = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    const { name } = req.body as { name?: string };
    const file = req.file;

    if (!name && !file) {
      return res
        .status(400)
        .json({ message: "Provide name or profile picture to update" });
    }

    const updates: { name?: string; profilePicture?: string } = {};
    if (name) updates.name = name.trim();
    if (file) {
      updates.profilePicture = await uploadToCloudinary(
        file.buffer,
        "viteride/drivers",
      );
    }

    const updated = await User.findByIdAndUpdate(
      req.user?._id,
      { $set: updates },
      { new: true, select: "name email phone profilePicture" },
    );

    if (!updated) return res.status(404).json({ message: "Driver not found" });

    return res.status(200).json({
      message: "Profile updated successfully",
      profile: {
        id: updated._id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        profilePicture: updated.profilePicture,
      },
    });
  } catch (error) {
    console.error("Error updating driver profile:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ─── GET /api/driver/vehicles ──────────────────────────────────────────────────

export const getVehicles = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    const driver = await User.findById(req.user?._id).select("vehicles");
    if (!driver) return res.status(404).json({ message: "Driver not found" });

    return res.status(200).json({
      totalVehicles: driver.vehicles.length,
      vehicles: driver.vehicles,
    });
  } catch (error) {
    console.error("Error fetching vehicles:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ─── POST /api/driver/vehicles ─────────────────────────────────────────────────
// Body: { make, model, vehicleType, licensePlate, color }

export const addVehicle = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  const { make, model, vehicleType, licensePlate, color } = req.body as {
    make?: string;
    model?: string;
    vehicleType?: string;
    licensePlate?: string;
    color?: string;
  };

  if (!make || !model || !vehicleType || !licensePlate || !color) {
    return res.status(400).json({ message: "All vehicle fields are required" });
  }

  try {
    const driver = await User.findById(req.user?._id);
    if (!driver) return res.status(404).json({ message: "Driver not found" });

    const duplicate = driver.vehicles.find(
      (v) => v.licensePlate === licensePlate.toUpperCase(),
    );
    if (duplicate) {
      return res
        .status(400)
        .json({ message: "Vehicle with this license plate already added" });
    }

    driver.vehicles.push({
      _id: new mongoose.Types.ObjectId(),
      make,
      model,
      vehicleType,
      licensePlate: licensePlate.toUpperCase(),
      color,
      isActive: false,
    });

    await driver.save();

    return res.status(201).json({
      message: "Vehicle added successfully",
      vehicles: driver.vehicles,
    });
  } catch (error) {
    console.error("Error adding vehicle:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ─── PATCH /api/driver/vehicles/:vehicleId ─────────────────────────────────────
// Edit vehicle — sirf color change ho sakta hai
// Body: { color }

export const editVehicle = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  const { vehicleId } = req.params;
  const { color } = req.body as { color?: string };

  if (!color) {
    return res.status(400).json({ message: "color is required" });
  }

  try {
    const driver = await User.findById(req.user?._id);
    if (!driver) return res.status(404).json({ message: "Driver not found" });

    const vehicle = driver.vehicles.id(vehicleId);
    if (!vehicle) return res.status(404).json({ message: "Vehicle not found" });

    vehicle.color = color.trim();
    await driver.save();

    return res.status(200).json({
      message: "Vehicle updated successfully",
      vehicle,
    });
  } catch (error) {
    console.error("Error editing vehicle:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ─── PATCH /api/driver/vehicles/:vehicleId/activate ───────────────────────────

export const activateVehicle = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  const { vehicleId } = req.params;

  try {
    const driver = await User.findById(req.user?._id);
    if (!driver) return res.status(404).json({ message: "Driver not found" });

    const vehicle = driver.vehicles.id(vehicleId);
    if (!vehicle) return res.status(404).json({ message: "Vehicle not found" });

    driver.vehicles.forEach((v) => {
      v.isActive = false;
    });
    vehicle.isActive = true;

    await driver.save();

    return res.status(200).json({
      message: `${vehicle.make} ${vehicle.model} is now your active vehicle`,
      vehicles: driver.vehicles,
    });
  } catch (error) {
    console.error("Error activating vehicle:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ─── DELETE /api/driver/vehicles/:vehicleId ────────────────────────────────────

export const deleteVehicle = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  const { vehicleId } = req.params;

  try {
    const driver = await User.findById(req.user?._id);
    if (!driver) return res.status(404).json({ message: "Driver not found" });

    const vehicle = driver.vehicles.id(vehicleId);
    if (!vehicle) return res.status(404).json({ message: "Vehicle not found" });

    const wasActive = vehicle.isActive;
    driver.vehicles.pull({ _id: vehicleId });

    if (wasActive && driver.vehicles.length > 0) {
      driver.vehicles[0].isActive = true;
    }

    await driver.save();

    return res.status(200).json({
      message: "Vehicle deleted successfully",
      autoActivated:
        wasActive && driver.vehicles.length > 0
          ? `${driver.vehicles[0].make} ${driver.vehicles[0].model} is now your active vehicle`
          : null,
      vehicles: driver.vehicles,
    });
  } catch (error) {
    console.error("Error deleting vehicle:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
