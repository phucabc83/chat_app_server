import {Router} from "express";
import {avatars,user_avatars} from "../controllers/avatarController";




const avatarRouter = Router();
avatarRouter.get('/',avatars)
avatarRouter.get('/user',user_avatars)


export default avatarRouter;
