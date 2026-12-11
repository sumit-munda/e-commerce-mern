import { Router } from "express";
import {
  getUser,
  getAllUsers,
  postUser,
  deleteUser,
} from "../controllers/userController.js";
import { adminOnly, authenticate } from "../middlewares/authMiddleware.js";

const router = Router();

router.get("/", authenticate,adminOnly, getAllUsers);
router.get("/:id", authenticate, getUser);
router.post("/",authenticate, postUser);
router.delete("/:id",authenticate, adminOnly, deleteUser);

// * or
// router.route("/").get(getAllUsers).post(postUser);
// router.route("/:id").get(getUser).delete(adminOnly, deleteUser);

export default router;
