import { Router } from "express";
import { verifyToken } from "../middleWare/authMiddleWare";
import {
  fetchConverasationByUserID,
  createGroupConversation,
  fetchConverasationGroupByUserID,
  fetchConversationId,
} from "../controllers/conversationController";
import MessageController from "../controllers/messageController";

const router = Router();
router.get("/", verifyToken, fetchConverasationByUserID);
router.get("/id", verifyToken, fetchConversationId);
router.get("/group/:userId", fetchConverasationGroupByUserID);

router.get(
  "/:conversationId",
  MessageController.fetchAllMessagesByConversationID,
);
router.post("/group", verifyToken, createGroupConversation);

export default router;
