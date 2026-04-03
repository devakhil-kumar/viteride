import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { IUser, IUserModel, AppError } from '../../shared/types/index.js';

const userSchema = new mongoose.Schema<IUser, IUserModel>({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user', 'driver', 'superadmin'], default: 'user' },
  isBanned: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

userSchema.methods.comparePassword = function (password: string): Promise<boolean> {
  return bcrypt.compare(password, this.passwordHash as string);
};

userSchema.statics.createUser = async function ({
  name,
  email,
  password,
  role = 'user',
}: {
  name: string;
  email: string;
  password: string;
  role?: 'user' | 'driver' | 'superadmin';
}): Promise<IUser> {
  const existing = await this.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new AppError('Email already exists', 400);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = new this({ name, email: email.toLowerCase(), passwordHash, role });
  await user.save();
  return user;
};

export const User = (mongoose.models.User || mongoose.model<IUser, IUserModel>('User', userSchema)) as IUserModel;
