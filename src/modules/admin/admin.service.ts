import { Types } from 'mongoose';
import { User } from '../auth/auth.model.js';
import { DriverApplication } from './driver-application.model.js';
import { Ride } from '../ride/ride.model.js';
import { AppError, ApplicationStatus, RideStatus } from '../../shared/types/index.js';

export const listApplications = async (status?: ApplicationStatus) => {
  const filter = status ? { status } : {};
  return DriverApplication.find(filter)
    .populate('userId', 'name email role')
    .populate('reviewedBy', 'name email')
    .sort({ submittedAt: -1 });
};

export const approveApplication = async (id: string, adminId: string) => {
  const application = await DriverApplication.findById(id);
  if (!application) throw new AppError('Application not found', 404);
  if (application.status !== 'pending') throw new AppError('Application is not pending', 409);

  application.status = 'approved';
  application.reviewedAt = new Date();
  application.reviewedBy = new Types.ObjectId(adminId);
  await application.save();

  // Upgrade user role to driver
  await User.findByIdAndUpdate(application.userId, { role: 'driver' });

  return application.populate([
    { path: 'userId', select: 'name email role' },
    { path: 'reviewedBy', select: 'name email' },
  ]);
};

export const rejectApplication = async (id: string, adminId: string, reason: string) => {
  const application = await DriverApplication.findById(id);
  if (!application) throw new AppError('Application not found', 404);
  if (application.status !== 'pending') throw new AppError('Application is not pending', 409);

  application.status = 'rejected';
  application.rejectionReason = reason;
  application.reviewedAt = new Date();
  application.reviewedBy = new Types.ObjectId(adminId);
  await application.save();

  return application.populate([
    { path: 'userId', select: 'name email role' },
    { path: 'reviewedBy', select: 'name email' },
  ]);
};

export const listUsers = async () => {
  return User.find({}, 'name email role isBanned createdAt').sort({ createdAt: -1 });
};

export const setBanStatus = async (userId: string, isBanned: boolean) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { isBanned },
    { new: true, select: 'name email role isBanned' },
  );
  if (!user) throw new AppError('User not found', 404);
  return user;
};

export const getDashboardStats = async () => {
  const [usersByRole, bannedCount, ridesByStatus, appsByStatus] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    User.countDocuments({ isBanned: true }),
    Ride.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    DriverApplication.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const roleMap: Record<string, number> = { user: 0, driver: 0, superadmin: 0 };
  for (const r of usersByRole) roleMap[r._id as string] = r.count as number;

  const rideMap: Record<RideStatus, number> = { requested: 0, assigned: 0, started: 0, completed: 0, cancelled: 0 };
  for (const r of ridesByStatus) rideMap[r._id as RideStatus] = r.count as number;

  const appMap: Record<ApplicationStatus, number> = { pending: 0, approved: 0, rejected: 0 };
  for (const r of appsByStatus) appMap[r._id as ApplicationStatus] = r.count as number;

  const totalUsers = Object.values(roleMap).reduce((a, b) => a + b, 0);
  const totalRides = Object.values(rideMap).reduce((a, b) => a + b, 0);
  const totalApps  = Object.values(appMap).reduce((a, b) => a + b, 0);

  return {
    users:        { total: totalUsers, byRole: roleMap, banned: bannedCount },
    rides:        { total: totalRides, byStatus: rideMap },
    applications: { total: totalApps,  byStatus: appMap },
  };
};

export const getUserById = async (userId: string) => {
  const user = await User.findById(userId, 'name phone email role isBanned isVerified createdAt');
  if (!user) throw new AppError('User not found', 404);

  const rides = await Ride.find({
    $or: [{ userId: new Types.ObjectId(userId) }, { driverId: new Types.ObjectId(userId) }],
  })
    .populate('driverId', 'name email')
    .sort({ requestedAt: -1 })
    .limit(20);

  return { user, rides };
};

export const listAdminRides = async (filters: {
  status?: RideStatus;
  userId?: string;
  driverId?: string;
}) => {
  const query: Record<string, unknown> = {};
  if (filters.status)   query.status   = filters.status;
  if (filters.userId)   query.userId   = new Types.ObjectId(filters.userId);
  if (filters.driverId) query.driverId = new Types.ObjectId(filters.driverId);

  return Ride.find(query)
    .populate('userId',   'name email phone')
    .populate('driverId', 'name email phone')
    .sort({ requestedAt: -1 });
};

export const getRideById = async (rideId: string) => {
  const ride = await Ride.findById(rideId)
    .populate('userId',   'name email phone role')
    .populate('driverId', 'name email phone role');
  if (!ride) throw new AppError('Ride not found', 404);
  return ride;
};
