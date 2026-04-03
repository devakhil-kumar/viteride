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

export const register = async (req: Request, res: Response): Promise<Response> => {
  const { name, email, password, role } = req.body as {
    name: string;
    email: string;
    password: string;
    role: string;
  };

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, password are required' });
  }

  if (!['user', 'driver', 'superadmin'].includes(role)) {
    return res.status(400).json({ message: 'Role must be user, driver or superadmin' });
  }

  try {
    const user = await User.createUser({ name, email, password, role: role as 'user' | 'driver' | 'superadmin' });
    const token = signToken(user.id as string);
    return res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    const err = error instanceof AppError ? error : new AppError((error as Error).message, 400);
    return res.status(err.status).json({ message: err.message });
  }
};

export const login = async (req: Request, res: Response): Promise<Response> => {
  const { email, password } = req.body as { email: string; password: string };

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) return res.status(401).json({ message: 'Invalid credentials' });

  const matches = await user.comparePassword(password);
  if (!matches) return res.status(401).json({ message: 'Invalid credentials' });

  const token = signToken(user.id as string);
  return res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
};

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

// POST /api/auth/otp/send
export const sendOtp = async (req: Request, res: Response): Promise<Response> => {
  const { phone } = req.body as { phone?: string };
  if (!phone) return res.status(400).json({ message: 'phone is required' });

  try {
    const otp = await generateAndStoreOtp(phone);
    // TODO: integrate SMS provider (Twilio / MSG91) here — pass `otp` to it
    // In dev, log OTP so it can be tested without SMS
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[DEV] OTP for ${phone}: ${otp}`);
    }
    return res.json({ message: 'OTP sent successfully' });
  } catch (e) {
    return res.status(429).json({ message: (e as Error).message });
  }
};

// POST /api/auth/otp/verify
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

  return res.json({ message: 'Phone verified successfully' });
};
