  import { db } from '../db/connectDB';


  export const createRequestFriend = async (fromId: number, toId: number, message: string) => {

  try{
    
    const [result]: any = await db.query(
      `SELECT status FROM friend_requests  as fr
      WHERE  (fr.from_user_id = ? AND fr.to_user_id = ?)
      OR (fr.to_user_id = ? AND fr.from_user_id = ?)`,
      [fromId, toId, toId, fromId]
    );


    if (!result.length) {
      await db.query(
        `INSERT INTO friend_requests (from_user_id,to_user_id,message) VALUES (?, ?, ?)`,
        [fromId, toId, message]
      );
    }

    
    const status = result[0].status;
    console.log(status)

    if(status == 'accepted' || status == 'pending') return;

    

    await db.query(
      `UPDATE friend_requests AS fr
      SET status='pending',
          message=?, created_at=NOW()
          WHERE  (fr.from_user_id = ? AND fr.to_user_id = ?)
          OR (fr.to_user_id = ? AND fr.from_user_id = ?)
          `,[message,fromId,toId,toId,fromId])

  }catch(e:any) {
    console.log(e.message);
  }
  };

  export const getFriendRequests = async (userId:number)=>{
    const [row]:any = await db.query(
          `
          SELECT 
          fr.id,
          fr.from_user_id     AS senderId,
          fr.to_user_id       AS receiverId,
          u.name              AS senderName,
          u.email             AS senderEmail,
          ua.url              AS senderAvatar,
          fr.created_at       AS createdAt,
          fr.status,
          fr.message
      FROM friend_requests fr
      JOIN users u 
          ON fr.from_user_id = u.id
      LEFT JOIN user_avatar ua 
          ON u.user_avatar_id = ua.id
      WHERE fr.to_user_id = ? AND fr.status = 'pending'
          `,
          [userId]
    )

    return row;
  }
              
  export const updateStatusFriendRequests = async function name(requestId:number,status:string) {
    await db.query(`
    UPDATE friend_requests SET  status = ?
    WHERE id = ?
    `,[status,requestId]);

  }

  export const createFriendShips = async function name(from_user_id:number,to_user_id:number) {
    await db.query(
      `
      INSERT INTO friendships(user_a, user_b) VALUES (?,?)
      ON DUPLICATE KEY UPDATE deleted_at=NULL, removed_by=NULL
      `,[from_user_id,to_user_id]
    )
  }





  export const selectFriendByUserId = async  (userId: number) => {
    try {
      const [rows]: any = await db.query(
        `
        SELECT 
            u.id,
            u.name,
            u.email,
            ua.url ,
            u.status,
            u.last_seen AS last_seen,
            0 AS isBlocked
        FROM friendships fr
        JOIN users u 
            ON (
              (fr.user_a = ? AND u.id = fr.user_b)
              OR (fr.user_b = ? AND u.id = fr.user_a)
            )
        LEFT JOIN user_avatar ua 
            ON u.user_avatar_id = ua.id
        WHERE deleted_at IS NULL AND removed_by IS NULL
        `,
        [userId, userId]
      );

      return rows;
    } catch (error) {
      console.error("❌ Error selecting friends:", error);
      throw error;
    }
  };





  export const selectNotFriendByUserId = async (userId: number) => {
    try {
      const sql = `
    SELECT 
      u.id, u.name, u.email, ua.url, u.status, u.last_seen,
      0 AS isBlocked
    FROM users u
    LEFT JOIN user_avatar ua ON ua.id = u.user_avatar_id
    WHERE u.id <> ?
      AND NOT EXISTS (
        SELECT 1
        FROM friend_requests fr
        WHERE (
          (fr.from_user_id = ? AND fr.to_user_id = u.id)
          OR
          (fr.from_user_id = u.id AND fr.to_user_id = ?)
        )
        AND fr.status IN ('accepted','pending')
      )
    ORDER BY u.last_seen DESC
  `;
  const params = [userId, userId, userId];

  const [rows]: any  = await db.query(sql,params);

      return rows;
    } catch (error) {
      console.error("❌ Error selecting friends:", error);
      throw error;
    }
  };

  export const removeFriendship = async (actorId: number, otherId: number) => {
    try {
      // nên dùng transaction nếu có thể
      const [res1]: any = await db.query(
        `
        UPDATE friendships
        SET deleted_at = NOW(), removed_by = ?
        WHERE (
          (user_a = ? AND user_b = ?)
          OR
          (user_b = ? AND user_a = ?)
        )
        AND deleted_at IS NULL;
        `,
        [actorId, actorId, otherId, actorId, otherId]
      );
      console.log('friendships affected:', res1.affectedRows);
  
      if (res1.affectedRows > 0) {
        const [res2]: any = await db.query(
          `
          UPDATE friend_requests fr
          SET fr.status = 'ended', fr.updated_at = NOW()
          WHERE fr.status = 'accepted'
            AND (
              (fr.from_user_id = ? AND fr.to_user_id = ?)
              OR
              (fr.from_user_id = ? AND fr.to_user_id = ?)
            );
          `,
          [actorId, otherId, otherId, actorId]
        );
        console.log('friend_requests affected:', res2.affectedRows);
      }
    } catch (e: any) {
      console.log(e.message);
    }
  };
  