import { Request,Response } from "express";
import {getConversationsByUserId,insertGroupConversation,getGroupConversationsByUserId,getConversationId} from '../models/conversation';


export const fetchConverasationByUserID = async (req: Request, res: Response) => {
  try {
    const userId = req.query.userId as string ;

    console.log(userId);

    if (userId == undefined) {
      return res.status(400).json({ message: 'Invalid userId' });
    }

    const conversations = await getConversationsByUserId(parseInt(userId));
    console.log(conversations);
    res.status(200).json({ conversations });
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const fetchConverasationGroupByUserID = async (req: Request, res: Response) => {
  try {
    const userId = req.params.userId as string;

    console.log(userId);

    if (userId == undefined) {
      return res.status(400).json({ message: 'Invalid userId' });
    }

    const conversations = await getGroupConversationsByUserId(parseInt(userId));
    res.status(200).json({ conversations });
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


export const createGroupConversation =  async (req: Request, res: Response) => {
  try {
    const {groupName,groupDescription,avatarId,memberIds} = req.body;

    console.log(groupName);

    const conversations = await insertGroupConversation(groupName,groupDescription,avatarId,memberIds);
    console.log(conversations);
    res.status(200).json({ conversations });
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
export const fetchConversationId = async(req:Request,res:Response) =>{
  
  const {userId,receiveId} = req.query 
  console.log(`${userId} - ${receiveId}`)

  const data = await getConversationId(parseInt(userId as string),parseInt(receiveId as string));
  res.status(200).json({'conversationId': data });

}


