import jwt from 'jsonwebtoken';
import { Request, Response } from 'express';
import { User } from './auth.model.js';
import { AppError } from '../../shared/types/index.js';
import { redisClient } from '../../config/redis.js';
import { generateAndStoreOtp, verifyOtp } from './otp.service.js';

const signToken = (userId: string): string =>
  jwt.sign({ sub: userId }, process.env.JWT_SECRET as string, {
    expiresIn: (process.env.JWT_EXPIRES_IN ?? '1d') as jwt.SignOptions['expiresIn'],
  });

// POST /api/auth/register
// body: { name, phone, email? }
// Creates user → sends OTP to phone → user must verify OTP to get token
export const register = async (req: Request, res: Response): Promise<Response> => {
  const { name, phone, email } = req.body as { name?: string; phone?: string; email?: string };

  if (!name || !phone) {
    return res.status(400).json({ message: 'name and phone are required' });
  }

  try {
    await User.createUser({ name, phone, email });
  } catch (error) {
    const err = error instanceof AppError ? error : new AppError((error as Error).message, 400);
    return res.status(err.status).json({ message: err.message });
  }

  // Send OTP after user is created
  try {
    const otp = await generateAndStoreOtp(phone);
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      console.log(`[DEV] Register OTP for ${phone}: ${otp}`);
      return res.status(201).json({ message: 'Registered. Verify OTP to activate account.', dev_otp: otp });
    }
    return res.status(201).json({ message: 'Registered. OTP sent to your phone. Verify to login.' });
  } catch {
    return res.status(201).json({ message: 'Registered. OTP send failed — use resend endpoint.' });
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

  const user = await User.findOne({ phone });
  if (!user) return res.status(404).json({ message: 'User not found' });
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
