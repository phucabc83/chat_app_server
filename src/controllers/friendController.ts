import { Request, Response, NextFunction } from 'express';
import {createRequestFriend,getFriendRequests,updateStatusFriendRequests,selectFriendByUserId,selectNotFriendByUserId, removeFriendship, createFriendShips} from '../models/friend'
import bcrypt from "bcrypt";
import { GCProfiler } from 'v8';



const SALT_ROUTES = 10;
const JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || 'chat_app_abc123'


class FriendController {
   
    async   createFriendRequest(req:Request,res:Response) {
        console.log('start insert')
        const {from_id,to_id,message} = req.body;
    
        try {
            const addUser = await createRequestFriend(from_id,to_id,message);
            res.status(201).json({ message: 'FriendRequest created' });
        }catch(e:any){
            res.status(500).json({ message: 'FriendRequest create fail', error: e.message });
    
        }
    
    }

    async getFriendRequests(req:Request,res:Response){
        const userId = req.params.userId as string;
        try {
            const data = await getFriendRequests(parseInt(userId));
            res.status(200).json(data);
        }catch(e:any){
            res.status(500).json({ 
                message: 'FriendRequest create fail',
                error: e.message 
                });
        }
    }
    async acceptFriendRequest(req:Request,res:Response) {

        const requestId = req.params.requestId as string;
        const {friendId,userId} = req.body

        try {

            const data = await updateStatusFriendRequests(parseInt(requestId),'accepted');
            await createFriendShips(parseInt(userId as string),parseInt(friendId as string))
            res.status(200).json({message:'accepted successful request '});

        }catch(e:any  ){
            console.log(e.message)
            res.status(500).json({ message: 'accepted create fail', error: e.message });
        }
    }

    async removeFriendRequest(req:Request,res:Response){
        const {actorId,ortherId} = req.body ;

        try {
            const data = await removeFriendship(parseInt(actorId as string),parseInt(ortherId as string));
            res.status(200).json({message:'remove friend successful'});
    
        }catch(e:any){
            console.log(e.message)
            res.status(500).json({ message: 'remove friend fail', error: e.message });
    
        }

    }

    async rejectFriendRequests(req:Request,res:Response){
        const requestId = req.params.requestId as string;
        try {
            const data = await updateStatusFriendRequests(parseInt(requestId),'rejected');
            res.status(200).json({message:'rejected request successful'});
        }catch(e:any){
            res.status(500).json({ message: 'rejected create fail', error: e.message });
    
        }

    }

    async getFriends(req:Request ,res:Response){
        const userId = req.params.userId as string;
        try {
            const data = await selectFriendByUserId(parseInt(userId));
            res.status(200).json(data);
        }catch(e:any){
            console.log(e.message)
            res.status(500).json({ message: 'friendds create fail', error: e.message });
    
        }
    }


    async getNotFriends(req:Request ,res:Response){
        const userId = req.params.userId as string;
        try {
            const data = await selectNotFriendByUserId(parseInt(userId));
            res.status(200).json(data);
        }catch(e:any){
            console.log(e.message)
            res.status(500).json({ message: 'friendds create fail', error: e.message });
    
        }
    }
}

export default new FriendController();
