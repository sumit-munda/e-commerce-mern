import { Router } from "express";
import { adminOnly, authenticate } from "../middlewares/authMiddleware.js";
import {
  allCoupons,
  applyDiscount,
  createPaymentIntent,
  deleteCoupon,
  getCoupon,
  newCoupon,
  updateCoupon,
} from "../controllers/paymentController.js";

const router = Router();

router.post("/create", authenticate, createPaymentIntent);

router.get("/discount", applyDiscount);

router.post("/coupons", authenticate, adminOnly, newCoupon);
router.get("/coupons/all", authenticate, adminOnly, allCoupons);

router
  .route("/coupons/:id")
  .get(authenticate, adminOnly, getCoupon)
  .put(authenticate, adminOnly, updateCoupon)
  .delete(authenticate, adminOnly, deleteCoupon);

export default router;
