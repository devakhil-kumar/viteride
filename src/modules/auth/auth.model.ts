import mongoose from 'mongoose';
import { IUser, IUserModel, AppError } from '../../shared/types/index.js';

const userSchema = new mongoose.Schema<IUser, IUserModel>({
  name:       { type: String, required: true, trim: true },
  phone:      { type: String, required: true, unique: true, trim: true },
  email:      { type: String, trim: true, lowercase: true, default: null, sparse: true },
  role:       { type: String, enum: ['user', 'driver', 'superadmin'], default: 'user' },
  isBanned:   { type: Boolean, default: false },
  isVerified: { type: Boolean, default: false },
  createdAt:  { type: Date, default: Date.now },
});

userSchema.statics.createUser = async function ({
  name,
  phone,
  email,
  role = 'user',
}: {
  name: string;
  phone: string;
  email?: string;
  role?: 'user' | 'driver' | 'superadmin';
}): Promise<IUser> {
  const existing = await this.findOne({ phone });
  if (existing) throw new AppError('Phone number already registered', 400);

  const user = new this({ name, phone, email: email ?? null, role });
  await user.save();
  return user;
};

export const User = (mongoose.models.User || mongoose.model<IUser, IUserModel>('User', userSchema)) as IUserModel;
