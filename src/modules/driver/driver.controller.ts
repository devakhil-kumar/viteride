import { Response } from 'express';
import { AuthRequest, VehicleType } from '../../shared/types/index.js';
import {
  setDriverOnline,
  setDriverLocation,
  setDriverOffline,
  isDriverOnline,
  getDriverLocation,
} from './driver.service.js';
import { DriverApplication } from '../admin/driver-application.model.js';

// POST /api/driver/online
export const goOnline = async (req: AuthRequest, res: Response): Promise<Response> => {
  await setDriverOnline(req.user!._id);
  return res.json({ message: 'You are now online' });
};

// POST /api/driver/location
export const updateLocation = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { lat, lng } = req.body as { lat: number; lng: number };
  if (lat === undefined || lng === undefined) {
    return res.status(400).json({ message: 'lat and lng are required' });
  }
  await setDriverLocation(req.user!._id, lat, lng);
  return res.json({ message: 'Location updated' });
};

// POST /api/driver/offline
export const goOffline = async (req: AuthRequest, res: Response): Promise<Response> => {
  await setDriverOffline(req.user!._id);
  return res.json({ message: 'You are now offline' });
};

// GET /api/driver/status
export const getStatus = async (req: AuthRequest, res: Response): Promise<Response> => {
  const driverId = req.user!._id;
  const online = await isDriverOnline(driverId);
  const location = online ? await getDriverLocation(driverId) : null;
  return res.json({ online, location });
};

// POST /api/driver/apply  (role: user)
export const applyAsDriver = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { vehicleType, vehicleNumber, vehicleModel, licenseNumber, licenseImageUrl, vehicleImageUrl } =
    req.body as {
      vehicleType: VehicleType;
      vehicleNumber: string;
      vehicleModel: string;
      licenseNumber: string;
      licenseImageUrl?: string;
      vehicleImageUrl?: string;
    };

  if (!vehicleType || !vehicleNumber || !vehicleModel || !licenseNumber) {
    return res.status(400).json({ message: 'vehicleType, vehicleNumber, vehicleModel, licenseNumber are required' });
  }

  const validTypes: VehicleType[] = ['auto', 'bike', 'sedan', 'suv'];
  if (!validTypes.includes(vehicleType)) {
    return res.status(400).json({ message: 'vehicleType must be auto, bike, sedan or suv' });
  }

  const userId = req.user!._id;

  // Block if a pending or approved application already exists
  const existing = await DriverApplication.findOne({
    userId,
    status: { $in: ['pending', 'approved'] },
  });
  if (existing?.status === 'approved') {
    return res.status(409).json({ message: 'You are already approved as a driver' });
  }
  if (existing?.status === 'pending') {
    return res.status(409).json({ message: 'Your application is already under review' });
  }

  const application = await DriverApplication.create({
    userId,
    vehicleType,
    vehicleNumber,
    vehicleModel,
    licenseNumber,
    licenseImageUrl: licenseImageUrl ?? null,
    vehicleImageUrl: vehicleImageUrl ?? null,
  });

  return res.status(201).json({ message: 'Application submitted successfully', application });
};
