import express from 'express';
import { authenticate } from '../../middleware/auth.js';
import { getMyProfile, updateMyProfile } from './user.controller.js';

export const userRouter = express.Router();

userRouter.use(authenticate);

userRouter.get('/me', getMyProfile);
userRouter.patch('/me', updateMyProfile);
