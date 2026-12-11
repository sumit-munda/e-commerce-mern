import { firebaseAuth } from "../config/firebaseAdmin.js";
import { users } from "../models/userModel.js";
import ErrorHandler from "../utils/utilityClass.js";
import { TryCatch } from "./errorMiddleware.js";

export const authenticate = TryCatch(async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer")) {
    return next(new ErrorHandler("Please login first", 401));
  }

  const token = authHeader.split(" ")[1];

  try {
    const decodedToken = await firebaseAuth.verifyIdToken(token);

    req.auth = {
      uid: decodedToken.uid,
    };

    next();
  } catch {
    next(new ErrorHandler("Invalid or expired authentication token", 401));
  }
});

export const adminOnly = TryCatch(async (req, res, next) => {
  const uid = req.auth?.uid;

  if (!uid) {
    return next(new ErrorHandler("Please login first", 401));
  }

  const user = await users.findById(uid);

  if (!user) {
    return next(new ErrorHandler("User not found", 404));
  }

  if (user.role !== "admin") {
    return next(new ErrorHandler("Admin access required", 403));
  }

  next();
});
