import { Request, Response } from "express";
import Stripe from "stripe";
import { stripe } from "../config/stripe.js";
import {
  createOrderFromPayment,
  OrderServiceError,
} from "../services/orderService.js";
import { invalidateCache } from "../utils/features.js";
import { checkoutQuotes } from "../models/checkoutQuoteModel.js";
import mongoose from "mongoose";

export const stripeWebhook = async (req: Request, res: Response) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = req.headers["stripe-signature"];

  if (!webhookSecret) {
    console.error("Missing STRIPE_WEBHOOK_SECRET");

    return void res.status(500).json({
      success: false,
      message: "Webhook configuration error",
    });
  }

  if (!signature || typeof signature !== "string") {
    return void res.status(400).json({
      success: false,
      message: "Missing Stripe signature",
    });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret);
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error);

    return void res.status(400).json({
      success: false,
      message: "Invalid webhook signature",
    });
  }

  console.log(`Verified Stripe event: ${event.type}`);

  if (event.type === "payment_intent.payment_failed") {
    const paymentIntent = event.data.object as Stripe.PaymentIntent;

    console.log(
      `Payment attempt failed: ${paymentIntent.id}`,
      paymentIntent.last_payment_error?.message || "Unknown reason",
    );

    // Keep the quote Pending so the customer can retry payment.
    return void res.status(200).json({ received: true });
  }

  if (event.type === "payment_intent.canceled") {
    const paymentIntent = event.data.object as Stripe.PaymentIntent;
    const { userId, checkoutQuoteId } = paymentIntent.metadata;

    if (
      !userId ||
      !checkoutQuoteId ||
      !mongoose.isValidObjectId(checkoutQuoteId)
    ) {
      console.log(
        "Ignoring cancelled payment with invalid Ecom City checkout metadata:",
        paymentIntent.id,
      );

      return void res.status(200).json({ received: true });
    }

    try {
      const expiredQuote = await checkoutQuotes.findOneAndUpdate(
        {
          _id: checkoutQuoteId,
          user: userId,
          paymentIntentId: paymentIntent.id,
          status: "Pending",
        },
        {
          $set: { status: "Expired" },
        },
      );

      console.log(
        expiredQuote
          ? `Checkout quote expired: ${checkoutQuoteId}`
          : `No pending checkout quote found for cancelled payment: ${paymentIntent.id}`,
      );

      return void res.status(200).json({ received: true });
    } catch (error) {
      console.error("Failed to expire cancelled checkout quote:", error);

      return void res.status(500).json({
        success: false,
        message: "Could not update cancelled checkout",
      });
    }
  }

  if (event.type === "refund.updated") {
    const refundEvent = event.data.object as Stripe.Refund;
    const { checkoutQuoteId, userId } = refundEvent.metadata ?? {};

    try {
      if (
        !checkoutQuoteId ||
        !userId ||
        !mongoose.isValidObjectId(checkoutQuoteId)
      ) {
        console.log(
          `Ignoring refund without Ecom City checkout metadata: ${refundEvent.id}`,
        );

        return void res.status(200).json({ received: true });
      }

      // Retrieve the latest refund state directly from Stripe.
      const refund = await stripe.refunds.retrieve(refundEvent.id);

      if (
        refund.metadata?.checkoutQuoteId !== checkoutQuoteId ||
        refund.metadata?.userId !== userId
      ) {
        console.error(`Refund metadata mismatch: ${refund.id}`);

        return void res.status(200).json({ received: true });
      }

      if (
        typeof refund.payment_intent !== "string" ||
        refund.payment_intent !== refundEvent.payment_intent
      ) {
        console.error(`Refund payment association mismatch: ${refund.id}`);

        return void res.status(200).json({ received: true });
      }

      const newStatus =
        refund.status === "succeeded"
          ? "Refunded"
          : refund.status === "failed" || refund.status === "canceled"
            ? "RefundFailed"
            : "Refunding";

      const updatedQuote = await checkoutQuotes.findOneAndUpdate(
        {
          _id: checkoutQuoteId,
          user: userId,
          paymentIntentId: refund.payment_intent,
          status: "Refunding",
          $or: [{ refundId: refund.id }, { refundId: { $exists: false } }],
        },
        {
          $set: {
            status: newStatus,
            refundId: refund.id,
            refundStatus: refund.status ?? "unknown",
          },
        },
        { new: true },
      );

      if (!updatedQuote) {
        console.log(
          `No eligible checkout quote found for refund: ${refund.id}`,
        );
      } else {
        console.log(`Refund ${refund.id} reconciled: ${refund.status}`);
      }

      return void res.status(200).json({ received: true });
    } catch (error) {
      console.error("Failed to reconcile refund status:", error);

      return void res.status(500).json({
        success: false,
        message: "Could not reconcile refund status",
      });
    }
  }

  if (event.type === "payment_intent.succeeded") {
    const paymentIntent = event.data.object as Stripe.PaymentIntent;

    console.log("Processing successful payment:", {
      paymentIntentId: paymentIntent.id,
      metadata: paymentIntent.metadata,
    });

    const userId = paymentIntent.metadata.userId;

    // Ignore unrelated Stripe test events without our checkout metadata.
    if (
      !userId ||
      !paymentIntent.metadata.checkoutQuoteId ||
      !mongoose.isValidObjectId(paymentIntent.metadata.checkoutQuoteId)
    ) {
      console.log(
        "Ignoring payment intent without Ecom City checkout metadata:",
        paymentIntent.id,
      );

      return void res.status(200).json({ received: true });
    }

    try {
      const result = await createOrderFromPayment(paymentIntent.id, userId);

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

      console.log(
        result.created
          ? `Order created from webhook: ${paymentIntent.id}`
          : `Order already exists: ${paymentIntent.id}`,
      );
    } catch (error) {
      if (error instanceof OrderServiceError) {
        if (error.code === "INSUFFICIENT_STOCK") {
          console.error(
            "Payment refunded because stock was insufficient:",
            error.message,
          );

          return void res.status(200).json({ received: true });
        }

        if (error.code === "PAYMENT_REFUNDED") {
          console.log(`Payment already refunded: ${paymentIntent.id}`);

          return void res.status(200).json({ received: true });
        }

        if (error.code === "REFUND_OUTCOME_UNCERTAIN") {
          console.error(
            `Refund outcome is uncertain for payment ${paymentIntent.id}:`,
            error.message,
          );

          return void res.status(500).json({
            success: false,
            message: "Refund outcome is uncertain",
          });
        }

        if (error.code === "REFUND_FAILED") {
          console.error(
            `URGENT: Refund requires manual attention for payment ${paymentIntent.id}:`,
            error.message,
          );

          return void res.status(200).json({ received: true });
        }
      }

      console.error("Stripe webhook order processing failed:", error);

      return void res.status(500).json({
        success: false,
        message: "Webhook order processing failed",
      });
    }
  }

  return void res.status(200).json({
    received: true,
  });
};
