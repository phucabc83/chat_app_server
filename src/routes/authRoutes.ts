import { Router } from "express";
import {
  register,
  login,
  verifySuccess,
  authGoogle,
} from "../controllers/authControlller";
import dotenv from "dotenv";
import { verifyToken } from "../middleWare/authMiddleWare";
dotenv.config();

const router = Router();

router.post("/signup", register);
router.post("/login", login);
router.post("/google", authGoogle);
export default router;
