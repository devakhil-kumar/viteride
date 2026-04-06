import express from 'express';
import { authenticate, authorize } from '../../middleware/auth.js';
import {
  getApplications,
  approveApplicationHandler,
  rejectApplicationHandler,
  getUsers,
  banUserHandler,
  getStats,
  getUserHandler,
  listRidesHandler,
  getRideHandler,
} from './admin.controller.js';

export const adminRouter = express.Router();

adminRouter.use(authenticate, authorize('superadmin'));

adminRouter.get('/applications', getApplications);
adminRouter.patch('/applications/:id/approve', approveApplicationHandler);
adminRouter.patch('/applications/:id/reject', rejectApplicationHandler);

adminRouter.get('/users', getUsers);
adminRouter.patch('/users/:id/ban', banUserHandler);
adminRouter.get('/users/:id', getUserHandler);

adminRouter.get('/stats', getStats);

adminRouter.get('/rides', listRidesHandler);
adminRouter.get('/rides/:id', getRideHandler);
