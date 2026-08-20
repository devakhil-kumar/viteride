import express from 'express';
import { authenticate, authorize } from '../../middleware/auth.js';
import { requestRide, listMyRides, listAllRides, assignRide, acceptRide, changeRideStatus } from './ride.controller.js';

export const rideRouter = express.Router();

rideRouter.use(authenticate);

rideRouter.post('/request', authorize('customer'), requestRide);
rideRouter.get('/me', listMyRides);

rideRouter.post('/accept', authorize('driver'), acceptRide);

rideRouter.patch('/status', authorize('driver', 'customer', 'superadmin'), changeRideStatus);

rideRouter.post('/assign', authorize('superadmin'), assignRide);
rideRouter.get('/all', authorize('superadmin'), listAllRides);
