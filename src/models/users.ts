import { db } from "../db/connectDB";

interface User {
  id: number;
  name: string;
  email: string;
  password: string;
  avatar: string;
  status: string;
  last_seen: string;
}

export const getAllUsers = async (): Promise<User[]> => {
  const [rows] = await db.query(
    "SELECT u.*,ua.url FROM users  u JOIN user_avatar ua ON u.user_avatar_id = ua.id"
  );
  return rows as User[];
};

export const createUser = async (
  name: string,
  email: string,
  password: string,
  avatarId: number
): Promise<number> => {
  const [result]: any = await db.query(
    "INSERT INTO users (name, email, password,user_avatar_id) VALUES (?, ?, ?,?)",
    [name, email, password, avatarId]
  );
  const insertedId = result.insertId;
  return insertedId;
};
export const uploadAvatarFromUrl = async (
  avatarUrl: string
): Promise<number> => {
  const [result]: any = await db.query(
    "INSERT INTO user_avatar (label,url) VALUES (?, ?)",
    [`Avatar_${Date.now()}`, avatarUrl]
  );
  return result.insertId;
};

export const selectUser = async (email: string): Promise<User | null> => {
  const [rows]: any = await db.query(
    "SELECT u.*,ua.url FROM users  u JOIN user_avatar ua ON u.user_avatar_id = ua.id WHERE email = ?",
    [email]
  );
  if (!rows || rows.length === 0) return null;

  const row = rows[0];
  const user: User = {
    id: row.id,
    name: row.name,
    email: row.email,
    password: row.password,
    avatar: row.url,
    status: row.status,
    last_seen: row.last_seen,
  };

  return user;
};
