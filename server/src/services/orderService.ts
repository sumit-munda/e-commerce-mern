import mongoose from "mongoose";
import { checkoutQuotes } from "../models/checkoutQuoteModel.js";
import { orders } from "../models/orderModel.js";
import { products } from "../models/productModel.js";
import { stripe } from "../config/stripe.js";

export class OrderServiceError extends Error {
  constructor(
    message: string,
    public code: string,
    public refundStatus?: string | null,
  ) {
    super(message);
    this.name = "OrderServiceError";
  }
}

class InsufficientStockError extends Error {
  constructor(productName: string) {
    super(`Insufficient stock for ${productName}`);
    this.name = "InsufficientStockError";
  }
}

const refundInsufficientStockPayment = async (
  quoteId: mongoose.Types.ObjectId,
  paymentIntentId: string,
) => {
  let quote = await checkoutQuotes.findOne({
    _id: quoteId,
    paymentIntentId,
  });

  if (!quote) {
    throw new OrderServiceError(
      "Checkout quote not found while processing refund",
      "QUOTE_UNAVAILABLE",
    );
  }

  if (quote.status === "Refunded") {
    return {
      refundId: quote.refundId,
      refundStatus: quote.refundStatus,
    };
  }

  if (!["Pending", "Refunding"].includes(quote.status)) {
    throw new OrderServiceError(
      "Checkout quote is not eligible for a refund",
      "REFUND_NOT_ALLOWED",
    );
  }

  if (quote.status === "Pending") {
    quote = await checkoutQuotes.findOneAndUpdate(
      {
        _id: quoteId,
        paymentIntentId,
        status: "Pending",
      },
      {
        $set: { status: "Refunding" },
      },
      { new: true },
    );

    if (!quote) {
      throw new OrderServiceError(
        "Refund processing state could not be established",
        "REFUND_STATE_UNCERTAIN",
      );
    }
  }

  let refund;

  try {
    if (quote.refundId) {
      refund = await stripe.refunds.retrieve(quote.refundId);
    } else {
      const existingRefunds = await stripe.refunds.list({
        payment_intent: paymentIntentId,
        limit: 100,
      });

      const matchingRefund = existingRefunds.data.find(
        (candidate) =>
          candidate.metadata?.checkoutQuoteId === quote._id.toString() &&
          candidate.metadata?.userId === quote.user,
      );

      refund = matchingRefund
        ? await stripe.refunds.retrieve(matchingRefund.id)
        : await stripe.refunds.create(
            {
              payment_intent: paymentIntentId,
              metadata: {
                checkoutQuoteId: quote._id.toString(),
                userId: quote.user,
              },
            },
            {
              idempotencyKey: `order-stock-refund-${paymentIntentId}`,
            },
          );
    }
  } catch (error) {
    console.error("Stripe refund request failed:", error);

    // Keep Refunding: the Stripe request outcome may be uncertain.
    throw new OrderServiceError(
      "Refund outcome is uncertain. Please contact support if it does not update.",
      "REFUND_OUTCOME_UNCERTAIN",
    );
  }

  const newStatus =
    refund.status === "succeeded"
      ? "Refunded"
      : refund.status === "failed" || refund.status === "canceled"
        ? "RefundFailed"
        : "Refunding";

  const updatedQuote = await checkoutQuotes.findOneAndUpdate(
    {
      _id: quoteId,
      paymentIntentId,
      status: "Refunding",
      ...(quote.refundId
        ? { refundId: quote.refundId }
        : { refundId: { $exists: false } }),
    },
    {
      $set: {
        status: newStatus,
        refundId: refund.id,
        refundStatus: refund.status,
      },
    },
    { new: true },
  );

  // The webhook may have updated the quote while the refund request was processing.
  // If so, preserve and return the newer status.
  const latestQuote =
    updatedQuote ??
    (await checkoutQuotes.findOne({
      _id: quoteId,
      paymentIntentId,
    }));

  if (!latestQuote) {
    throw new OrderServiceError(
      "Could not verify the latest refund status",
      "REFUND_STATE_UNCERTAIN",
    );
  }

  return {
    refundId: latestQuote.refundId,
    refundStatus: latestQuote.refundStatus,
  };
};

export const createOrderFromPayment = async (
  paymentIntentId: string,
  userId: string,
) => {
  // Check whether this payment has already produced an order.
  const existingOrder = await orders.findOne({ paymentIntentId });

  if (existingOrder) {
    if (existingOrder.user !== userId) {
      throw new OrderServiceError("Access denied", "ACCESS_DENIED");
    }

    return {
      order: existingOrder,
      created: false,
    };
  }

  // Retrieve the trusted checkout quote.
  const quote = await checkoutQuotes.findOne({
    paymentIntentId,
    user: userId,
  });

  if (!quote) {
    throw new OrderServiceError(
      "Checkout session is invalid or expired",
      "QUOTE_UNAVAILABLE",
    );
  }

  // Verify payment directly with Stripe.
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

  if (
    paymentIntent.status !== "succeeded" ||
    paymentIntent.currency !== "inr" ||
    paymentIntent.amount !== Math.round(quote.total * 100) ||
    paymentIntent.metadata.checkoutQuoteId !== quote._id.toString() ||
    paymentIntent.metadata.userId !== userId
  ) {
    throw new OrderServiceError(
      "Payment verification failed",
      "PAYMENT_VERIFICATION_FAILED",
    );
  }

  // Handle repeated webhook deliveries for refunded payments.
  if (quote.status === "Refunded") {
    throw new OrderServiceError(
      "This payment has already been refunded.",
      "PAYMENT_REFUNDED",
      quote.refundStatus,
    );
  }

  // A failed refund requires manual attention.
  if (quote.status === "RefundFailed") {
    throw new OrderServiceError(
      "The payment refund failed and requires attention.",
      "REFUND_FAILED",
      quote.refundStatus,
    );
  }

  // Resume or inspect an existing stock-related refund.
  if (quote.status === "Refunding") {
    const refund = await refundInsufficientStockPayment(
      quote._id,
      paymentIntentId,
    );

    if (
      refund.refundStatus === "failed" ||
      refund.refundStatus === "canceled"
    ) {
      throw new OrderServiceError(
        "The payment refund failed and requires attention.",
        "REFUND_FAILED",
        refund.refundStatus,
      );
    }

    throw new OrderServiceError(
      `Insufficient stock. Refund status: ${refund.refundStatus}.`,
      "INSUFFICIENT_STOCK",
      refund.refundStatus,
    );
  }

  if (quote.status !== "Pending") {
    throw new OrderServiceError(
      "Checkout session is no longer available.",
      "QUOTE_UNAVAILABLE",
    );
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      // Recheck the quote inside the transaction.
      const currentQuote = await checkoutQuotes
        .findOne({
          _id: quote._id,
          user: userId,
          status: "Pending",
        })
        .session(session);

      if (!currentQuote) {
        throw new Error("Checkout quote is no longer available");
      }

      // Decrease stock only when sufficient stock remains.
      for (const item of currentQuote.orderItems) {
        const result = await products.updateOne(
          {
            _id: item.productId,
            stock: { $gte: item.quantity },
          },
          {
            $inc: { stock: -item.quantity },
          },
          { session },
        );

        if (result.modifiedCount !== 1) {
          throw new InsufficientStockError(item.name);
        }
      }

      // Create the order using only trusted quote data.
      await orders.create(
        [
          {
            paymentIntentId,
            shippingInfo: currentQuote.shippingInfo,
            orderItems: currentQuote.orderItems,
            user: userId,
            subtotal: currentQuote.subtotal,
            tax: currentQuote.tax,
            shippingCharges: currentQuote.shippingCharges,
            discount: currentQuote.discount,
            total: currentQuote.total,
          },
        ],
        { session },
      );

      currentQuote.status = "Completed";
      await currentQuote.save({ session });
    });
  } catch (error) {
    // Check whether another concurrent request completed the order.
    let completedOrder;

    try {
      completedOrder = await orders.findOne({ paymentIntentId });
    } catch (lookupError) {
      console.error(
        "Could not verify order after transaction failure:",
        lookupError,
      );

      throw new OrderServiceError(
        "Payment succeeded, but order status could not be verified. Please contact support.",
        "ORDER_STATUS_UNCERTAIN",
      );
    }

    if (completedOrder) {
      if (completedOrder.user !== userId) {
        throw new OrderServiceError("Access denied", "ACCESS_DENIED");
      }

      return {
        order: completedOrder,
        created: false,
      };
    }

    // Initiate or resume a refund only when insufficient stock is confirmed.
    if (error instanceof InsufficientStockError) {
      const refund = await refundInsufficientStockPayment(
        quote._id,
        paymentIntentId,
      );

      throw new OrderServiceError(
        `Insufficient stock. Refund status: ${refund.refundStatus}.`,
        "INSUFFICIENT_STOCK",
        refund.refundStatus,
      );
    }

    // Do not automatically refund when the transaction outcome is uncertain.
    console.error("Order transaction failed:", error);

    throw new OrderServiceError(
      "Payment succeeded, but we could not confirm your order. Please contact support before attempting payment again.",
      "TRANSACTION_FAILED",
    );
  } finally {
    await session.endSession();
  }

  // Retrieve the newly created order.
  const createdOrder = await orders.findOne({ paymentIntentId });

  if (!createdOrder) {
    throw new OrderServiceError(
      "Payment succeeded, but the order could not be retrieved. Please contact support.",
      "ORDER_NOT_FOUND_AFTER_CREATION",
    );
  }

  return {
    order: createdOrder,
    created: true,
  };
};
