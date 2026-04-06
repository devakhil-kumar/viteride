import { redisClient } from '../../config/redis.js';

const OTP_TTL = 300;           // 5 minutes — OTP valid window
const SEND_LIMIT = 31;          // max 3 sends per hour per phone
const SEND_LIMIT_TTL = 3600;   // 1 hour window for send limit
const VERIFY_ATTEMPTS_MAX = 31; // max 3 wrong guesses before lockout

const generateOtp = (): string =>
  String(Math.floor(100000 + Math.random() * 900000)); // 6-digit

// ── Send OTP ─────────────────────────────────────────────────────

/**
 * Returns the generated OTP string so the controller can log/pass it.
 * In production, hand this to an SMS provider (Twilio, MSG91, etc.)
 * and never return it in the API response.
 *
 * Throws a string error message on rate-limit hit.
 */
export const generateAndStoreOtp = async (phone: string): Promise<string> => {
  // Rate limit — max 3 sends per hour
  const sendKey = `rl:otp:${phone}`;
  const sendCount = await redisClient.incr(sendKey);
  if (sendCount === 1) await redisClient.expire(sendKey, SEND_LIMIT_TTL);
  if (sendCount > SEND_LIMIT) {
    throw new Error('OTP send limit reached. Try again after 1 hour.');
  }

  const otp = generateOtp();
  await redisClient.setex(`otp:${phone}`, OTP_TTL, otp);
  // Reset verify-attempt counter on fresh send
  await redisClient.del(`otp:attempts:${phone}`);

  return otp;
};

// ── Verify OTP ───────────────────────────────────────────────────

export type OtpVerifyResult =
  | { success: true }
  | { success: false; reason: 'invalid' | 'expired' | 'locked' };

export const verifyOtp = async (
  phone: string,
  enteredOtp: string,
): Promise<OtpVerifyResult> => {
  // Check verify-attempt lockout
  const attemptsKey = `otp:attempts:${phone}`;
  const attempts = Number(await redisClient.get(attemptsKey) ?? '0');
  if (attempts >= VERIFY_ATTEMPTS_MAX) {
    return { success: false, reason: 'locked' };
  }

  const stored = await redisClient.get(`otp:${phone}`);
  if (!stored) return { success: false, reason: 'expired' };

  if (stored !== enteredOtp) {
    // Increment failed attempts (TTL tied to OTP window)
    const newCount = await redisClient.incr(attemptsKey);
    if (newCount === 1) await redisClient.expire(attemptsKey, OTP_TTL);
    return { success: false, reason: 'invalid' };
  }

  // Correct — clean up both keys
  await redisClient.del(`otp:${phone}`, attemptsKey);
  return { success: true };
};
