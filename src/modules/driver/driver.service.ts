import { redisClient } from '../../config/redis.js';

const DRIVER_TTL = 30; // 30 seconds — heartbeat window

export const setDriverOnline = (driverId: string): Promise<string> =>
  redisClient.setex(`driver:online:${driverId}`, DRIVER_TTL, '1');

export const setDriverLocation = async (
  driverId: string,
  lat: number,
  lng: number,
): Promise<void> => {
  await redisClient.hset(`driver:location:${driverId}`, {
    lat: String(lat),
    lng: String(lng),
    updatedAt: String(Date.now()),
  });
  await redisClient.expire(`driver:location:${driverId}`, DRIVER_TTL);
  // Location update refreshes online status too
  await redisClient.setex(`driver:online:${driverId}`, DRIVER_TTL, '1');
};

export const setDriverOffline = (driverId: string): Promise<number> =>
  redisClient.del(`driver:online:${driverId}`, `driver:location:${driverId}`);

export const isDriverOnline = async (driverId: string): Promise<boolean> => {
  const exists = await redisClient.exists(`driver:online:${driverId}`);
  return exists === 1;
};

export const getDriverLocation = async (
  driverId: string,
): Promise<{ lat: string; lng: string; updatedAt: string } | null> => {
  const loc = await redisClient.hgetall(`driver:location:${driverId}`);
  if (!loc || !loc.lat) return null;
  return loc as { lat: string; lng: string; updatedAt: string };
};
