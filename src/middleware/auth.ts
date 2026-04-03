import jwt from 'jsonwebtoken';
import { RequestHandler, Response, NextFunction } from 'express';
import { User } from '../modules/auth/auth.model.js';
import { AuthRequest, IAuthUser } from '../shared/types/index.js';
import { redisClient } from '../config/redis.js';

const USER_CACHE_TTL = 300; // 5 minutes

export const authenticate: RequestHandler = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Token required' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET as string) as { sub: string; exp: number };

    // Check token blacklist (logout blacklisted tokens)
    const isBlacklisted = await redisClient.get(`bl:${token}`);
    if (isBlacklisted) return res.status(401).json({ message: 'Token has been revoked' });

    // Try Redis cache before hitting MongoDB
    const cachedUser = await redisClient.get(`user:${payload.sub}`);
    if (cachedUser) {
      const parsed = JSON.parse(cachedUser) as IAuthUser;
      if (parsed.isBanned) return res.status(403).json({ message: 'Account is banned' });
      (req as AuthRequest).user = parsed;
      return next();
    }

    // Fallback to DB
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ message: 'Invalid token user' });
    if (user.isBanned) return res.status(403).json({ message: 'Account is banned' });

    // Cache (banned users not cached — admin can unban without TTL delay)
    (req as AuthRequest).user = user as unknown as IAuthUser;
    await redisClient.setex(`user:${payload.sub}`, USER_CACHE_TTL, JSON.stringify(user));
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

export const authorize = (...allowedRoles: Array<IAuthUser['role']>) =>
  (req: AuthRequest, res: Response, next: NextFunction): Response | void => {
    if (!req.user) return res.status(401).json({ message: 'Unauthorized' });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden: insufficient rights' });
    }
    next();
  };
