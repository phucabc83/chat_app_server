import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || 'chat_app_abc123'

export  interface CustomRequest extends Request {
    user?: any;
  }

  
export  const verifyToken = (req: CustomRequest, res: Response, next: NextFunction) =>{
    const authHeader = req.headers['authorization'];
    const token = authHeader?.split(' ')[1]; // Format: Bearer <token>

    
  if (!token) {
    return res.status(401).json({ message: 'No token provided' });
  }


  try{
    
  const decoded = jwt.verify(token, JWT_SECRET_KEY);
  req.user = decoded;
  next();
  }catch (err){
    return res.status(403).json({ message: 'Invalid or expired token' });
  }
    
}
  