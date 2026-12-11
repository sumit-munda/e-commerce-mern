import mongoose from "mongoose";
import { redis, redisTTL } from "../config/redis.js";
import { TryCatch } from "../middlewares/errorMiddleware.js";
import { orders } from "../models/orderModel.js";
import { users } from "../models/userModel.js";
import { invalidateCache } from "../utils/features.js";
import ErrorHandler from "../utils/utilityClass.js";
import {
  createOrderFromPayment,
  OrderServiceError,
} from "../services/orderService.js";

export const getUserOrders = TryCatch(async (req, res, next) => {
  const user = req.auth?.uid;

  if (!user) {
    return next(new ErrorHandler("Please login first", 401));
  }

  const key = `user-orders-${user}`;

  let userOrders;
  const cachedOrders = await redis.get(key);

  if (cachedOrders) {
    userOrders = JSON.parse(cachedOrders);
  } else {
    userOrders = await orders.find({ user });

    await redis.setex(key, redisTTL, JSON.stringify(userOrders));
  }

  res.status(200).json({
    success: true,
    userOrders,
  });
});

export const getAllOrders = TryCatch(async (req, res, next) => {
  const key = `all-orders`;

  let allOrders;
  allOrders = await redis.get(key);

  if (allOrders) allOrders = JSON.parse(allOrders);
  else {
    allOrders = await orders.find().populate("user", "name");
    await redis.setex(key, redisTTL, JSON.stringify(allOrders));
  }

  res.status(200).json({
    success: true,
    allOrders,
  });
});

export const getSingleOrder = TryCatch(async (req, res, next) => {
  const { id } = req.params;
  const authenticatedUID = req.auth?.uid;

  if (!authenticatedUID) {
    return next(new ErrorHandler("Please login first", 401));
  }

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid order ID", 400));
  }

  const orderRecord = await orders.findById(id);

  if (!orderRecord) {
    return next(new ErrorHandler("Order not found", 404));
  }

  if (String(orderRecord.user) !== authenticatedUID) {
    const requestingUser = await users.findById(authenticatedUID);

    if (!requestingUser || requestingUser.role !== "admin") {
      return next(new ErrorHandler("Access denied", 403));
    }
  }

  const key = `order-${id}`;
  const cachedOrder = await redis.get(key);

  let order;

  if (cachedOrder) {
    order = JSON.parse(cachedOrder);
  } else {
    order = await orders.findById(id).populate("user", "name");

    if (!order) return next(new ErrorHandler("Order not found", 404));

    await redis.setex(key, redisTTL, JSON.stringify(order));
  }

  res.status(200).json({
    success: true,
    order,
  });
});

export const postOrder = TryCatch(async (req, res, next) => {
  const userId = req.auth?.uid;
  const { paymentIntentId } = req.body;

  if (!userId) {
    return next(new ErrorHandler("Please login first", 401));
  }

  if (typeof paymentIntentId !== "string" || !paymentIntentId.trim()) {
    return next(new ErrorHandler("Invalid payment information", 400));
  }

  try {
    const result = await createOrderFromPayment(paymentIntentId.trim(), userId);

    // Invalidate affected caches only when a new order was created.
    if (result.created) {
      await invalidateCache({
        product: true,
        order: true,
        admin: true,
        userId,
        orderId: String(result.order._id),
        productId: result.order.orderItems.map((item) =>
          String(item.productId),
        ),
      });
    }

    res.status(result.created ? 201 : 200).json({
      success: true,
      message: result.created
        ? "Order placed successfully"
        : "Order already placed successfully",
    });
  } catch (error) {
    if (error instanceof OrderServiceError) {
      const status =
        error.code === "ACCESS_DENIED"
          ? 403
          : error.code === "QUOTE_UNAVAILABLE" ||
              error.code === "PAYMENT_VERIFICATION_FAILED" ||
              error.code === "PAYMENT_REFUNDED"
            ? 400
            : error.code === "INSUFFICIENT_STOCK"
              ? 409
              : 500;

      return next(new ErrorHandler(error.message, status));
    }

    throw error;
  }
});

export const processOrder = TryCatch(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid order ID", 400));
  }

  const order = await orders.findById(id);

  if (!order) {
    return next(new ErrorHandler("Order not found", 404));
  }

  switch (order.status) {
    case "Processing":
      order.status = "Shipped";
      break;

    case "Shipped":
      order.status = "Delivered";
      break;

    case "Delivered":
      return next(new ErrorHandler("Order is already delivered", 400));
  }

  await order.save();

  await invalidateCache({
    product: false,
    order: true,
    admin: true,
    userId: order.user,
    orderId: String(order._id),
  });

  res.status(200).json({
    success: true,
    message: "Order processed successfully",
  });
});

export const deleteOrder = TryCatch(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid order ID", 400));
  }

  const order = await orders.findById(id);

  if (!order) {
    return next(new ErrorHandler("Order not found", 404));
  }

  await order.deleteOne();

  await invalidateCache({
    product: false,
    order: true,
    admin: true,
    userId: order.user,
    orderId: String(order._id),
  });

  res.status(200).json({
    success: true,
    message: "Order deleted successfully",
  });
});
