import {Router} from "express";
import {verifyToken} from "../middleWare/authMiddleWare"
import {getAllUser,updateTokenFcm} from "../controllers/userController";



const userRouter = Router();
userRouter.get('/',getAllUser)
userRouter.post('/token-fcm',updateTokenFcm)


export default userRouter;
