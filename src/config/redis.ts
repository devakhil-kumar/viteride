// import { Redis } from 'ioredis';

// export let redisClient: Redis = null as unknown as Redis;

// export const connectRedis = (): Promise<void> => {
//   const url = process.env.REDIS_URL || 'redis://localhost:6379';

//   redisClient = new Redis(url, {
//     lazyConnect: true,
//     retryStrategy: (times) => {
//       if (times > 10) return null;
//       return Math.min(times * 100, 3000);
//     },
//   });

//   redisClient.on('connect', () => console.log(`Connected to Redis: ${url.split('@')[1] ?? 'localhost'}`));
//   redisClient.on('error', (err: Error) => console.error('Redis error:', err.message));

//   return redisClient.connect();
// };

import { Redis } from "ioredis";

export let redisClient: Redis = null as unknown as Redis;

export const connectRedis = (): Promise<void> => {
  const url = process.env.REDIS_URL || "redis://localhost:6379";

  redisClient = new Redis(url, {
    lazyConnect: true,
    tls: url.startsWith("rediss://") ? {} : undefined,
    retryStrategy: (times) => {
      if (times > 10) return null;
      return Math.min(times * 100, 3000);
    },
  });

  redisClient.on("connect", () =>
    console.log(`Connected to Redis: ${url.split("@")[1] ?? "localhost"}`),
  );
  redisClient.on("error", (err: Error) =>
    console.error("Redis error:", err.message),
  );

  return redisClient.connect();
};
