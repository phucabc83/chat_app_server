import { Request, Response } from "express";
import bcrypt from "bcrypt";
import { createUser, selectUser, uploadAvatarFromUrl } from "../models/users";
import jwt from "jsonwebtoken";

const SALT_ROUTES = 10;
const JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || "chat_app_abc123";

export const register = async (req: Request, res: Response) => {
  const { name, email, password, avatarId } = req.body;
  const hassPassword = await bcrypt.hash(password, SALT_ROUTES);

  try {
    const addUser = await createUser(name, email, hassPassword, avatarId);
    res.status(201).json({ message: "User created" });
  } catch (e: any) {
    res.status(500).json({ message: "User create fail", error: e.message });
  }
};

export const verifySuccess = (req: Request, res: Response) => {
  res.send("verify yeahh");
};

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;
  console.log(email + " " + password);

  try {
    const user = await selectUser(email);
    if (!user) return res.status(404).json({ message: "User not found" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: "Invalid password" });

    const token = jwt.sign(
      { userId: user.id, email: user.email },
      JWT_SECRET_KEY,
      { expiresIn: "72h" },
    );

    const responseUser = {
      id: user.id,
      name: user.name ?? user.name ?? "",
      email: user.email,
      token,
      avatar: user.avatar,
    };

    return res.status(200).json(responseUser);
  } catch (err: any) {
    res.status(500).json({
      message: "Login failed",
      error: err.message,
    });
  }
};

export const authGoogle = async (req: Request, res: Response) => {
  const { name, email, avatarUrl } = req.body;

  try {
    let user = await selectUser(email);
    if (!user) {
      const uploadedAvatarId = 1;
      const password = Math.random().toString(36).slice(-8);
      const userId = await createUser(name, email, password, uploadedAvatarId);
      user = {
        id: userId,
        email: email.toString(),
        name: name.toString(),
        avatar: avatarUrl.toString(),
        password: password,
        status: "online",
        last_seen: new Date().toISOString(),
      };
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email },
      JWT_SECRET_KEY,
      { expiresIn: "72h" },
    );
    console.log("User authenticated via Google:", user);
    console.log("Generated Token:", token);

    const responseUser = {
      id: user.id,
      name: user.name ?? user.name ?? "",
      email: user.email,
      token,
      avatar: user.avatar,
    };

    return res.status(200).json(responseUser);
  } catch (err: any) {
    res.status(500).json({
      message: "Google authentication failed",
      error: err.message,
    });
  }
};
