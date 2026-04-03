import { redisClient } from '../../config/redis.js';

const ACTIVE_RIDE_TTL = 7200; // 2 hours
const RATE_LIMIT_TTL = 60;    // 1 minute window
const RATE_LIMIT_MAX = 3;     // max 3 requests per window

// ── Rate Limiting ────────────────────────────────────────────────

export const checkRideRateLimit = async (userId: string): Promise<boolean> => {
  const key = `rl:ride:${userId}`;
  const count = await redisClient.incr(key);
  if (count === 1) await redisClient.expire(key, RATE_LIMIT_TTL);
  return count > RATE_LIMIT_MAX;
};

// ── Active Ride State ────────────────────────────────────────────

export const setActiveRide = async (
  rideId: string,
  userId: string,
  driverId: string,
  pickup: string,
  dropoff: string,
): Promise<void> => {
  await redisClient.hset(`ride:active:${rideId}`, {
    status: 'assigned',
    userId,
    driverId,
    pickup,
    dropoff,
    startedAt: String(Date.now()),
  });
  await redisClient.expire(`ride:active:${rideId}`, ACTIVE_RIDE_TTL);
  await redisClient.setex(`ride:user:${userId}`, ACTIVE_RIDE_TTL, rideId);
  await redisClient.setex(`ride:driver:${driverId}`, ACTIVE_RIDE_TTL, rideId);
};

export const updateActiveRideStatus = (rideId: string, status: string): Promise<number> =>
  redisClient.hset(`ride:active:${rideId}`, { status });

export const clearActiveRide = async (
  rideId: string,
  userId: string,
  driverId: string,
): Promise<void> => {
  await redisClient.del(
    `ride:active:${rideId}`,
    `ride:user:${userId}`,
    `ride:driver:${driverId}`,
  );
};

export const getUserActiveRideId = (userId: string): Promise<string | null> =>
  redisClient.get(`ride:user:${userId}`);
