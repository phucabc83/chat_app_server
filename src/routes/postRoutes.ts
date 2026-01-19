import { Router } from "express";
import PostController from "../controllers/postController";

import multer from "multer";

const storage = multer.memoryStorage(); // lưu trong bộ nhớ RAM
const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 },
}); // 10MB max

const postRouters = Router();
postRouters.get("/", PostController.getPosts);
postRouters.post("/", upload.single("file"), PostController.createPost);
postRouters.post("/:postId/like", PostController.likePost);
postRouters.get("/:postId/comments", PostController.getCommentsOfPost);
postRouters.post("/:postId/comments", PostController.commentPost);

export default postRouters;
