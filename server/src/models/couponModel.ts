import mongoose from "mongoose";

const couponSchema = new mongoose.Schema({
  code: {
    type: String,
    required: [true, "Please enter the Coupon Code"],
    unique: true,
    trim: true,
    uppercase: true,
    minlength: 3,
    maxlength: 50,
  },
  amount: {
    type: Number,
    required: [true, "Please enter the Discount Amount"],
    min: [0.01, "Discount amount must be greater than zero"],
    max: [100000, "Discount amount cannot exceed ₹100,000"],
    validate: {
      validator: (value: number) => Number.isFinite(value),
      message: "Discount amount must be a valid number",
    },
  },
});

export const coupons = mongoose.model("coupon", couponSchema);
