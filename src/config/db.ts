import mongoose from 'mongoose';
import { User } from '../modules/auth/auth.model.js';

export const connectDB = async (): Promise<void> => {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI environment variable is not set');

  await mongoose.connect(uri);

  console.log(`Connected to MongoDB ${mongoose.connection.host}:${mongoose.connection.port}`);

  const superAdminEmail = 'admin@viteride.com';
  const superAdmin = await User.findOne({ email: superAdminEmail });
  if (!superAdmin) {
    await User.createUser({
      name: 'Super Admin',
      email: superAdminEmail,
      password: 'Admin@123',
      role: 'superadmin',
    });
    console.log('Superadmin seeded: admin@viteride.com / Admin@123');
  }
};
