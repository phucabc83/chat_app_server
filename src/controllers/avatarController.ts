import { Request, Response, NextFunction } from 'express';
import {getAllAvatars,getAllUserAvatars} from '../models/avatar'





export async function avatars(req: Request, res: Response) {
    console.log('get All avatars')
  try {

    const data = await getAllAvatars()
    console.log(' avatars',data)

    return res.status(200).json(data);
    
} catch (e) {
    return res.status(500).json('Error from server');

  }
 
}


export async function user_avatars(req: Request, res: Response) {
  console.log('get All user avatars')
try {

  const data = await getAllUserAvatars()
  console.log(' avatars',data)

  return res.status(200).json(data);
  
} catch (e) {
  return res.status(500).json(e as string);

}

}

