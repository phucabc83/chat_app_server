import { Router } from "express";
import PostController from "../controllers/postController";
import {} from "../controllers/userController";

const profileRouter = Router();
profileRouter.get("/:userId/posts", PostController.getPostsByUser);

export default profileRouter;
