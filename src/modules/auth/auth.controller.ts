// import jwt from 'jsonwebtoken';
// import { Request, Response } from 'express';
// import { User } from './auth.model.js';

// import { redisClient } from '../../config/redis.js';
// import { generateAndStoreOtp, verifyOtp } from './otp.service.js';

// const signToken = (userId: string): string =>
//   jwt.sign({ sub: userId }, process.env.JWT_SECRET as string, {
//     expiresIn: (process.env.JWT_EXPIRES_IN ?? '1d') as jwt.SignOptions['expiresIn'],
//   });

// // POST /api/auth/register
// // body: { name, phone, email? }
// // Sends OTP → user must verify OTP to create account and get token
// export const register = async (req: Request, res: Response): Promise<Response> => {
//   const { name, phone, email } = req.body as { name?: string; phone?: string; email?: string };

//   if (!name || !phone) {
//     return res.status(400).json({ message: 'name and phone are required' });
//   }

//   try {
//     const existing = await User.findOne({ phone });
//     if (existing) {
//       return res.status(400).json({ message: 'Phone already in use. Please verify OTP or login.' });
//     }

//     // Store registration data in Redis (expires with OTP)
//     await redisClient.setex(`reg:${phone}`, 300, JSON.stringify({ name, email: email ?? null }));
//   } catch (error) {
//     return res.status(500).json({ message: 'Internal server error' });
//   }

//   // Send OTP after storing data
//   try {
//     const otp = await generateAndStoreOtp(phone);
//     const isProd = process.env.NODE_ENV === 'production';
//     if (!isProd) {
//       console.log(`[DEV] Register OTP for ${phone}: ${otp}`);
//       return res.status(200).json({ message: 'OTP sent. Verify to complete registration.', dev_otp: otp });
//     }
//     return res.status(200).json({ message: 'OTP sent to your phone. Verify to complete registration.' });
//   } catch {
//     return res.status(200).json({ message: 'OTP send failed — use resend endpoint.' });
//   }
// };

// // POST /api/auth/login
// // body: { phone }
// // Finds user → sends OTP → user must verify OTP to get token
// export const login = async (req: Request, res: Response): Promise<Response> => {
//   const { phone } = req.body as { phone?: string };
//   if (!phone) return res.status(400).json({ message: 'phone is required' });

//   const user = await User.findOne({ phone });
//   if (!user) return res.status(404).json({ message: 'No account found with this phone number' });
//   if (user.isBanned) return res.status(403).json({ message: 'Account is banned' });

//   try {
//     const otp = await generateAndStoreOtp(phone);
//     const isProd = process.env.NODE_ENV === 'production';
//     if (!isProd) {
//       console.log(`[DEV] Login OTP for ${phone}: ${otp}`);
//       return res.json({ message: 'OTP sent to your phone.', dev_otp: otp });
//     }
//     return res.json({ message: 'OTP sent to your phone.' });
//   } catch (e) {
//     return res.status(429).json({ message: (e as Error).message });
//   }
// };

// // POST /api/auth/otp/verify
// // body: { phone, otp }
// // Verifies OTP → marks user as verified → returns JWT token
// export const verifyOtpHandler = async (req: Request, res: Response): Promise<Response> => {
//   const { phone, otp } = req.body as { phone?: string; otp?: string };
//   if (!phone || !otp) return res.status(400).json({ message: 'phone and otp are required' });

//   const result = await verifyOtp(phone, otp);

//   if (!result.success) {
//     const statusMap = { expired: 410, invalid: 401, locked: 423 } as const;
//     const msgMap = {
//       expired: 'OTP has expired. Request a new one.',
//       invalid: 'Incorrect OTP.',
//       locked: 'Too many wrong attempts. Request a new OTP.',
//     };
//     return res.status(statusMap[result.reason]).json({ message: msgMap[result.reason] });
//   }

//   let user = await User.findOne({ phone });
//   if (!user) {
//     // Attempt to create user from registration data
//     const regDataStr = await redisClient.get(`reg:${phone}`);
//     if (!regDataStr) {
//       return res.status(400).json({ message: 'No registration data found. Please register first.' });
//     }
//     try {
//       const regData = JSON.parse(regDataStr);
//       user = new User({ name: regData.name, phone, email: regData.email });
//       await user.save();
//       // Clean up registration data
//       await redisClient.del(`reg:${phone}`);
//     } catch (error) {
//       return res.status(500).json({ message: 'Failed to create user' });
//     }
//   }

//   if (user.isBanned) return res.status(403).json({ message: 'Account is banned' });

//   // Mark verified on first successful OTP
//   if (!user.isVerified) {
//     user.isVerified = true;
//     await user.save();
//   }

//   const token = signToken(user.id as string);
//   return res.json({
//     token,
//     user: { id: user.id, name: user.name, phone: user.phone, email: user.email, role: user.role },
//   });
// };

// // POST /api/auth/otp/send  (resend OTP)
// export const sendOtp = async (req: Request, res: Response): Promise<Response> => {
//   const { phone } = req.body as { phone?: string };
//   if (!phone) return res.status(400).json({ message: 'phone is required' });

//   try {
//     const otp = await generateAndStoreOtp(phone);
//     const isProd = process.env.NODE_ENV === 'production';
//     if (!isProd) {
//       console.log(`[DEV] OTP for ${phone}: ${otp}`);
//       return res.json({ message: 'OTP sent successfully', dev_otp: otp });
//     }
//     return res.json({ message: 'OTP sent successfully' });
//   } catch (e) {
//     return res.status(429).json({ message: (e as Error).message });
//   }
// };

// // POST /api/auth/logout
// export const logout = async (req: Request, res: Response): Promise<Response> => {
//   const token = req.headers.authorization?.split(' ')[1];
//   if (!token) return res.status(400).json({ message: 'No token provided' });

//   try {
//     const payload = jwt.decode(token) as { sub: string; exp: number } | null;
//     if (payload?.exp) {
//       const ttl = payload.exp - Math.floor(Date.now() / 1000);
//       if (ttl > 0) await redisClient.setex(`bl:${token}`, ttl, '1');
//     }
//     if (payload?.sub) await redisClient.del(`user:${payload.sub}`);
//     return res.json({ message: 'Logged out successfully' });
//   } catch {
//     return res.status(500).json({ message: 'Logout failed' });
//   }
// };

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
// Body: { name, email, phone, password, confirmPassword }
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

    // Creating customer with profilePicture and address explicitly set to null initially
    const newCustomer = await User.create({
      name,
      email,
      phone,
      password: hashedPassword,
      role: "customer",
      profilePicture: null,
      address: null,
      vehicles: [], // Customers don't have vehicles
    });

    const token = signToken(newCustomer._id.toString());

    res.status(201).json({
      success: true,
      token,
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
  } catch (error: any) {
    console.log("Registration error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── POST /api/auth/driver/register ───────────────────────────────────────────
// Body: { name, email, phone, password, confirmPassword, vehicleMake, vehicleModel, vehicleYear, vehicleType, vehicleColor }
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

    // Initial vehicle layout setup inside the vehicles array
    const initialVehicle = {
      make: vehicleMake,
      model: vehicleModel,
      year: vehicleYear,
      type: vehicleType,
      color: vehicleColor, // Added vehicle color here during driver sign-up
    };

    const newDriver = await User.create({
      name,
      email,
      phone,
      password: hashedPassword,
      role: "driver",
      profilePicture: null,
      address: null,
      vehicles: [initialVehicle], // Pushed the vehicle payload containing all required fields
    });

    const token = signToken(newDriver._id.toString());

    res.status(201).json({
      success: true,
      token,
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
// Common for both customer and driver
// Body: { email, password }

export const login = async (req: Request, res: Response): Promise<Response> => {
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  try {
    // .select('+password') because password is hidden by default in schema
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
      token,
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
