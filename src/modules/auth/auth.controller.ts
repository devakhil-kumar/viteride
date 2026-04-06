import jwt from 'jsonwebtoken';
import { Request, Response } from 'express';
import { User } from './auth.model.js';

import { redisClient } from '../../config/redis.js';
import { generateAndStoreOtp, verifyOtp } from './otp.service.js';

const signToken = (userId: string): string =>
  jwt.sign({ sub: userId }, process.env.JWT_SECRET as string, {
    expiresIn: (process.env.JWT_EXPIRES_IN ?? '1d') as jwt.SignOptions['expiresIn'],
  });

// POST /api/auth/register
// body: { name, phone, email? }
// Sends OTP → user must verify OTP to create account and get token
export const register = async (req: Request, res: Response): Promise<Response> => {
  const { name, phone, email } = req.body as { name?: string; phone?: string; email?: string };

  if (!name || !phone) {
    return res.status(400).json({ message: 'name and phone are required' });
  }

  try {
    const existing = await User.findOne({ phone });
    if (existing) {
      return res.status(400).json({ message: 'Phone already in use. Please verify OTP or login.' });
    }

    // Store registration data in Redis (expires with OTP)
    await redisClient.setex(`reg:${phone}`, 300, JSON.stringify({ name, email: email ?? null }));
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error' });
  }

  // Send OTP after storing data
  try {
    const otp = await generateAndStoreOtp(phone);
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      console.log(`[DEV] Register OTP for ${phone}: ${otp}`);
      return res.status(200).json({ message: 'OTP sent. Verify to complete registration.', dev_otp: otp });
    }
    return res.status(200).json({ message: 'OTP sent to your phone. Verify to complete registration.' });
  } catch {
    return res.status(200).json({ message: 'OTP send failed — use resend endpoint.' });
  }
};

// POST /api/auth/login
// body: { phone }
// Finds user → sends OTP → user must verify OTP to get token
export const login = async (req: Request, res: Response): Promise<Response> => {
  const { phone } = req.body as { phone?: string };
  if (!phone) return res.status(400).json({ message: 'phone is required' });

  const user = await User.findOne({ phone });
  if (!user) return res.status(404).json({ message: 'No account found with this phone number' });
  if (user.isBanned) return res.status(403).json({ message: 'Account is banned' });

  try {
    const otp = await generateAndStoreOtp(phone);
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      console.log(`[DEV] Login OTP for ${phone}: ${otp}`);
      return res.json({ message: 'OTP sent to your phone.', dev_otp: otp });
    }
    return res.json({ message: 'OTP sent to your phone.' });
  } catch (e) {
    return res.status(429).json({ message: (e as Error).message });
  }
};

// POST /api/auth/otp/verify
// body: { phone, otp }
// Verifies OTP → marks user as verified → returns JWT token
export const verifyOtpHandler = async (req: Request, res: Response): Promise<Response> => {
  const { phone, otp } = req.body as { phone?: string; otp?: string };
  if (!phone || !otp) return res.status(400).json({ message: 'phone and otp are required' });

  const result = await verifyOtp(phone, otp);

  if (!result.success) {
    const statusMap = { expired: 410, invalid: 401, locked: 423 } as const;
    const msgMap = {
      expired: 'OTP has expired. Request a new one.',
      invalid: 'Incorrect OTP.',
      locked: 'Too many wrong attempts. Request a new OTP.',
    };
    return res.status(statusMap[result.reason]).json({ message: msgMap[result.reason] });
  }

  let user = await User.findOne({ phone });
  if (!user) {
    // Attempt to create user from registration data
    const regDataStr = await redisClient.get(`reg:${phone}`);
    if (!regDataStr) {
      return res.status(400).json({ message: 'No registration data found. Please register first.' });
    }
    try {
      const regData = JSON.parse(regDataStr);
      user = new User({ name: regData.name, phone, email: regData.email });
      await user.save();
      // Clean up registration data
      await redisClient.del(`reg:${phone}`);
    } catch (error) {
      return res.status(500).json({ message: 'Failed to create user' });
    }
  }

  if (user.isBanned) return res.status(403).json({ message: 'Account is banned' });

  // Mark verified on first successful OTP
  if (!user.isVerified) {
    user.isVerified = true;
    await user.save();
  }

  const token = signToken(user.id as string);
  return res.json({
    token,
    user: { id: user.id, name: user.name, phone: user.phone, email: user.email, role: user.role },
  });
};

// POST /api/auth/otp/send  (resend OTP)
export const sendOtp = async (req: Request, res: Response): Promise<Response> => {
  const { phone } = req.body as { phone?: string };
  if (!phone) return res.status(400).json({ message: 'phone is required' });

  try {
    const otp = await generateAndStoreOtp(phone);
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      console.log(`[DEV] OTP for ${phone}: ${otp}`);
      return res.json({ message: 'OTP sent successfully', dev_otp: otp });
    }
    return res.json({ message: 'OTP sent successfully' });
  } catch (e) {
    return res.status(429).json({ message: (e as Error).message });
  }
};

// POST /api/auth/logout
export const logout = async (req: Request, res: Response): Promise<Response> => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(400).json({ message: 'No token provided' });

  try {
    const payload = jwt.decode(token) as { sub: string; exp: number } | null;
    if (payload?.exp) {
      const ttl = payload.exp - Math.floor(Date.now() / 1000);
      if (ttl > 0) await redisClient.setex(`bl:${token}`, ttl, '1');
    }
    if (payload?.sub) await redisClient.del(`user:${payload.sub}`);
    return res.json({ message: 'Logged out successfully' });
  } catch {
    return res.status(500).json({ message: 'Logout failed' });
  }
};
