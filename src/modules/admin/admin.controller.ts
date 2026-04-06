import { Request, Response } from 'express';
import { AuthRequest, AppError, ApplicationStatus } from '../../shared/types/index.js';
import {
  listApplications,
  approveApplication,
  rejectApplication,
  listUsers,
  setBanStatus,
  getDashboardStats,
  getUserById,
  listAdminRides,
  getRideById,
} from './admin.service.js';
import { RideStatus } from '../../shared/types/index.js';

// GET /api/admin/applications?status=pending|approved|rejected
export const getApplications = async (req: Request, res: Response): Promise<Response> => {
  const status = req.query.status as ApplicationStatus | undefined;
  const applications = await listApplications(status);
  return res.json({ applications });
};

// PATCH /api/admin/applications/:id/approve
export const approveApplicationHandler = async (req: AuthRequest, res: Response): Promise<Response> => {
  try {
    const application = await approveApplication(req.params.id as string, req.user!._id);
    return res.json({ message: 'Application approved. User role upgraded to driver.', application });
  } catch (e) {
    const err = e instanceof AppError ? e : new AppError((e as Error).message, 400);
    return res.status(err.status).json({ message: err.message });
  }
};

// PATCH /api/admin/applications/:id/reject
export const rejectApplicationHandler = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { reason } = req.body as { reason?: string };
  if (!reason) return res.status(400).json({ message: 'reason is required' });

  try {
    const application = await rejectApplication(req.params.id as string, req.user!._id, reason);
    return res.json({ message: 'Application rejected', application });
  } catch (e) {
    const err = e instanceof AppError ? e : new AppError((e as Error).message, 400);
    return res.status(err.status).json({ message: err.message });
  }
};

// GET /api/admin/users
export const getUsers = async (_req: Request, res: Response): Promise<Response> => {
  const users = await listUsers();
  return res.json({ users });
};

// PATCH /api/admin/users/:id/ban
export const banUserHandler = async (req: AuthRequest, res: Response): Promise<Response> => {
  const { isBanned } = req.body as { isBanned?: boolean };
  if (typeof isBanned !== 'boolean') {
    return res.status(400).json({ message: 'isBanned (boolean) is required' });
  }

  try {
    const user = await setBanStatus(req.params.id as string, isBanned);
    return res.json({ message: `User ${isBanned ? 'banned' : 'unbanned'} successfully`, user });
  } catch (e) {
    const err = e instanceof AppError ? e : new AppError((e as Error).message, 400);
    return res.status(err.status).json({ message: err.message });
  }
};

// GET /api/admin/stats
export const getStats = async (_req: Request, res: Response): Promise<Response> => {
  const stats = await getDashboardStats();
  return res.json({ stats });
};

// GET /api/admin/users/:id
export const getUserHandler = async (req: Request, res: Response): Promise<Response> => {
  try {
    const data = await getUserById(req.params.id as string);
    return res.json(data);
  } catch (e) {
    const err = e instanceof AppError ? e : new AppError((e as Error).message, 400);
    return res.status(err.status).json({ message: err.message });
  }
};

// GET /api/admin/rides?status=&userId=&driverId=
export const listRidesHandler = async (req: Request, res: Response): Promise<Response> => {
  const { status, userId, driverId } = req.query as {
    status?: RideStatus;
    userId?: string;
    driverId?: string;
  };
  const rides = await listAdminRides({ status, userId, driverId });
  return res.json({ rides });
};

// GET /api/admin/rides/:id
export const getRideHandler = async (req: Request, res: Response): Promise<Response> => {
  try {
    const ride = await getRideById(req.params.id as string);
    return res.json({ ride });
  } catch (e) {
    const err = e instanceof AppError ? e : new AppError((e as Error).message, 400);
    return res.status(err.status).json({ message: err.message });
  }
};
