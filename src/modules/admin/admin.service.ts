import { Types } from 'mongoose';
import { User } from '../auth/auth.model.js';
import { DriverApplication } from './driver-application.model.js';
import { AppError, ApplicationStatus } from '../../shared/types/index.js';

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
