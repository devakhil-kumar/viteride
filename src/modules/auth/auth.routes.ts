import express from 'express';
import { login, register, logout, sendOtp, verifyOtpHandler } from './auth.controller.js';
import { authenticate } from '../../middleware/auth.js';

export const authRouter = express.Router();

authRouter.post('/register', register);
authRouter.post('/login', login);
authRouter.post('/logout', authenticate, logout);

authRouter.post('/otp/send', sendOtp);
authRouter.post('/otp/verify', verifyOtpHandler);
