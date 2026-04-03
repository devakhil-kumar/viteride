import mongoose from 'mongoose';
import { User } from '../modules/auth/auth.model.js';

export const connectDB = async (): Promise<void> => {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI environment variable is not set');

  await mongoose.connect(uri);

  console.log(`Connected to MongoDB ${mongoose.connection.host}:${mongoose.connection.port}`);

  const superAdminPhone = process.env.SUPERADMIN_PHONE ?? '+919999999999';
  const superAdminEmail = 'admin@viteride.com';

  // Check by phone OR email — handles both fresh and migrated DBs
  const superAdmin = await User.findOne({ $or: [{ phone: superAdminPhone }, { email: superAdminEmail }] });
  if (!superAdmin) {
    const admin = await User.createUser({
      name: 'Super Admin',
      phone: superAdminPhone,
      email: superAdminEmail,
      role: 'superadmin',
    });
    await User.findByIdAndUpdate(admin._id, { isVerified: true });
    console.log(`Superadmin seeded: phone=${superAdminPhone}`);
  } else if (!superAdmin.phone || superAdmin.phone !== superAdminPhone) {
    // Migrate old admin — add phone field if missing
    await User.findByIdAndUpdate(superAdmin._id, { phone: superAdminPhone, isVerified: true });
    console.log(`Superadmin migrated: phone=${superAdminPhone} added`);
  }
};
