import express from 'express';
import { authenticate, authorize } from '../../middleware/auth.js';
import { requestRide, listMyRides, listAllRides, assignRide, changeRideStatus } from './ride.controller.js';

export const rideRouter = express.Router();

rideRouter.use(authenticate);

rideRouter.post('/request', authorize('user'), requestRide);
rideRouter.get('/me', listMyRides);

rideRouter.patch('/status', authorize('driver', 'user', 'superadmin'), changeRideStatus);

rideRouter.post('/assign', authorize('superadmin'), assignRide);
rideRouter.get('/all', authorize('superadmin'), listAllRides);
