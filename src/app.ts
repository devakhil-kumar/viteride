import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import xss from 'xss-clean';
import { notFoundHandler, errorHandler } from './middleware/error';
import { authRouter } from './modules/auth/auth.routes';
import { rideRouter } from './modules/ride/ride.routes';
import { driverRouter } from './modules/driver/driver.routes';
import { docsRouter } from './docs/docs.routes';

const app = express();

app.use('/api/docs', docsRouter);

app.use(helmet());
app.use(cors({ origin: true }));
app.use(express.json({ limit: '10kb' }));
app.use(xss());
app.use(morgan('tiny'));

const limiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  max: Number(process.env.RATE_LIMIT_MAX || 100),
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(limiter);

app.use('/api/auth', authRouter);
app.use('/api/rides', rideRouter);
app.use('/api/driver', driverRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
