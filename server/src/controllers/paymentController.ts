import mongoose from "mongoose";
import { stripe } from "../config/stripe.js";
import { TryCatch } from "../middlewares/errorMiddleware.js";
import { checkoutQuotes } from "../models/checkoutQuoteModel.js";
import { coupons } from "../models/couponModel.js";
import ErrorHandler from "../utils/utilityClass.js";
import { products } from "../models/productModel.js";

export const createPaymentIntent = TryCatch(async (req, res, next) => {
  const { checkoutAttemptId, shippingInfo, orderItems, couponCode } = req.body;

  const userId = req.auth?.uid;

  if (!userId) {
    return next(new ErrorHandler("Please login first", 401));
  }

  if (
    typeof checkoutAttemptId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      checkoutAttemptId,
    )
  ) {
    return next(new ErrorHandler("Invalid checkout attempt", 400));
  }

  // Validate shipping information.
  const requiredShippingFields = [
    "address",
    "city",
    "state",
    "country",
    "pinCode",
  ];

  if (
    !shippingInfo ||
    requiredShippingFields.some(
      (field) =>
        typeof shippingInfo[field] !== "string" || !shippingInfo[field].trim(),
    )
  ) {
    return next(
      new ErrorHandler("Please provide complete shipping information", 400),
    );
  }

  if (!/^\d{6}$/.test(shippingInfo.pinCode.trim())) {
    return next(new ErrorHandler("Invalid PIN code", 400));
  }

  // Validate order items.
  if (!Array.isArray(orderItems) || orderItems.length === 0) {
    return next(new ErrorHandler("Your cart is empty", 400));
  }

  const productIds = new Set<string>();
  const verifiedItems = [];

  for (const item of orderItems) {
    if (
      !item ||
      typeof item.productId !== "string" ||
      !mongoose.isValidObjectId(item.productId) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1
    ) {
      return next(new ErrorHandler("Invalid cart items", 400));
    }

    if (productIds.has(item.productId)) {
      return next(new ErrorHandler("Duplicate cart items detected", 400));
    }

    productIds.add(item.productId);

    const product = await products.findById(item.productId);

    if (!product) {
      return next(
        new ErrorHandler("A product in your cart was not found", 404),
      );
    }

    if (product.stock < item.quantity) {
      return next(
        new ErrorHandler(
          `Insufficient stock for ${product.name}. Available: ${product.stock}`,
          400,
        ),
      );
    }

    if (
      !Number.isFinite(product.price) ||
      product.price < 0 ||
      !product.photos[0]?.url
    ) {
      return next(
        new ErrorHandler(
          `Invalid product information for ${product.name}`,
          400,
        ),
      );
    }

    verifiedItems.push({
      productId: product._id,
      name: product.name,
      photo: product.photos[0].url,
      price: product.price,
      quantity: item.quantity,
    });
  }

  // Calculate subtotal using database prices.
  const subtotal =
    Math.round(
      verifiedItems.reduce((sum, item) => sum + item.price * item.quantity, 0) *
        100,
    ) / 100;

  const tax = Math.round(subtotal * 0.18);

  const shippingCharges = subtotal > 1000 ? 0 : 200;

  // Validate and calculate the coupon discount.
  let discount = 0;
  let normalizedCouponCode: string | undefined;

  if (couponCode !== undefined && couponCode !== null && couponCode !== "") {
    if (typeof couponCode !== "string") {
      return next(new ErrorHandler("Invalid coupon code", 400));
    }

    normalizedCouponCode = couponCode.trim().toUpperCase();

    if (!normalizedCouponCode) {
      return next(new ErrorHandler("Invalid coupon code", 400));
    }

    const coupon = await coupons.findOne({
      code: {
        $regex: `^${normalizedCouponCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      },
    });

    if (!coupon) {
      return next(new ErrorHandler("Invalid coupon code", 400));
    }

    if (!Number.isFinite(coupon.amount) || coupon.amount <= 0) {
      return next(new ErrorHandler("Invalid coupon discount", 400));
    }

    discount = Math.min(coupon.amount, subtotal);
  }

  const total =
    Math.round((subtotal + tax + shippingCharges - discount) * 100) / 100;

  const amountInPaise = Math.round(total * 100);

  if (!Number.isSafeInteger(amountInPaise) || amountInPaise <= 0) {
    return next(new ErrorHandler("Invalid payment amount", 400));
  }

  // Find an existing quote for this checkout attempt.
  let checkoutQuote = await checkoutQuotes.findOne({
    checkoutAttemptId,
    user: userId,
  });

  const normalizedShippingInfo = {
    address: shippingInfo.address.trim(),
    city: shippingInfo.city.trim(),
    state: shippingInfo.state.trim(),
    country: shippingInfo.country.trim(),
    pinCode: shippingInfo.pinCode.trim(),
  };

  if (checkoutQuote) {
    // Verify that the existing quote matches the current checkout.
    const existingItems = checkoutQuote.orderItems.map((item) => ({
      productId: String(item.productId),
      name: item.name,
      photo: item.photo,
      price: item.price,
      quantity: item.quantity,
    }));

    const currentItems = verifiedItems.map((item) => ({
      productId: String(item.productId),
      name: item.name,
      photo: item.photo,
      price: item.price,
      quantity: item.quantity,
    }));

    const sameShippingInfo =
      checkoutQuote.shippingInfo?.address === normalizedShippingInfo.address &&
      checkoutQuote.shippingInfo?.city === normalizedShippingInfo.city &&
      checkoutQuote.shippingInfo?.state === normalizedShippingInfo.state &&
      checkoutQuote.shippingInfo?.country === normalizedShippingInfo.country &&
      checkoutQuote.shippingInfo?.pinCode === normalizedShippingInfo.pinCode;

    const sameCheckout =
      sameShippingInfo &&
      JSON.stringify(existingItems) === JSON.stringify(currentItems) &&
      checkoutQuote.subtotal === subtotal &&
      checkoutQuote.tax === tax &&
      checkoutQuote.shippingCharges === shippingCharges &&
      checkoutQuote.discount === discount &&
      checkoutQuote.total === total &&
      (checkoutQuote.couponCode ?? null) === (normalizedCouponCode ?? null);

    if (!sameCheckout) {
      return next(
        new ErrorHandler(
          "Checkout details have changed. Please start a new checkout attempt.",
          409,
        ),
      );
    }

    if (checkoutQuote.status !== "Pending") {
      return next(
        new ErrorHandler(
          "This checkout attempt is no longer available. Please start a new checkout.",
          409,
        ),
      );
    }

    // Reuse an existing PaymentIntent if one was already created.
    if (checkoutQuote.paymentIntentId) {
      const existingPaymentIntent = await stripe.paymentIntents.retrieve(
        checkoutQuote.paymentIntentId,
      );

      if (
        existingPaymentIntent.amount !== amountInPaise ||
        existingPaymentIntent.currency !== "inr" ||
        existingPaymentIntent.metadata.checkoutQuoteId !==
          checkoutQuote._id.toString() ||
        existingPaymentIntent.metadata.userId !== userId
      ) {
        return next(
          new ErrorHandler(
            "Existing payment information could not be verified.",
            409,
          ),
        );
      }

      if (
        ![
          "requires_payment_method",
          "requires_confirmation",
          "requires_action",
        ].includes(existingPaymentIntent.status)
      ) {
        return next(
          new ErrorHandler(
            "This payment is already processing or completed. Please check your orders.",
            409,
          ),
        );
      }

      res.status(200).json({
        success: true,
        clientSecret: existingPaymentIntent.client_secret,
        paymentIntentId: existingPaymentIntent.id,
        checkoutQuoteId: checkoutQuote._id,
      });

      return;
    }
  } else {
    // Create a new trusted checkout quote.
    try {
      checkoutQuote = await checkoutQuotes.create({
        checkoutAttemptId,
        user: userId,
        shippingInfo: normalizedShippingInfo,
        orderItems: verifiedItems,
        subtotal,
        tax,
        shippingCharges,
        discount,
        total,
        couponCode: normalizedCouponCode,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      });
    } catch (error) {
      // Another simultaneous request may have created this quote first.
      const mongoError = error as { code?: number };

      if (mongoError.code !== 11000) {
        throw error;
      }

      checkoutQuote = await checkoutQuotes.findOne({
        checkoutAttemptId,
        user: userId,
      });

      if (!checkoutQuote) {
        throw error;
      }
    }
  }

  // Create PaymentIntent using the server-calculated amount.
  const paymentIntent = await stripe.paymentIntents.create(
    {
      amount: amountInPaise,
      currency: "inr",
      metadata: {
        checkoutQuoteId: checkoutQuote._id.toString(),
        userId,
      },
    },
    {
      idempotencyKey: `checkout-${checkoutQuote._id}`,
    },
  );

  checkoutQuote.paymentIntentId = paymentIntent.id;

  await checkoutQuote.save();

  res.status(201).json({
    success: true,
    clientSecret: paymentIntent.client_secret,
    paymentIntentId: paymentIntent.id,
    checkoutQuoteId: checkoutQuote._id,
  });
});

export const newCoupon = TryCatch(async (req, res, next) => {
  const { code, amount } = req.body;

  if (
    typeof code !== "string" ||
    !code.trim() ||
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 100000
  ) {
    return next(
      new ErrorHandler(
        "Please provide a valid coupon code and discount amount (₹0.01–₹100,000)",
        400,
      ),
    );
  }

  const normalizedCode = code.trim().toUpperCase();

  if (normalizedCode.length < 3 || normalizedCode.length > 50) {
    return next(
      new ErrorHandler("Coupon code must be between 3 and 50 characters", 400),
    );
  }

  const existingCoupon = await coupons.findOne({ code: normalizedCode });

  if (existingCoupon) {
    return next(
      new ErrorHandler("A coupon with this code already exists", 409),
    );
  }

  try {
    await coupons.create({ code: normalizedCode, amount });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      return next(
        new ErrorHandler("A coupon with this code already exists", 409),
      );
    }

    throw error;
  }

  res.status(201).json({
    success: true,
    message: `Coupon ${normalizedCode} created successfully`,
  });
});

export const applyDiscount = TryCatch(async (req, res, next) => {
  const { coupon } = req.query;

  if (typeof coupon !== "string" || !coupon.trim()) {
    return next(new ErrorHandler("Invalid coupon code", 400));
  }

  const normalizedCode = coupon.trim().toUpperCase();

  if (normalizedCode.length < 3 || normalizedCode.length > 50) {
    return next(new ErrorHandler("Invalid coupon code", 400));
  }

  const discount = await coupons.findOne({ code: normalizedCode });

  if (!discount) {
    return next(new ErrorHandler("Invalid coupon code", 400));
  }

  res.status(200).json({
    success: true,
    discount: discount.amount,
  });
});

export const allCoupons = TryCatch(async (req, res, next) => {
  const allCoupons = await coupons.find({});

  res.status(200).json({
    success: true,
    allCoupons,
  });
});

export const getCoupon = TryCatch(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid Coupon ID", 400));
  }

  const coupon = await coupons.findById(id);

  if (!coupon) return next(new ErrorHandler("Coupon not found", 404));

  res.status(200).json({
    success: true,
    coupon,
  });
});

export const updateCoupon = TryCatch(async (req, res, next) => {
  const { id } = req.params;
  const { code, amount } = req.body;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid Coupon ID", 400));
  }

  const coupon = await coupons.findById(id);

  if (!coupon) {
    return next(new ErrorHandler("Invalid Coupon ID", 404));
  }

  if (code === undefined && amount === undefined) {
    return next(
      new ErrorHandler("Please provide at least one field to update", 400),
    );
  }

  if (code !== undefined) {
    if (typeof code !== "string" || !code.trim()) {
      return next(new ErrorHandler("Please provide a valid coupon code", 400));
    }

    const normalizedCode = code.trim().toUpperCase();

    if (normalizedCode.length < 3 || normalizedCode.length > 50) {
      return next(
        new ErrorHandler(
          "Coupon code must be between 3 and 50 characters",
          400,
        ),
      );
    }

    const existingCoupon = await coupons.findOne({
      code: normalizedCode,
      _id: { $ne: id },
    });

    if (existingCoupon) {
      return next(
        new ErrorHandler("A coupon with this code already exists", 409),
      );
    }

    coupon.code = normalizedCode;
  }

  if (amount !== undefined) {
    if (
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 100000
    ) {
      return next(
        new ErrorHandler(
          "Discount amount must be between ₹0.01 and ₹100,000",
          400,
        ),
      );
    }

    coupon.amount = amount;
  }

  try {
    await coupon.save();
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      return next(
        new ErrorHandler("A coupon with this code already exists", 409),
      );
    }

    throw error;
  }

  res.status(200).json({
    success: true,
    message: `Coupon ${coupon.code} updated successfully`,
  });
});

export const deleteCoupon = TryCatch(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new ErrorHandler("Invalid Coupon ID", 400));
  }

  const coupon = await coupons.findById(id);

  if (!coupon) {
    return next(new ErrorHandler("Coupon not found", 404));
  }

  await coupon.deleteOne();

  res.status(200).json({
    success: true,
    message: `Coupon deleted successfully`,
  });
});
