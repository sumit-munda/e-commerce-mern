import { Router } from "express";
import { multiUpload, singleUpload } from "../middlewares/mutlerMiddleware.js";
import {
  deleteProduct,
  deleteReview,
  getAdminProducts,
  getAllCategories,
  getAllProducts,
  getAllReviewsOfProdcuts,
  getLatestProducts,
  getSingleProduct,
  postProduct,
  postReview,
  updateProduct,
} from "../controllers/productController.js";
import { adminOnly, authenticate } from "../middlewares/authMiddleware.js";

const router = Router();

router.get("/", getAllProducts);
router.get("/latest", getLatestProducts);
router.get("/categories", getAllCategories);
router.get("/admin-products",authenticate,adminOnly,  getAdminProducts);

router.post("/", authenticate,adminOnly, multiUpload, postProduct);

router
  .route("/:id")
  .get(getSingleProduct)
  .put(authenticate,adminOnly, multiUpload, updateProduct)
  .delete(authenticate, adminOnly, deleteProduct);

router.route("/reviews/:id").get(getAllReviewsOfProdcuts).post(postReview);

router.delete("/reviews/:id", deleteReview);
export default router;
