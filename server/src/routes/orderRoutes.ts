import { Router } from "express";
import {
  getUserOrders,
  postOrder,
  getAllOrders,
  getSingleOrder,
  processOrder,
  deleteOrder,
} from "../controllers/orderController.js";
import { adminOnly, authenticate } from "../middlewares/authMiddleware.js";

const router = Router();

router.get("/user", authenticate, getUserOrders);
router.get("/all", authenticate, adminOnly, getAllOrders);
router.post("/", authenticate, postOrder);

router
  .route("/:id")
  .get(authenticate, getSingleOrder)
  .put(authenticate, adminOnly, processOrder)
  .delete(authenticate, adminOnly, deleteOrder);

export default router;
