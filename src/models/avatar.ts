import { db } from '../db/connectDB';


export async function getAllAvatars() {

  const sql = `
    SELECT id, url, label, category
    FROM avatars`;
  const rows = await db.query(sql); 
  return rows[0];
}


export async function getAllUserAvatars() {

  const sql = `
    SELECT id, url, label
    FROM user_avatar`;
  const rows = await db.query(sql); 
  return rows[0];
}

export async function findById(id: number) {
  const rows = await db.query(
    `SELECT id, url, label, category, is_active, created_at, updated_at
     FROM avatars WHERE id = ? LIMIT 1`,
    [id],
  );
  return rows[0] ;
}
