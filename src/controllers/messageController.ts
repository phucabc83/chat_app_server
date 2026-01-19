import { Request, Response } from 'express';
import { db } from '../db/connectDB'; // Tùy cách bạn kết nối DB (MySQL / Postgres...)
import moment from 'moment-timezone';


export interface FcmToken{
  user_id:number,
  fcm_token:string
}
class MessageController {
  // Lấy toàn bộ tin nhắn trong 1 conversation
  
    async fetchAllMessagesByConversationID(req: Request, res: Response) {
      try {
        const { conversationId } = req.params;
        const limit = Math.min(parseInt((req.query.limit as string) ?? '20', 10), 100);
        let created_at: string | undefined;
        let id: number | undefined;
        
        if (req.query.created_at && typeof req.query.created_at === 'string') {
          created_at = req.query.created_at;
        }
        
        if (req.query.id && !isNaN(Number(req.query.id))) {
          id = Number(req.query.id);
        }
    
        const params: any[] = [conversationId];
        console.log(conversationId,limit,created_at,id)
        let cursorSql = '';
        // Nếu DB là +07:00, ta cần biết 2 múi
        const FROM_TZ = '+07:00';
        const TO_TZ   = '+00:00'; // UTC
        if (created_at != null && id != null) {
          cursorSql += `
          AND (
            m.sent_at < CONVERT_TZ(?, '${TO_TZ}', '${FROM_TZ}')
            OR (m.sent_at = CONVERT_TZ(?, '${TO_TZ}', '${FROM_TZ}') AND m.id < ?)
          )
          `;
          params.push(created_at, created_at, id);
        }
    
        params.push(limit);
    
        const sql = `
          SELECT 
            m.id,
            m.conversation_id,
            m.sender_id,
            u.name AS sender_name,
            m.message_type,
            m.content,
            m.reply_to,
            m.sent_at,
            COALESCE(SUM(CASE WHEN ms.status = 'delivered' THEN 1 ELSE 0 END), 0) AS delivered_count,
            COALESCE(SUM(CASE WHEN ms.status = 'seen' THEN 1 ELSE 0 END), 0) AS read_count,
            (SELECT COUNT(*) FROM conversation_members WHERE conversation_id = m.conversation_id) AS total_recipients
          FROM messages m
          JOIN users u ON u.id = m.sender_id
          LEFT JOIN message_status ms ON ms.message_id = m.id
          WHERE m.conversation_id = ?
          ${cursorSql}
          GROUP BY m.id, m.conversation_id, m.sender_id, u.name, m.message_type, m.content, m.reply_to, m.sent_at
          ORDER BY m.sent_at DESC, m.id DESC
          LIMIT ?
        `;


    
        const [rows]: any = await db.query(sql, params);
        console.log(rows.length)
        const formattedRows = rows.map((row: any) => ({
          ...row,
          sent_at: row.sent_at ? moment.utc(row.sent_at).toISOString() : null,
        }));
    
        const hasMore = formattedRows.length > 0 && formattedRows.length >= 20;
        let nextCursor = null;
    
        if (hasMore) {
          const lastMessage = formattedRows[formattedRows.length - 1];
          nextCursor = {
            id: lastMessage.id,
            sent_at: lastMessage.sent_at,
          };
        }
    
        const data = {
          messages: formattedRows,
          hasMore,
          nextCursor,
        };
    
        res.status(200).json(data);
      } catch (error) {
        console.error('❌ Error fetching messages:', error);
        res.status(500).json({ error: 'Failed to fetch messages' });
      }
    }
    


  // Lưu tin nhắn mới
  async saveMessage(
    conversationId: number,
    senderId: number,
    messageType: 'text' | 'image' | 'file' = 'text',
    content: string,
    replyTo?: number
  ): Promise<any> {
    try {
      const result:any = await db.query(
        `
        INSERT INTO messages (conversation_id, sender_id, message_type, content, reply_to)
        VALUES (?, ?, ?, ?, ?)
        `,
        [conversationId, senderId, messageType, content, replyTo || null]
      );

      return  result[0]?.insertId
    } catch (error) {
      console.error('❌ Error saving message:', error);
      throw error;
    }
  }



  async getConversationMemberIds(conversationId: number): Promise<FcmToken[]> {
    try {
      const [rows]: any = await db.query(
        `
        SELECT cm.user_id,ut.fcm_token
        FROM conversations c
        JOIN conversation_members cm ON c.id = cm.conversation_id
        JOIN user_tokens ut ON ut.user_id = cm.user_id
        WHERE c.id = ?
        `,
        [conversationId]
      );
  
      // rows: [ { user_id: 10 }, { user_id: 20 } ]

      const userIds:FcmToken[] = rows.map((r: any): FcmToken => ({
        user_id: r.user_id,
        fcm_token: r.fcm_token
      }))


      return userIds; // [10, 20]
    } catch (error) {
      console.error('❌ Error getting conversation members:', error);
      throw error;
    }
  }


  async insertMessageStaus(messageId:number,userId:number,recipientIds:number [] ){
    
      const values = recipientIds.map(uid => `(${messageId}, ${userId})`).join(',');
      await db.query(`INSERT INTO message_status (message_id, user_id) VALUES ${values}`);
  
  }

  async updateDeliveredMessage(messageId:number,userId:number){
    await db.query(`
    UPDATE message_status 
    SET status = 'delivered'
    WHERE message_id = ? AND user_id = ? AND read_at IS NULL
  `, [messageId, userId]);
  }

  async  markMessagesAsDelivered(userId: number, messageIds: number[]) {
    if (messageIds.length === 0) return 0;
  
    const placeholders = messageIds.map(() => '?').join(',');
    const sql = `
      UPDATE message_status
      SET status = 'delivered'
      WHERE user_id = ?
        AND message_id IN (${placeholders})
        AND (status IS NULL )
    `;
    console.log(...messageIds)
  
    const [result]: any = await db.query(sql, [userId, ...messageIds]);
    return result?.affectedRows ?? 0;
  }

   async  markMessagesAsSeen(userId: number, messageIds: number[]) {
    if (messageIds.length === 0) return 0;
  
    const placeholders = messageIds.map(() => '?').join(',');
    const sql = `
      UPDATE message_status
      SET status = 'seen', seen_at = NOW()
      WHERE user_id = ?
        AND message_id IN (${placeholders})
        AND status != 'seen'
    `;
  
    const [result]: any = await db.query(sql, [userId, ...messageIds]);
    return result?.affectedRows ?? 0;
  }


  
  async updateSeenMessage(conversationId:number,userId:number,maxMessageId:number){
    await db.query(`
    UPDATE message_status 
    SET read_at = NOW() ,status = 'seen'
    WHERE user_id = ? 
      AND message_id IN (
        SELECT id FROM messages WHERE conversation_id = ? AND id <= ?
      ) 
      AND read_at IS NULL
  `, [userId, conversationId, maxMessageId]);
  }

  async insertConversationReads(conversationId:number,userId:number,maxMessageId:number){
    await db.query(`
    INSERT INTO conversation_reads (user_id, conversation_id, last_read_message_id, read_at)
    VALUES (?, ?, ?, NOW())
    ON DUPLICATE KEY UPDATE 
      last_read_message_id = GREATEST(COALESCE(last_read_message_id, 0), VALUES(last_read_message_id)),
      read_at = NOW()
  `, [userId, conversationId, maxMessageId]);
  }

  async getundeliveredMessages(userId:number){
    const [undelivered]:any = await db.query(`
    SELECT m.id as messageId,m.conversation_id as conversationId
    FROM messages m
    JOIN conversation_members cm ON cm.conversation_id = m.conversation_id
    LEFT JOIN message_status ms ON ms.message_id = m.id AND ms.user_id = ?
    WHERE cm.user_id = ?
      AND m.sender_id != ?
      AND ms.status IS NULL
  `, [userId,userId,userId]);

  return undelivered;
  }  

  async  updateConversationReads(userId: number, conversationId: number, newLastReadMessageId: number) {
    // Lấy current last_read_message_id
    const [rows]: any = await db.query(`
      SELECT last_read_message_id FROM conversation_reads
      WHERE user_id = ? AND conversation_id = ?
    `, [userId, conversationId]);
  
    const current = rows[0]?.last_read_message_id ?? 0;
  
    // Chỉ update nếu messageId mới lớn hơn
    if (newLastReadMessageId > current) {
      await this.updateSeenMessage(conversationId,userId,newLastReadMessageId);
      await db.query(`
        UPDATE conversation_reads
        SET last_read_message_id = ?, read_at = NOW()
        WHERE user_id = ? AND conversation_id = ?
      `, [newLastReadMessageId, userId, conversationId]);


      console.log(`✅ Updated conversation_reads for user ${userId} → message ${newLastReadMessageId}`);
    } else {
      console.log(`⚠️ No update needed: current=${current}, incoming=${newLastReadMessageId}`);
    }
  }
  

   async  getLastReadMessageId(userId: number, conversationId: number): Promise<number> {
    const [rows]: any = await db.query(
      `SELECT last_read_message_id FROM conversation_reads
       WHERE user_id = ? AND conversation_id = ?`,
      [userId, conversationId]
    );
  
    if (rows.length === 0 || rows[0].last_read_message_id === null) {
      return 0; // Chưa từng đọc → mặc định là 0
    }
  
    return Number(rows[0].last_read_message_id);
  }

  }


export default new MessageController();
