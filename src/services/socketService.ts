// src/services/socketService.ts
import { Server, Socket } from 'socket.io';
import MessageController from '../controllers/messageController';
import { FcmToken } from '../controllers/messageController';
import moment from 'moment-timezone';
import FirebaseService from './firebaseService';
import { SupaUploadService } from './supabaseClient';
import {getFriendIdsCached} from "./redisService"
import { io } from 'socket.io-client';

/* ========= Interfaces ========= */
export interface User {
  userId: number;
  username: string;
  avatar: string;
  fcmToken: string; // lưu ý: 1 user có thể có nhiều thiết bị; fcmToken ở đây là token của socket hiện tại (nên cập nhật khi Online)
}



// types/message.ts
export type MessageType = 'text' | 'image' | 'file';

export interface Message {
  id: number;
  conversationId: number;

  // TEXT
  content: string;            // chỉ có khi messageType='text'

  // IMAGE
  bytesImage?: number[];           // URL public từ Supabase
  fileNameImage?: string;      // tên file gốc
  mimeType?: string;           // 'image/jpeg' | 'image/png' | ...


  // FILE (nếu sau này có)
  fileUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;

  messageType: MessageType;
  replyTo?: number;

  sentAt: string;              // ISO string
  senderId: number;
  senderName: string;
  isGroup: boolean;

  deliveredCount: number;
  readCount: number;
  totalRecipients: number;


}


interface DeliveredItem {
  messageId: number;
  conversationId: number;
}

interface BulkDeliveredPayload {
  userId: number;
  messages: DeliveredItem[];
}

/* ========= In-memory maps ========= */
// socket.id -> User (phiên hiện tại)
const usersBySocket = new Map<string, User>();
// userId -> Set<socketId> (đa thiết bị)
const socketsByUser = new Map<number, Set<string>>();

/* 🔹 ADDED: Presence theo socket (thiết bị) */
type Presence = {
  userId: number;
  fcmToken: string;        // token của THIẾT BỊ/NATIVE app gắn với socket này
  room: string | null;     // `${conversationId}${type_room}` nếu đang ở phòng
  lastSeen: number;        // Date.now()
};
const presenceBySocket = new Map<string, Presence>();
const supaUpload = new SupaUploadService();

/* ========= Helpers ========= */
const personalRoom = (userId: number) => `u:${userId}`;



function getOnlineUsers(): User[] {
  const byId = new Map<number, User>();
  for (const u of usersBySocket.values()) {
    if (!byId.has(u.userId)) byId.set(u.userId, u);
  }
  return [...byId.values()];
}

function cleanupSocketAndMaybeBroadcast(socket: Socket, io: Server, reason: 'manual' | 'disconnect') {
  const user = usersBySocket.get(socket.id);
  if (!user) return;

  usersBySocket.delete(socket.id);
  presenceBySocket.delete(socket.id); // 🔹 ADDED: dọn presence

  const set = socketsByUser.get(user.userId);
  if (set) {
    set.delete(socket.id);
    if (set.size === 0) {
      socketsByUser.delete(user.userId);
      io.emit('friendOffline', { userId: user.userId, username: user.username, avatar: user.avatar });
      console.log(`📴 User ${user.userId} OFFLINE (${reason})`);
    }
  }
}

/* ========= Main ========= */
export const setupSocketHandlers = (io: Server) => {
  io.on('connection', (socket: Socket) => {
    console.log(`✅ Socket connected: ${socket.id}`);

    socket.on('Online', async (data: User) => {
      const { userId, username, avatar, fcmToken } = data;

      const hadAnySocket = (socketsByUser.get(userId)?.size ?? 0) > 0;

      // Map 2 chiều
      usersBySocket.set(socket.id, { ...data, fcmToken }); // đảm bảo token gắn với socket này
      if (!socketsByUser.has(userId)) socketsByUser.set(userId, new Set());
      socketsByUser.get(userId)!.add(socket.id);

      // 🔹 ADDED: khởi tạo presence cho socket này
      presenceBySocket.set(socket.id, {
        userId,
        fcmToken: fcmToken || '',
        room: null,
        lastSeen: Date.now(),
      });

      // Join phòng cá nhân
      socket.join(personalRoom(userId));


      if (!hadAnySocket) {
        socket.broadcast.emit('friendOnline', { userId, username, avatar });
        console.log(`🟢 User ${userId} ONLINE`);
      }

      // Gửi danh sách online (trừ chính mình)
      const onlineOthers = getOnlineUsers().filter((u) => u.userId !== userId);
    
      socket.emit('listFriendsOnline', onlineOthers);

      // Gửi tin nhắn chưa giao
      try {
        const undelivered = await MessageController.getundeliveredMessages(userId);
        if (undelivered && undelivered.length > 0) {
          console.log('📨 emit undeliveredMessages', undelivered.length);
          socket.emit('undeliveredMessages', undelivered);
        }
      } catch (err) {
        console.error('❌ getundeliveredMessages error:', err);
      }
    });

    socket.on('friendOffline', () => {
      cleanupSocketAndMaybeBroadcast(socket, io, 'manual');
    });

    socket.on('joinConversation', (data: { conversationId: number; isGroup: boolean }) => {
      const { conversationId, isGroup } = data;
      const type_room = isGroup ? '_group' : '_private';
      const roomName = `${conversationId}${type_room}`;
      const convRoom = `conv:${conversationId}`;

      socket.join(roomName);
      socket.join(convRoom);

      // 🔹 ADDED: cập nhật presence
      const p = presenceBySocket.get(socket.id);

      if (p) {

        p.room = roomName;
        p.lastSeen = Date.now();
        presenceBySocket.set(socket.id, p);

      }



      console.log(`📥 ${socket.id} joined ${roomName} & ${convRoom}`);
    });

    socket.on('leaveConversation', (data: { conversationId: number; isGroup: boolean }) => {
      const { conversationId, isGroup } = data;
      const type_room = isGroup ? '_group' : '_private';
      const roomName = `${conversationId}${type_room}`;
      const convRoom = `conv:${conversationId}`;

      if (socket.rooms.has(roomName)) socket.leave(roomName);
      if (socket.rooms.has(convRoom)) socket.leave(convRoom);

      // 🔹 ADDED: cập nhật presence
      const p = presenceBySocket.get(socket.id);
      if (p) {
        p.room = null;
        p.lastSeen = Date.now();
        presenceBySocket.set(socket.id, p);
      }

      console.log(`📤 ${socket.id} left ${roomName} & ${convRoom}`);
    });

    /* 🔹 ADDED: optional heartbeat để chống “kẹt” presence khi app suspend */
    socket.on('focus:heartbeat', ({ conversationId }: { conversationId: number }) => {
      const p = presenceBySocket.get(socket.id);
      if (p && p.room && p.room.includes(String(conversationId))) {
        p.lastSeen = Date.now();
        presenceBySocket.set(socket.id, p);
      }
    });

    socket.on(
      'sendMessage',
      async (
        data: Message,
        callback: (resp: {
          success: boolean;
          id: number;
          sentAt: string;
          deliveredCount: number;
          readCount: number;
          totalRecipients: number;
          messageContent:string
        }) => void
      ) => {
        const { conversationId, content, senderId, messageType, replyTo, isGroup,fileNameImage,bytesImage,mimeType} = data;
        const type_room = isGroup ? '_group' : '_private';
        const roomName = `${conversationId}${type_room}`;
        const convRoom = `conv:${conversationId}`;
        let imageUrl ;

        try {
          if(messageType == 'image'){
            const buffer = Buffer.from(bytesImage!);
            const objectPath = `messages/${conversationId}/${Date.now()}_${fileNameImage}`;
       

    
            const { url } = await supaUpload.uploadImage({
              bucket: 'avatars',
              objectPath,
              buffer,
              contentType: mimeType!,
            });
    
            imageUrl = url;
            console.log(imageUrl)
          }

          const messageContent = messageType == 'image' ? imageUrl! : content;
          





          const id = await MessageController.saveMessage(
            conversationId,
            senderId,
            messageType || 'text',
            messageContent,
            replyTo
          );

          const sentAt = moment().tz('Asia/Ho_Chi_Minh').format('YYYY-MM-DD HH:mm:ss');
          data.id = id;
          data.sentAt = sentAt;

          // Lấy danh sách member (mỗi item: { user_id, fcm_token })
          const members: FcmToken[] = await MessageController.getConversationMemberIds(conversationId);

          // userId thực của socket này
          const senderUser = usersBySocket.get(socket.id);
          const senderUserId = senderUser?.userId ?? senderId;

          const recipientId = members
            .filter((m): m is FcmToken => m !== undefined && m !== null)
            .map(m => m.user_id)
            .filter(uid => uid !== senderUserId);

          // Lưu trạng thái message cho từng recipient
          if (recipientId.length > 0) {
            for (let i = 0; i < recipientId.length; i++) {
              await MessageController.insertMessageStaus(id as number, recipientId[i], recipientId);
            }
          }

          data.deliveredCount = 0;
          data.readCount = 0;
          data.totalRecipients = recipientId.length;

          // Gửi realtime cho người đang mở phòng
          socket.broadcast.to(roomName).emit(`receiveMessage${type_room}`, data);
          if(messageType.toString() != 'video'){
            socket.broadcast.to(roomName).emit(`receiveMessage${type_room}`, data);
          }else{
              io.to(roomName).emit(`receiveMessage${type_room}`, data);

          }

          // Callback cho client gửi
          callback({
            success: true,
            id,
            sentAt,
            deliveredCount: data.deliveredCount,
            readCount: data.readCount,
            totalRecipients: data.totalRecipients,
            messageContent
          });

       

          // (1) Tập token đích: tất cả token của recipients (multi-device)
          const allTargetTokens = members
          .filter((r) => r.user_id !== senderUserId && !!r.fcm_token)
          .map((r) => r.fcm_token);

          // (2) Lấy danh sách socketId đang ở room này
          const roomSocketIds = io.sockets.adapter.rooms.get(roomName) || new Set<string>();
           console.log('roomSocketIds',roomSocketIds)
          // (3) Tập token của những socket đang active trong room
          const activeRoomTokens = new Set<string>();
          for (const sid of roomSocketIds) {
            const p = presenceBySocket.get(sid);
            if (p?.room === roomName && typeof p?.fcmToken === 'string' && p.fcmToken.length > 0) {
              activeRoomTokens.add(p.fcmToken);
            }
          }

          // (4) Loại token đang ở room khỏi danh sách push
          const targetTokens = allTargetTokens.filter(t => !activeRoomTokens.has(t));
          console.log('targetTokens',targetTokens)

          // (5) Gửi push cho phần còn lại
          if (targetTokens.length > 0) {
            const displayUser = usersBySocket.get(socket.id);
            const title = isGroup ? `Tin nhắn mới trong nhóm #${conversationId}` : (displayUser?.username || 'Tin nhắn mới');
            const body = messageType === 'image' ? '📷 Hình ảnh' : (content || '').slice(0, 120);

            if (targetTokens.length === 1) {
              await FirebaseService.pushToToken({
                token: targetTokens[0],
                title,
                body,
                data: {
                  conversationId: String(conversationId),
                  messageId: String(id),
                  senderId: String(senderUserId),
                  messageType: messageType || 'text',
                  sentAt,
                  avatar: displayUser?.avatar || '',
                },
                clickAction: `yourapp://conversation/${conversationId}`,
              });
            } else {
              await FirebaseService.pushMulticast({
                tokens: targetTokens,
                title,
                body,
                data: {
                  conversationId: String(conversationId),
                  messageId: String(id),
                  senderId: String(senderUserId),
                  messageType: messageType || 'text',
                  sentAt,
                },
                clickAction: `yourapp://conversation/${conversationId}`,
              });
            }
          }

          // Cập nhật list conversation cho tất cả thành viên
          for (const m of members) {
            io.to(`u:${m.user_id}`).emit(`conversationUpdated${type_room}`, data);
          }


          // Mark read cho chính sender
          await MessageController.insertConversationReads(conversationId, senderUserId, id);

          console.log(`📤 Message ${id} from ${senderUserId} → ${roomName}`);
        } catch (err) {
          console.error('⚠️ Failed to save message:', err);
          socket.emit('messageError', { error: 'Failed to send message' });
        }
      }
    );

    socket.on('message:delivered', async ({ messageId, userId, conversationId }) => {
      try {
        await MessageController.updateDeliveredMessage(messageId, userId);
        const convRoom = `conv:${conversationId}`;
        socket.broadcast.to(convRoom).emit('message:receipt_update', {
          messageId,
          userId,
          conversationId,
          type: 'delivered',
        });
      } catch (e) {
        console.error('❌ message:delivered error:', e);
      }
    });

    socket.on('message:read', async ({ conversationId, userId, maxMessageId }) => {
      try {
        const last_readed = await MessageController.getLastReadMessageId(userId, conversationId);
        console.log(`${userId} readed to ${maxMessageId} last readed current ${last_readed} `);

        if (last_readed === maxMessageId) return;

        await MessageController.updateSeenMessage(conversationId, userId, maxMessageId);
        await MessageController.insertConversationReads(conversationId, userId, maxMessageId);

        const convRoom = `conv:${conversationId}`;
        socket.broadcast.to(convRoom).emit('message:receipt_update_range', {
          userId,
          conversationId,
          upTo: maxMessageId,
          type: 'read',
        });
      } catch (e) {
        console.error('❌ message:read error:', e);
      }
    });

    socket.on('bulkDelivered', async (payload: BulkDeliveredPayload) => {
      try {
        const messageIds = payload.messages.map((m) => m.messageId).filter((id) => Number.isInteger(id));
        const updatedCount = await MessageController.markMessagesAsDelivered(payload.userId, messageIds);
        console.log(`✅ Updated ${updatedCount} message(s) to delivered`);

        for (const item of payload.messages) {
          const convRoom = `conv:${item.conversationId}`;
          socket.broadcast.to(convRoom).emit('message:receipt_update', {
            messageId: item.messageId,
            userId: payload.userId,
            conversationId: item.conversationId,
            type: 'delivered',
          });
        }
      } catch (e) {
        console.error('❌ bulkDelivered error:', e);
      }
    });

    socket.on('markSeen', async ({ userId, conversationId, maxMessageId }) => {
      try {
        await MessageController.updateConversationReads(userId, conversationId, maxMessageId);
        const convRoom = `conv:${conversationId}`;
        io.to(convRoom).emit('message:receipt_update_range', {
          userId,
          conversationId,
          upTo: maxMessageId,
          type: 'read',
        
        });
      } catch (e) {
        console.error('❌ markSeen error:', e);
      }
    });


    socket.on('makeCall', async ({ callID,fromUserID,toUserID,fromUserName,fromAvatarUrl,conversationId}) =>{
      const socketSet = socketsByUser.get(toUserID); // Lấy set socket của user nhận
      const hadAnySocket = (socketSet?.size ?? 0) > 0;

      if (!socketSet || socketSet.size === 0) {
        console.log(`❌ User ${toUserID} không online `);
        return;
      }
      if(hadAnySocket){
        const targetSocketId =  Array.from(socketSet)[0]; 

        console.log(`User ${fromUserID} to ${toUserID}  `);

        io.to(targetSocketId).emit(
          'callReceived',
          { 
            callID,
            fromUserID,
            toUserID,
            fromUserName,
            fromAvatarUrl,
            reminderTime:30,
            conversationId
          }
        )
      }
     
    });


       socket.on('acceptCall', async ({ callID,fromUserID,toUserID,conversationId}) =>{
      const socketSet = socketsByUser.get(toUserID); // Lấy set socket của user nhận
      const hadAnySocket = (socketSet?.size ?? 0) > 0;

      if (!socketSet || socketSet.size === 0) {
        console.log(`❌ User ${toUserID} không online `);
        return;
      }
      if(hadAnySocket){
        const targetSocketId =  Array.from(socketSet)[0]; 

        console.log(`User ${fromUserID} to ${toUserID}  `);

        io.to(targetSocketId).emit(
          'callAccepted',
          { 
            callID,
            fromUserID,
            toUserID
          }
        )
      }
     
    });


       socket.on('rejectCall', async ({ callID,fromUserID,toUserID,conversationId}) =>{
      const socketSet = socketsByUser.get(toUserID); // Lấy set socket của user nhận
      const hadAnySocket = (socketSet?.size ?? 0) > 0;

      if (!socketSet || socketSet.size === 0) {
        console.log(`❌ User ${toUserID} không online `);
        return;
      }
      if(hadAnySocket){
        const targetSocketId =  Array.from(socketSet)[0]; 

        console.log(`User ${fromUserID} to ${toUserID}  `);

        io.to(targetSocketId).emit(
          'callRejected',
          { 
            callID,
            fromUserID,
            toUserID
          }
        )
      }
     
    });


       socket.on('cancelCall', async ({ callID,fromUserID,toUserID,conversationId}) =>{
      const socketSet = socketsByUser.get(toUserID); // Lấy set socket của user nhận
      const hadAnySocket = (socketSet?.size ?? 0) > 0;

      if (!socketSet || socketSet.size === 0) {
        console.log(`❌ User ${toUserID} không online `);
        return;
      }
      if(hadAnySocket){
        const targetSocketId =  Array.from(socketSet)[0]; 

        console.log(`User ${fromUserID} to ${toUserID}  `);

        io.to(targetSocketId).emit(
          'callCanceled',
          { 
            callID,
            fromUserID,
            toUserID
          }
        )
      }

    });

    socket.on('disconnect', () => {
      console.log(`❌ Socket disconnected: ${socket.id}`);
      cleanupSocketAndMaybeBroadcast(socket, io, 'disconnect');
    });

    socket.on('error', (err) => {
      console.error(`⚠️ Socket error:`, err);
    });
  });

 
};

// notifyPost dùng ioServer (phải kiểm tra tồn tại)
export async function notifyPost(post: any,io:Server) {


  const friends: number[] = await getFriendIdsCached(post.author_id);
  
  const target: number[] = friends.filter(uid => {
    const set = socketsByUser.get(uid);
    return !!set && set.size > 0;
  });

  const onlineViewers = [Number(post.author_id),...target]
  console.log(onlineViewers)
  friends
  if (onlineViewers.length === 0) return;


    for (const uid of onlineViewers) {
      io.to(`u:${uid}`).emit('feed:new_post', post);
    }

  }

  export async function notifyComment(comment: any,io:Server) {
  const friends: number[] = await getFriendIdsCached(comment.author_id);
  
  const target: number[] = friends.filter(uid => {
    const set = socketsByUser.get(uid);
    return !!set && set.size > 0;
  });

  const onlineViewers = [Number(comment.author_id),...target]
  console.log(onlineViewers)
  friends
  if (onlineViewers.length === 0) return;


    for (const uid of onlineViewers) {
      io.to(`u:${uid}`).emit('feed:new_comment', comment);
    }
}


 export async function notifyLike(like: any,io:Server) {
  const friends: number[] = await getFriendIdsCached(like.authorId);
  
  const target: number[] = friends.filter(uid => {
    const set = socketsByUser.get(uid);
    return !!set && set.size > 0;
  });

  const onlineViewers = [Number(like.authorId),...target]
  console.log(onlineViewers)
  friends
  if (onlineViewers.length === 0) return;


    for (const uid of onlineViewers) {
      io.to(`u:${uid}`).emit('feed:new_like', like);
    }
}




