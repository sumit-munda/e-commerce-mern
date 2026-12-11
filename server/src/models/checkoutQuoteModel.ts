import mongoose from "mongoose";

const checkoutQuoteSchema = new mongoose.Schema(
  {
    user: {
      type: String,
      ref: "user",
      required: true,
    },
    checkoutAttemptId: {
      type: String,
      unique: true,
      sparse: true,
      immutable: true,
    },
    shippingInfo: {
      address: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      country: { type: String, required: true },
      pinCode: { type: String, required: true },
    },
    orderItems: [
      {
        productId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "product",
          required: true,
        },
        name: { type: String, required: true },
        photo: { type: String, required: true },
        price: { type: Number, required: true },
        quantity: {
          type: Number,
          required: true,
          min: 1,
          validate: {
            validator: Number.isInteger,
            message: "Quantity must be a whole number",
          },
        },
      },
    ],
    subtotal: { type: Number, required: true, min: 0 },
    tax: { type: Number, required: true, min: 0 },
    shippingCharges: { type: Number, required: true, min: 0 },
    discount: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    couponCode: { type: String },
    paymentIntentId: { type: String, unique: true, sparse: true },
    refundId: {
      type: String,
    },
    refundStatus: {
      type: String,
    },
    status: {
      type: String,
      enum: [
        "Pending",
        "Completed",
        "Expired",
        "Refunding",
        "Refunded",
        "RefundFailed",
      ],
      default: "Pending",
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

checkoutQuoteSchema.pre("validate", function () {
  if (this.discount > this.subtotal) {
    this.invalidate("discount", "Discount cannot exceed the subtotal");
  }

  const expectedTotal =
    Math.round(
      (this.subtotal + this.tax + this.shippingCharges - this.discount) * 100,
    ) / 100;

  if (Math.abs(this.total - expectedTotal) > 0.001) {
    this.invalidate(
      "total",
      "Total does not match the checkout amount breakdown",
    );
  }
});

checkoutQuoteSchema.index({ user: 1, status: 1 });

export const checkoutQuotes = mongoose.model(
  "checkoutQuote",
  checkoutQuoteSchema,
);
