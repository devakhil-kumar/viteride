import express from 'express';
import { authenticate, authorize } from '../../middleware/auth.js';
import { goOnline, updateLocation, goOffline, getStatus, applyAsDriver } from './driver.controller.js';

export const driverRouter = express.Router();

// Apply route — for users wanting to become drivers (before driver-only guard)
driverRouter.post('/apply', authenticate, authorize('user'), applyAsDriver);

// All routes below require driver role
driverRouter.use(authenticate, authorize('driver'));

driverRouter.post('/online', goOnline);
driverRouter.post('/location', updateLocation);
driverRouter.post('/offline', goOffline);
driverRouter.get('/status', getStatus);
