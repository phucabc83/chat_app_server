import {Router} from "express";
import {verifyToken} from "../middleWare/authMiddleWare"
import FriendController from '../controllers/friendController';


const friendRouter = Router();
friendRouter.get('/:userId',FriendController.getFriends)
friendRouter.get('/not-friend/:userId',FriendController.getNotFriends)
friendRouter.get('/friend-request/:userId',FriendController.getFriendRequests)
friendRouter.post('/friend-request',FriendController.createFriendRequest)
friendRouter.post('/friend-accept/:requestId',FriendController.acceptFriendRequest)
friendRouter.post('/friend-reject/:requestId',FriendController.rejectFriendRequests)
friendRouter.post('/remove',FriendController.removeFriendRequest)






export default friendRouter;
