import { Request, Response, NextFunction } from "express";
import {
  createRequestFriend,
  getFriendRequests,
  updateStatusFriendRequests,
  selectFriendByUserId,
  selectNotFriendByUserId,
  removeFriendship,
  createFriendShips,
} from "../models/friend";
import bcrypt from "bcrypt";
import { GCProfiler } from "v8";
import { db } from "../db/connectDB";

import { SupaUploadService } from "../services/supabaseClient";
import { io } from "../index";
import {
  notifyComment,
  notifyLike,
  notifyPost,
} from "../services/socketService";

interface MulterRequest extends Request {
  file?: Express.Multer.File; // key file
}

const SALT_ROUTES = 10;
const JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || "chat_app_abc123";

class PostController {
  async createPost(req: MulterRequest, res: Response) {
    const { userId, userName, avatarUrl, content } = req.body;
    const file = req.file;

    let imageUrl: string | undefined;
    // console.log(`${file?.buffer}`)

    try {
      if (file) {
        console.log(`${file?.originalname}`);

        const buffer = file.buffer; // buffer của file
        const fileNameImage = file.originalname;
        const mimeType = file.mimetype;
        const objectPath = `posts/${userId}/${Date.now()}_${fileNameImage}`;

        const supaUpload = new SupaUploadService();
        const { url } = await supaUpload.uploadImage({
          bucket: "avatars",
          objectPath,
          buffer,
          contentType: mimeType,
        });
        imageUrl = url;
      }

      // Lưu vào DB
      const result: any = await db.query(
        `INSERT INTO posts (author_id, content, image_url) VALUES (?, ?, ?)`,
        [userId, content, imageUrl || null]
      );
      const id = result[0]?.insertId;

      const data = {
        id,
        author_id: userId,
        content,
        name: userName,
        avatar_url: avatarUrl,
        image_url: imageUrl || null,
        created_at: new Date().toISOString(),
      };
      res.status(201).json({
        data,
      });

      notifyPost(data, io);
    } catch (e: any) {
      console.log(e.message);
      res.status(500).json({ message: "Create post failed", error: e.message });
    }
  }

  async likePost(req: MulterRequest, res: Response) {
    const postId = req.params.postId;
    const userId = req.query.userId;

    try {
      // Lưu vào DB
      const result: any = await db.query(
        `INSERT INTO post_likes (post_id,user_id) VALUES (?,?)`,
        [postId, userId]
      );
      const id = result[0]?.insertId;
      const data = {
        id,
        postId,
        authorId: userId,
      };

      res.status(200).json({
        data,
      });

      notifyLike(data, io);
    } catch (e: any) {
      console.log(e.message);
      res.status(500).json({ message: "Create post failed", error: e.message });
    }
  }

  async commentPost(req: MulterRequest, res: Response) {
    const postId = req.params.postId;
    const { userId, username, avatarUrl, content } = req.body;
    try {
      // Lưu vào DB
      const result: any = await db.query(
        `INSERT INTO post_comments (post_id,author_id,content) VALUES (?,?,?)`,
        [postId, userId, content]
      );
      const id = result[0]?.insertId;
      const data = {
        id,
        post_id: parseInt(postId),
        author_id: userId,
        username,
        avatar_url: avatarUrl,
        content,
        created_at: new Date().toISOString(),
      };

      res.status(200).json({
        data,
      });

      notifyComment(data, io);
    } catch (e: any) {
      console.log(e.message);
      res
        .status(500)
        .json({ message: "comment post failed", error: e.message });
    }
  }

  async getCommentsOfPost(req: Request, res: Response) {
    const postId = Number(req.params.postId); // chuyển sang số để an toàn
    try {
      const sql = `
      SELECT p.*,u.name username ,ua.url avatar_url FROM post_comments p
       join users u on p.author_id = u.id join user_avatar ua on u.user_avatar_id = ua.id
      where p.post_id = ?
      ORDER BY p.created_at DESC;
    `;

      const params = [postId];
      const [result] = await db.query(sql, params); // tuỳ db client, db.query có thể trả 1 hay 2 giá trị
      res.status(200).json(result);
    } catch (e: any) {
      res.status(500).json({
        message: "FriendRequest create fail",
        error: e.message,
      });
    }
  }

  async getPosts(req: Request, res: Response) {
    const userId = Number(req.query.userId); // chuyển sang số để an toàn
    console.log(userId);
    try {
      const sql = `
      SELECT
        p.*,
        u.name,
        ua.url AS avatar_url,
        (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) AS like_count,
        EXISTS(
          SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = ?
        ) AS is_liked
      FROM posts p
      JOIN users u ON p.author_id = u.id
      JOIN user_avatar ua ON u.user_avatar_id = ua.id
      WHERE p.author_id IN (
        SELECT IF(user_a = ?, user_b, user_a)
        FROM friendships
        WHERE user_a = ? OR user_b = ?
      )
      OR p.author_id = ?
      ORDER BY p.created_at DESC;
    `;

      const params = [userId, userId, userId, userId, userId];
      const [result] = await db.query(sql, params); // tuỳ db client, db.query có thể trả 1 hay 2 giá trị
      res.status(200).json(result);
    } catch (e: any) {
      res.status(500).json({
        message: "FriendRequest create fail",
        error: e.message,
      });
    }
  }

  async getPostsByUser(req: Request, res: Response) {
    const userId = req.params.userId;

    try {
      const sql = `
      SELECT
        p.*,
        u.name,
        ua.url AS avatar_url,
        (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) AS like_count,
        EXISTS(
          SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = ?
        ) AS is_liked
      FROM posts p
      JOIN users u ON p.author_id = u.id
      JOIN user_avatar ua ON u.user_avatar_id = ua.id
      WHERE p.author_id = ?
      ORDER BY p.created_at DESC;
    `;

      const params = [userId, userId];
      const [result] = await db.query(sql, params); // tuỳ db client, db.query có thể trả 1 hay 2 giá trị
      res.status(200).json(result);
    } catch (e: any) {
      res.status(500).json({
        message: "getPosts by user fail",
        error: e.message,
      });
    }
  }
}

export default new PostController();
