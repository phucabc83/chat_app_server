import { db } from '../db/connectDB';
import moment from 'moment-timezone';

export const selectConversationByUserID = async (user1: number, user2: number) => {
  const [rows]:any = await db.query(
    `
    SELECT c.id
    FROM conversations c
    JOIN conversation_members cm ON cm.conversation_id = c.id
    WHERE c.is_group = FALSE
      AND cm.user_id IN (?, ?)
    GROUP BY c.id
    HAVING COUNT(DISTINCT cm.user_id) = 2
    `,
    [user1, user2]
  );

  return rows.length === 0 ?  null : rows[0];
};

export const getConversationId = async (userId:number,receiveId:number) => {
  const [row]:any = await db.query(
    `
    SELECT c.id FROM  conversations c JOIN conversation_members cm1
    ON c.id = cm1.conversation_id AND cm1.user_id = ?
    JOIN conversation_members cm2
    ON cm1.conversation_id = cm2.conversation_id AND cm2.user_id <> cm1.user_id AND cm2.user_id = ?
    WHERE c.is_group = 0 
    GROUP BY c.id
    `,[userId,receiveId]
  )

  const hasRows = Array.isArray(row) && row.length > 0;

  if(!hasRows){
    const id = await insertConversation(userId,receiveId);
    console.log('convesationId',id)
    return id
  }

  console.log('convesationId',row[0])


  return row[0].id;
}

export const insertConversation = async (user1: number, user2: number) => {
    // Bước 1: Tạo conversation mới (is_group = FALSE)
    const [result]: any = await db.query(
      `INSERT INTO conversations (is_group) VALUES (FALSE)`
    );
  
    // Lấy conversationId vừa tạo
    const conversationId = result.insertId;
  
    // Bước 2: Thêm cả 2 user vào conversation_members
    await db.query(
      `INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)`,
      [conversationId, user1]
    );
  
    await db.query(
      `INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)`,
      [conversationId, user2]
    );
  
    return conversationId;
  };
  export const getConversationsByUserId = async (userId: number) => {
    const [rows]: any = await db.query(
      `
      SELECT 
          c.id AS conversation_id,
          c.is_group,
          c.name_group,
          m.content AS last_message,
          m.sent_at AS last_message_time,
          u.name AS friend_user_name,
          ua.id As replyTo,
          ua.url ,
          
          -- 🔥 Tính số tin nhắn chưa đọc
          (
              SELECT COUNT(*) 
              FROM messages msg
              LEFT JOIN conversation_reads cr 
                  ON cr.conversation_id = c.id AND cr.user_id = ?
              WHERE msg.conversation_id = c.id
                AND msg.sender_id != ?
                AND msg.is_deleted = FALSE
                AND (cr.last_read_message_id IS NULL OR msg.id > cr.last_read_message_id)
          ) AS unread_count
  
      FROM conversations c
  
      JOIN conversation_members cm_self ON cm_self.conversation_id = c.id
      JOIN conversation_members cm_other ON cm_other.conversation_id = c.id AND cm_other.user_id != cm_self.user_id
      LEFT JOIN users u ON u.id = cm_other.user_id
  
      LEFT JOIN (
          SELECT t1.*
          FROM messages t1
          JOIN (
              SELECT conversation_id, MAX(sent_at) AS max_time
              FROM messages
              WHERE is_deleted = FALSE
              GROUP BY conversation_id
          ) t2 ON t1.conversation_id = t2.conversation_id AND t1.sent_at = t2.max_time
      ) m ON m.conversation_id = c.id JOIN user_avatar ua ON u.user_avatar_id = ua.id
  
      WHERE cm_self.user_id = ? AND c.is_group = 0
      GROUP BY c.id
      ORDER BY m.sent_at DESC
      `,
      [userId, userId, userId] // dùng 3 lần: (1) unread_count, (2) unread_count, (3) cm_self
    );
    

    const formattedRows = rows.map((row: any) => ({
      ...row,
      last_message_time: row.last_message_time
        ? moment.utc(row.last_message_time).tz('Asia/Ho_Chi_Minh').format('YYYY-MM-DD HH:mm:ss')
        : null
    }));
  
    return formattedRows;
  
  };
  

  


  export const insertGroupConversation = async function insertGroupConversation(
    groupName: string,
    groupDescription: string | null,
    avatarId: number | null,
    memberIds: number[]
  ) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
  
      // Tạo conversation nhóm
      const [convRes]: any = await conn.query(
        `INSERT INTO conversations (is_group, name_group, description, avatar_id)
         VALUES (1, ?, ?, ?)`,
        [groupName.trim(), groupDescription, avatarId]
      );
      const conversationId = convRes.insertId;
  
      // Thêm thành viên
      const values = memberIds.map(uid => [conversationId, uid]);
      await conn.query(
        `INSERT INTO conversation_members (conversation_id, user_id)
         VALUES ${values.map(() => '(?, ?)').join(',')}`,
        values.flat()
      );
  
      await conn.commit();
  
      return { conversationId };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
  

  export const getGroupConversationsByUserId = async (userId: number) => {
    const [rows]: any = await db.query(
      `
      SELECT
        c.id AS conversation_id,
        c.is_group,
        c.name_group,
        a.url,
        m.content AS last_message,
        m.sent_at  AS last_message_time,
        COUNT(DISTINCT cm_all.user_id) AS member_count,
        (
          SELECT COUNT(*) 
          FROM messages msg
          LEFT JOIN conversation_reads cr 
              ON cr.conversation_id = c.id AND cr.user_id = ?
          WHERE msg.conversation_id = c.id
            AND msg.sender_id != ?
            AND msg.is_deleted = FALSE
            AND (cr.last_read_message_id IS NULL OR msg.id > cr.last_read_message_id)
      ) AS unread_count
      FROM conversations c
        -- user đang ở trong nhóm
        JOIN conversation_members cm_self
          ON cm_self.conversation_id = c.id AND cm_self.user_id = ?
        -- đếm toàn bộ thành viên nhóm
        LEFT JOIN conversation_members cm_all
          ON cm_all.conversation_id = c.id
        -- lấy last message mỗi nhóm
        LEFT JOIN (
          SELECT t1.*
          FROM messages t1
          JOIN (
            SELECT conversation_id, MAX(sent_at) AS max_time
            FROM messages
            WHERE is_deleted = FALSE
            GROUP BY conversation_id
          ) t2
            ON t1.conversation_id = t2.conversation_id
           AND t1.sent_at = t2.max_time
        ) m
          ON m.conversation_id = c.id 
          JOIN avatars a ON c.avatar_id = a.id
      WHERE c.is_group = 1
      GROUP BY c.id
      ORDER BY COALESCE(m.sent_at, c.created_at) DESC
      `,
      [userId,userId,userId]
    );
  
    const formattedRows = rows.map((row: any) => ({
      ...row,
      last_message_time: row.last_message_time
        ? moment.utc(row.last_message_time).tz('Asia/Ho_Chi_Minh').format('YYYY-MM-DD HH:mm:ss')
        : null,
    }));
  
    return formattedRows;
  };


