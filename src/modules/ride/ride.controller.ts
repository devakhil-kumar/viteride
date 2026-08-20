import { Response } from 'express';
import { Ride } from './ride.model.js';
import { AuthRequest, AppError } from '../../shared/types/index.js';
import { isDriverOnline } from '../driver/driver.service.js';
import {
  checkRideRateLimit,
  getUserActiveRideId,
  setActiveRide,
  updateActiveRideStatus,
  clearActiveRide,
} from './ride.service.js';
import { calculateFare } from './pricing.service.js';

export const requestRide = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { pickup, dropoff, distanceKm, durationMin } = req.body as {
    pickup: string;
    dropoff: string;
    distanceKm?: number;
    durationMin?: number;
  };
  if (!pickup || !dropoff) {
    return res.status(400).json({ message: 'Pickup and dropoff are required' });
  }

  const userId = req.user!._id;

  // Rate limit — max 3 ride requests per 60s
  const limited = await checkRideRateLimit(userId);
  if (limited) return res.status(429).json({ message: 'Too many ride requests. Try again in a minute.' });

  // Block if user already has an active ride
  const existingRideId = await getUserActiveRideId(userId);
  if (existingRideId) {
    return res.status(409).json({ message: 'You already have an active ride', rideId: existingRideId });
  }

  // Calculate fare if client sent distance + duration (optional)
  let fareBreakdown = null;
  let estimatedFare: number | undefined;
  if (distanceKm !== undefined && durationMin !== undefined) {
    fareBreakdown = await calculateFare(distanceKm, durationMin);
    estimatedFare = fareBreakdown.totalFare;
  }

  const ride = await Ride.create({ userId, pickup, dropoff, distanceKm, durationMin, estimatedFare });
  return res.status(201).json({ ride, fareBreakdown });
};

export const listMyRides = async (req: AuthRequest, res: Response): Promise<Response> => {
  const rides = await Ride.find({
    $or: [{ userId: req.user!._id }, { driverId: req.user!._id }],
  }).populate('userId', 'name email role').populate('driverId', 'name email role');

  return res.json({ rides });
};

export const listAllRides = async (_req: AuthRequest, res: Response): Promise<Response> => {
  const rides = await Ride.find().populate('userId', 'name email role').populate('driverId', 'name email role');
  return res.json({ rides });
};

export const assignRide = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { rideId, driverId } = req.body as { rideId: string; driverId: string };
  if (!rideId || !driverId) {
    return res.status(400).json({ message: 'rideId and driverId required' });
  }

  const online = await isDriverOnline(driverId);
  if (!online) return res.status(409).json({ message: 'Driver is not online' });

  // Atomic optimistic lock: prevents race condition if two drivers accept at same time
  const ride = await Ride.findOneAndUpdate(
    { _id: rideId, status: 'requested' },
    { $set: { status: 'assigned', driverId: driverId, updatedAt: new Date() } },
    { new: true }
  );

  if (!ride) {
    const existing = await Ride.findById(rideId);
    if (!existing) return res.status(404).json({ message: 'Ride not found' });
    return res.status(409).json({ message: 'Ride is already accepted by another driver or cancelled' });
  }

  // Cache active ride state in Redis
  await setActiveRide(
    rideId,
    ride.userId.toString(),
    driverId,
    ride.pickup,
    ride.dropoff,
  );

  const updated = await Ride.findById(rideId).populate('userId', 'name email role').populate('driverId', 'name email role');
  return res.json({ ride: updated });
};

export const acceptRide = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { rideId } = req.body as { rideId: string };
  if (!rideId) {
    return res.status(400).json({ message: 'rideId is required' });
  }

  const driverId = req.user!._id.toString();

  const online = await isDriverOnline(driverId);
  if (!online) return res.status(409).json({ message: 'You must be online to accept rides' });

  // Atomic optimistic lock: prevents race condition if two drivers accept at same time
  const ride = await Ride.findOneAndUpdate(
    { _id: rideId, status: 'requested' },
    { $set: { status: 'assigned', driverId: driverId, updatedAt: new Date() } },
    { new: true }
  );

  if (!ride) {
    const existing = await Ride.findById(rideId);
    if (!existing) return res.status(404).json({ message: 'Ride not found' });
    return res.status(409).json({ message: 'Ride is already accepted by another driver or cancelled' });
  }

  // Cache active ride state in Redis
  await setActiveRide(
    rideId,
    ride.userId.toString(),
    driverId,
    ride.pickup,
    ride.dropoff,
  );

  const updated = await Ride.findById(rideId).populate('userId', 'name email role').populate('driverId', 'name email role');
  return res.json({ ride: updated });
};

export const changeRideStatus = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { rideId, status } = req.body as { rideId: string; status: string };
  if (!rideId || !status) {
    return res.status(400).json({ message: 'rideId and status required' });
  }

  const ride = await Ride.findById(rideId);
  if (!ride) return res.status(404).json({ message: 'Ride not found' });

  if (req.user!.role === 'driver' && ride.driverId?.toString() !== req.user!._id.toString()) {
    return res.status(403).json({ message: 'Drivers can only update their own assigned rides' });
  }

  if (req.user!.role === 'customer' && ride.userId.toString() !== req.user!._id.toString()) {
    return res.status(403).json({ message: 'Users can only access their own rides' });
  }

  try {
    await ride.updateStatus(status);

    if (status === 'completed' || status === 'cancelled') {
      // Ride ended — clear all Redis state
      await clearActiveRide(
        rideId,
        ride.userId.toString(),
        ride.driverId?.toString() ?? '',
      );
    } else {
      // Keep Redis hash in sync with current status
      await updateActiveRideStatus(rideId, status);
    }

    const updated = await Ride.findById(rideId).populate('userId', 'name email role').populate('driverId', 'name email role');
    return res.json({ ride: updated });
  } catch (e) {
    const err = e instanceof AppError ? e : new AppError((e as Error).message, 400);
    return res.status(err.status).json({ message: err.message });
  }
};
