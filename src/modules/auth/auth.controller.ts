import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Request, Response } from "express";
import { User } from "./auth.model.js";
import { redisClient } from "../../config/redis.js";
import { AuthRequest } from "../../shared/types/index.js";

// ─── Helper ───────────────────────────────────────────────────────────────────
const signToken = (userId: string): string =>
  jwt.sign({ sub: userId }, process.env.JWT_SECRET as string, {
    expiresIn: (process.env.JWT_EXPIRES_IN ??
      "1d") as jwt.SignOptions["expiresIn"],
  });

// ─── POST /api/auth/customer/register ─────────────────────────────────────────
export const customerRegister = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { name, email, phone, password, confirmPassword } = req.body;

    if (password !== confirmPassword) {
      res
        .status(400)
        .json({ success: false, message: "Passwords do not match." });
      return;
    }

    const existingUser = await User.findOne({ $or: [{ email }, { phone }] });
    if (existingUser) {
      res.status(400).json({
        success: false,
        message: "Email or phone number already registered.",
      });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const newCustomer = await User.create({
      name,
      email,
      phone,
      password: hashedPassword,
      role: "customer",
      profilePicture: null,
      address: null,
      vehicles: [],
    });

    // 🔥 TOKEN REMOVED FROM HERE
    res.status(201).json({
      success: true,
      message: "Registration successful. Please log in.",
      user: {
        id: newCustomer._id,
        name: newCustomer.name,
        email: newCustomer.email,
        phone: newCustomer.phone,
        role: newCustomer.role,
        profilePicture: newCustomer.profilePicture,
        address: newCustomer.address,
      },
    });
  } catch (error) {
    console.log("Registration error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── POST /api/auth/driver/register ───────────────────────────────────────────
export const driverRegister = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const {
      name,
      email,
      phone,
      password,
      confirmPassword,
      vehicleMake,
      vehicleModel,
      vehicleYear,
      vehicleType,
      vehicleColor,
      licensePlate,
    } = req.body;

    if (password !== confirmPassword) {
      res
        .status(400)
        .json({ success: false, message: "Passwords do not match." });
      return;
    }

    const existingUser = await User.findOne({ $or: [{ email }, { phone }] });
    if (existingUser) {
      res.status(400).json({
        success: false,
        message: "Email or phone number already registered.",
      });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const initialVehicle = {
      make: vehicleMake,
      model: vehicleModel,
      year: vehicleYear,
      vehicleType: vehicleType,
      color: vehicleColor,
      licensePlate: licensePlate,
    };

    const newDriver = await User.create({
      name,
      email,
      phone,
      password: hashedPassword,
      role: "driver",
      profilePicture: null,
      address: null,
      vehicles: [initialVehicle],
    });

    // 🔥 TOKEN REMOVED FROM HERE TOO
    res.status(201).json({
      success: true,
      message: "Registration successful. Please log in.",
      user: {
        id: newDriver._id,
        name: newDriver.name,
        email: newDriver.email,
        phone: newDriver.phone,
        role: newDriver.role,
        profilePicture: newDriver.profilePicture,
        address: newDriver.address,
        vehicles: newDriver.vehicles,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── POST /api/auth/login ──────────────────────────────────────────────────────
// Login contains the signToken logic perfectly as required.
export const login = async (req: Request, res: Response): Promise<Response> => {
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  try {
    const user = await User.findOne({ email }).select("+password");

    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.isBanned) {
      return res.status(403).json({ message: "Account is banned" });
    }

    const isPasswordCorrect = await bcrypt.compare(password, user.password);
    if (!isPasswordCorrect) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = signToken(String(user._id));

    return res.status(200).json({
      message: "Login successful",
      token, // 🔥 ONLY LOGIN PROVIDES TOKEN NOW
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// rest of the code remains same...

// ─── POST /api/auth/logout ─────────────────────────────────────────────────────
// Requires: Bearer token in Authorization header
// Blacklists the token in Redis so it can't be reused

export const logout = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(400).json({ message: "No token provided" });
    }

    // Decode token to get expiry (we don't need to verify again — middleware already did)
    const payload = jwt.decode(token) as { sub: string; exp: number } | null;

    if (!payload?.exp) {
      return res.status(400).json({ message: "Invalid token" });
    }

    // Calculate remaining TTL so Redis auto-cleans expired tokens
    const ttl = payload.exp - Math.floor(Date.now() / 1000);

    if (ttl > 0) {
      // Blacklist token until it naturally expires
      await redisClient.setex(`bl:${token}`, ttl, "1");
    }

    // Also delete user cache so any role/ban changes reflect immediately
    await redisClient.del(`user:${payload.sub}`);

    return res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const changePassword = async (
  req: AuthRequest,
  res: Response,
): Promise<Response> => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res
        .status(400)
        .json({ message: "All password fields are required" });
    }

    if (newPassword !== confirmPassword) {
      return res
        .status(400)
        .json({ message: "New password and confirm password do not match" });
    }

    // 🔥 FIX: .select("+password") add kiya hai taaki encrypted password fetch ho sake
    const user = await User.findById(req.user?._id).select("+password");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Ab user.password mil chuka hai, isliye bcrypt crash nahi hoga
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Incorrect current password" });
    }

    // Naya password hash karke save karenge
    const salt = await bcrypt.genSalt(12);
    user.password = await bcrypt.hash(newPassword, salt);

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    console.error("Error in changePassword:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
