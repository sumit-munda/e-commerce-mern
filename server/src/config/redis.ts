import "dotenv/config";
import {Redis} from "ioredis";

const redisUrl = process.env.REDIS_URI;

if (!redisUrl) {
  throw new Error("REDIS_URI environment variable is missing.");
}

export const redis = new Redis(redisUrl);

export const redisTTL = Number(process.env.REDIS_TTL ?? 60 * 60 * 4);

if (!Number.isInteger(redisTTL) || redisTTL <= 0) {
  throw new Error("REDIS_TTL must be a positive integer.");
}

redis.on("connect", () => console.log("Redis Connected"));
redis.on("error", (error) => console.error("Redis Error", error));
