import { redisClient } from '../../config/redis.js';

const RATES_KEY = 'config:rates';
const RATES_TTL = 3600; // 1 hour

// ── Default config (fallback + seed values) ──────────────────────
export interface RateConfig {
  baseFare: number;   // Fixed pickup charge (₹)
  perKm: number;      // Per kilometre charge (₹)
  perMin: number;     // Per minute charge (₹)
  surgeMult: number;  // Surge multiplier (1.0 = normal, 1.5 = surge)
  minFare: number;    // Floor — no ride cheaper than this (₹)
}

const DEFAULTS: RateConfig = {
  baseFare: 30,
  perKm: 12,
  perMin: 1.5,
  surgeMult: 1.0,
  minFare: 50,
};

// ── Load rates (Redis → defaults) ────────────────────────────────
export const loadRates = async (): Promise<RateConfig> => {
  const raw = await redisClient.hgetall(RATES_KEY);

  if (!raw || !raw.baseFare) {
    // First call or cache expired — seed defaults and return them
    await seedRates(DEFAULTS);
    return DEFAULTS;
  }

  return {
    baseFare: Number(raw.baseFare),
    perKm: Number(raw.perKm),
    perMin: Number(raw.perMin),
    surgeMult: Number(raw.surgeMult),
    minFare: Number(raw.minFare),
  };
};

// ── Seed / update rates in Redis ─────────────────────────────────
export const seedRates = async (rates: Partial<RateConfig> = {}): Promise<void> => {
  const merged = { ...DEFAULTS, ...rates };
  await redisClient.hset(RATES_KEY, {
    baseFare: String(merged.baseFare),
    perKm: String(merged.perKm),
    perMin: String(merged.perMin),
    surgeMult: String(merged.surgeMult),
    minFare: String(merged.minFare),
  });
  await redisClient.expire(RATES_KEY, RATES_TTL);
};

// ── Fare calculation ──────────────────────────────────────────────
export interface FareBreakdown {
  baseFare: number;
  distanceCharge: number;
  timeCharge: number;
  subtotal: number;
  surgeMult: number;
  totalFare: number;  // final rounded amount in ₹
}

/**
 * estimatedFare = (baseFare + perKm×distanceKm + perMin×durationMin) × surgeMult
 * finalFare     = max(estimatedFare, minFare), rounded to nearest ₹
 */
export const calculateFare = async (
  distanceKm: number,
  durationMin: number,
): Promise<FareBreakdown> => {
  const rates = await loadRates();

  const distanceCharge = rates.perKm * distanceKm;
  const timeCharge = rates.perMin * durationMin;
  const subtotal = rates.baseFare + distanceCharge + timeCharge;
  const surgedFare = subtotal * rates.surgeMult;
  const totalFare = Math.round(Math.max(surgedFare, rates.minFare));

  return {
    baseFare: rates.baseFare,
    distanceCharge: Math.round(distanceCharge * 100) / 100,
    timeCharge: Math.round(timeCharge * 100) / 100,
    subtotal: Math.round(subtotal * 100) / 100,
    surgeMult: rates.surgeMult,
    totalFare,
  };
};
