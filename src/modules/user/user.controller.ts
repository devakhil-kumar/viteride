import { Response } from 'express';
import { AuthRequest, AppError } from '../../shared/types/index.js';
import { User } from '../auth/auth.model.js';
import { redisClient } from '../../config/redis.js';

// GET /api/users/me
export const getMyProfile = async (req: AuthRequest, res: Response): Promise<Response> => {
  const user = await User.findById(req.user!._id, 'name phone email role isBanned isVerified createdAt');
  if (!user) return res.status(404).json({ message: 'User not found' });
  return res.json({ user });
};

// PATCH /api/users/me
// Update name or email only (no password — OTP-based auth)
export const updateMyProfile = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { name, email } = req.body as { name?: string; email?: string };

  if (!name && !email) {
    return res.status(400).json({ message: 'Provide at least one field to update: name or email' });
  }

  try {
    const user = await User.findById(req.user!._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (name) user.name = name;

    if (email && email.toLowerCase() !== user.email) {
      user.email = email.toLowerCase();
    }

    await user.save();

    // Invalidate cached user in Redis
    await redisClient.del(`user:${req.user!._id}`);

    return res.json({ user: { id: user.id, name: user.name, phone: user.phone, email: user.email, role: user.role } });
  } catch (e) {
    const err = e instanceof AppError ? e : new AppError((e as Error).message, 400);
    return res.status(err.status).json({ message: err.message });
  }
};
