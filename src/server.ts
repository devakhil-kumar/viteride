import dotenv from "dotenv";
dotenv.config();

import "./config/cloudinary.js";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { connectRedis } from "./config/redis.js";

const PORT = process.env.PORT || 4000;

const start = async () => {
  await connectRedis();
  await connectDB();
  app.listen(PORT, () => {
    console.log(
      `Viteride backend running in ${process.env.NODE_ENV || "development"} mode on port ${PORT}`,
    );
  });
};

start().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start server", err);
  process.exit(1);
});
