import express from "express";
import {
  changePassword,
  customerRegister,
  driverRegister,
  login,
  logout,
} from "./auth.controller.js";
import { authenticate } from "../../middleware/auth.js";

export const authRouter = express.Router();

authRouter.post("/customerregister", customerRegister);
authRouter.post("/driverregister", driverRegister);
authRouter.post("/login", login);
authRouter.post("/logout", authenticate, logout);
authRouter.post("/change-password", authenticate, changePassword);

// authRouter.post('/otp/send', sendOtp);
// authRouter.post('/otp/verify', verifyOtpHandler);
