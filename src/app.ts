import "./config/cloudinary.js";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import xss from "xss-clean";
import { notFoundHandler, errorHandler } from "./middleware/error.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { rideRouter } from "./modules/ride/ride.routes.js";
import { driverRouter } from "./modules/driver/driver.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { customerRouter } from "./modules/user/user.routes.js";
import { docsRouter } from "./docs/docs.routes.js";
import { notificationRouter } from "./modules/user/notification.routes.js";

const app = express();

app.use("/api/docs", docsRouter);

app.use(helmet());
app.use(cors({ origin: true }));
app.use(express.json({ limit: "10kb" }));
app.use(xss());
app.use(morgan("tiny"));

const limiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  max: Number(process.env.RATE_LIMIT_MAX || 100),
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(limiter);

app.use("/api/auth", authRouter);
app.use("/api/rides", rideRouter);
app.use("/api/driver", driverRouter);
app.use("/api/admin", adminRouter);
app.use("/api/customer", customerRouter);
app.use("/api/customer/notifications", notificationRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
