import mongoose, { Document, Model } from "mongoose";

// ─── Vehicle Sub-document ──────────────────────────────────────────────────────

export interface IVehicle {
  _id: mongoose.Types.ObjectId;
  make: string;
  model: string;
  vehicleType: string;
  licensePlate: string;
  color: string;
  isActive: boolean;
}

// ─── User Interface ────────────────────────────────────────────────────────────

export interface IUser extends Document {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: "customer" | "driver" | "superadmin";
  profilePicture: string | null;
  address: string | null; // null on register, customer edit pe update hoga
  isBanned: boolean;
  isVerified: boolean;
  vehicles: IVehicle[];
  createdAt: Date;
  updatedAt: Date;
}

// ─── Static Methods Interface ──────────────────────────────────────────────────

export interface IUserModel extends Model<IUser> {
  createCustomer(data: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<IUser>;

  createDriver(data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    vehicle: Omit<IVehicle, "_id" | "isActive">;
  }): Promise<IUser>;
}

// ─── Vehicle Sub-Schema ────────────────────────────────────────────────────────

const vehicleSchema = new mongoose.Schema<IVehicle>({
  make: { type: String, required: true, trim: true },
  model: { type: String, required: true, trim: true },
  vehicleType: { type: String, required: true, trim: true },
  licensePlate: { type: String, required: true, trim: true, uppercase: true },
  color: { type: String, required: true, trim: true },
  isActive: { type: Boolean, default: false },
});

// ─── User Schema ───────────────────────────────────────────────────────────────

const userSchema = new mongoose.Schema<IUser, IUserModel>(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    phone: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["customer", "driver", "superadmin"],
      default: "customer",
    },
    profilePicture: { type: String, default: null },
    address: { type: String, default: null }, // ← new field
    isBanned: { type: Boolean, default: false },
    isVerified: { type: Boolean, default: false },
    vehicles: { type: [vehicleSchema], default: [] },
  },
  { timestamps: true },
);

// ─── Static: createCustomer ────────────────────────────────────────────────────

userSchema.statics.createCustomer = async function ({
  name,
  email,
  phone,
  password,
}: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<IUser> {
  const existingEmail = await this.findOne({ email });
  if (existingEmail) throw new Error("Email already in use");

  const existingPhone = await this.findOne({ phone });
  if (existingPhone) throw new Error("Phone number already in use");

  // profilePicture and address default null — set on edit profile
  const user = new this({ name, email, phone, password, role: "customer" });
  await user.save();
  return user;
};

// ─── Static: createDriver ──────────────────────────────────────────────────────

userSchema.statics.createDriver = async function ({
  name,
  email,
  phone,
  password,
  vehicle,
}: {
  name: string;
  email: string;
  phone: string;
  password: string;
  vehicle: Omit<IVehicle, "_id" | "isActive">;
}): Promise<IUser> {
  const existingEmail = await this.findOne({ email });
  if (existingEmail) throw new Error("Email already in use");

  const existingPhone = await this.findOne({ phone });
  if (existingPhone) throw new Error("Phone number already in use");

  const user = new this({
    name,
    email,
    phone,
    password,
    role: "driver",
    vehicles: [{ ...vehicle, isActive: true }],
  });
  await user.save();
  return user;
};

// ─── Export ────────────────────────────────────────────────────────────────────

export const User = (mongoose.models.User ||
  mongoose.model<IUser, IUserModel>("User", userSchema)) as IUserModel;
