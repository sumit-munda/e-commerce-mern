import { redis } from "../config/redis.js";

const keepAlive = async () => {
  try {
    await redis.set("keep-alive", "ping", "EX", 60 * 60 * 24);
    console.log(`[${new Date().toISOString()}] 🔄 Redis pinged.`);
    process.exit(0);
  } catch (error) {
    console.error("❌ Failed to ping Redis:", error);
    process.exit(1);
  }
};

keepAlive();
