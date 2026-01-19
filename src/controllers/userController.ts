import { Request, Response, NextFunction } from 'express';
import {getAllUsers} from '../models/users'

import FirebaseService from '../services/firebaseService'






export async function getAllUser(req: Request, res: Response) {
    console.log('get All avatars')
  try {

    const data = await getAllUsers()
    console.log(' avatars',data)

    return res.status(200).json(data);
    
} catch (e) {
    return res.status(500).json('Error from server');

  }
 
}





export async function updateTokenFcm(req: Request, res: Response) {
  const {userId,fcmToken} = req.body;
    try {
        await FirebaseService.registerToken(parseInt(userId as string),fcmToken as string);
        return res.status(200).json(`{message:'okla'}`);
    } catch (e:any) {
          console.log(e.message);
    }

}
