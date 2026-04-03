import express from 'express';
import { authenticate, authorize } from '../../middleware/auth';
import { goOnline, updateLocation, goOffline, getStatus } from './driver.controller';

export const driverRouter = express.Router();

driverRouter.use(authenticate, authorize('driver'));

driverRouter.post('/online', goOnline);
driverRouter.post('/location', updateLocation);
driverRouter.post('/offline', goOffline);
driverRouter.get('/status', getStatus);
