import { NextFunction, Request, Response } from "express";
import type { PostUserRequestBody } from "../types/types.js";
import { users } from "../models/userModel.js";
import { TryCatch } from "../middlewares/errorMiddleware.js";
import ErrorHandler from "../utils/utilityClass.js";

export const postUser = TryCatch(
  async (
    req: Request<{}, {}, PostUserRequestBody>,
    res: Response,
    next: NextFunction,
  ) => {
    const { name, email, photo, _id } = req.body;

    if (!_id || !name || !email || !photo) {
      return next(new ErrorHandler("Please provide all required fields", 400));
    }

    const authenticatedUID = req.auth?.uid;

    if (!authenticatedUID || authenticatedUID !== _id) {
      return next(new ErrorHandler("Unauthorized user", 403));
    }

    const existingUser = await users.findById(authenticatedUID);

    if (existingUser) {
      res.status(200).json({
        success: true,
        message: `Welcome back, ${existingUser.name}`,
      });
      return;
    }

    const user = await users.create({
      _id: authenticatedUID,
      name,
      email,
      photo,
      role: "user",
    });

    res.status(201).json({
      success: true,
      message: `Welcome, ${user.name}`,
    });
  },
);

export const getAllUsers = TryCatch(async (req, res, next) => {
  const allUsers = await users.find({});
  res.status(200).json({
    success: true,
    users: allUsers,
  });
});

export const getUser = TryCatch(async (req, res, next) => {
  const requestedId = req.params.id;
  const authenticatedUID = req.auth?.uid;

  if (!authenticatedUID) {
    return next(new ErrorHandler("Please login first", 401));
  }

  if (requestedId !== authenticatedUID) {
    const requestingUser = await users.findById(authenticatedUID);

    if (!requestingUser || requestingUser.role !== "admin") {
      return next(new ErrorHandler("Access denied", 403));
    }
  }

  const user = await users.findById(requestedId);

  if (!user) {
    return next(new ErrorHandler("User not found", 404));
  }

  res.status(200).json({
    success: true,
    user,
  });
});

export const deleteUser = TryCatch(async (req, res, next) => {
  const id = req.params.id;
  const authenticatedUID = req.auth?.uid;

  if (!authenticatedUID) {
    return next(new ErrorHandler("Please login first", 401));
  }

  if (id === authenticatedUID) {
    return next(new ErrorHandler("You cannot delete your own account", 403));
  }

  const user = await users.findById(id);

  if (!user) {
    return next(new ErrorHandler("User not found", 404));
  }

  if (user.role === "admin") {
    return next(new ErrorHandler("Cannot delete another administrator", 403));
  }

  await user.deleteOne();

  res.status(200).json({
    success: true,
    message: "User Deleted Successfully",
  });
});
