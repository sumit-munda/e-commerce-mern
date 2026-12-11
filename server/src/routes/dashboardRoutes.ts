import { Router } from "express"
import { adminOnly, authenticate } from "../middlewares/authMiddleware.js";
import { getBarCharts, getDashboardStats, getLineCharts, getPieCharts } from "../controllers/dashboardController.js";

const router = Router();

router.get("/stats", authenticate,adminOnly, getDashboardStats);
router.get("/pie",authenticate, adminOnly, getPieCharts);
router.get("/bar", authenticate,adminOnly, getBarCharts);
router.get("/line", authenticate,adminOnly, getLineCharts);

export default router;