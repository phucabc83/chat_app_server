// src/services/firebaseService.ts
import { admin } from "../services/firebase"; // <-- giữ đúng đường dẫn bạn nêu
import type { BatchResponse } from "firebase-admin/messaging";
import { db } from "../db/connectDB";

/** =========================================
 *  Config mặc định dùng lại nhiều nơi
 *  ========================================= */
const APP_WEB_ORIGIN = "http://localhost:65504/home"; // đổi sang domain thật
const DEFAULT_LINK = `${APP_WEB_ORIGIN}`;             // trang mở khi click
const DEFAULT_ICON = `${APP_WEB_ORIGIN}/icons/Icon-192.png`; // icon web push
const ANDROID_CHANNEL_ID = "chat_app_default_v2";     // trùng với channel bạn tạo trong app
const ANDROID_CLICK_ACTION = "FLUTTER_NOTIFICATION_CLICK";

/** FCM chỉ chấp nhận data là string-to-string */
export type PushData = Record<string, string>;

export interface RegisterTokenInput {
  userId: string | number;
  token: string;
}

export interface PushToTokenInput {
  token: string;
  title?: string;
  body?: string;
  data?: Record<string, any>; // cho phép bất kỳ; sẽ ép sang string
  clickAction?: string;       // web URL hoặc deep link yourapp://...
}

export interface PushMulticastInput {
  tokens: string[];
  title?: string;
  body?: string;
  data?: Record<string, any>;
  clickAction?: string;
}

/** Ép mọi value trong data về string */
function normalizeData(input?: Record<string, any>): PushData {
  if (!input) return {};
  const out: PushData = {};
  for (const [k, v] of Object.entries(input)) {
    out[k] = v == null ? "" : String(v);
  }
  return out;
}

/** Build payload đa nền tảng (Web/Android/iOS) */
function buildBasePayload(
  title?: string,
  body?: string,
  data?: Record<string, any>,
  clickAction?: string
): Pick<
  admin.messaging.Message,
  "notification" | "data" | "webpush" | "android" | "apns"
> {
  const notification =
    title || body ? ({ title, body } as admin.messaging.Notification) : undefined;

  const strData = normalizeData(data);
  const link = clickAction || DEFAULT_LINK;

  return {
    notification,         // Hữu ích cho iOS/Android khi app background
    data: strData,        // BẮT BUỘC string-to-string
    webpush: {
      headers: { Urgency: "high" },
      fcmOptions: { link }, // QUAN TRỌNG cho Web – SW sẽ mở đúng URL
      notification: {
        title,
        body,
        icon: DEFAULT_ICON,    // dùng URL tuyệt đối
        // badge: `${APP_WEB_ORIGIN}/icons/Icon-96.png`,
        // tag: strData.conversationId ? `conv-${strData.conversationId}` : undefined,
      },
    },
    android: {
      priority: "high",
      notification: {
        channelId: ANDROID_CHANNEL_ID,
        clickAction: ANDROID_CLICK_ACTION, // để Flutter bắt sự kiện
        // sound: "default", // nếu muốn bắt buộc âm mặc định (thường nên cấu hình ở channel)
      },
      // fcmOptions: { analyticsLabel: "msg_android" }, // nếu cần
    },
    apns: {
      headers: {
        "apns-push-type": "alert",
        "apns-priority": "10",
      },
      payload: {
        aps: {
          sound: "default",
          // content-available: 1 chỉ dùng cho silent; ở đây là alert nên không set
        } as any,
      },
      // fcmOptions: { analyticsLabel: "msg_ios" },
    },
  };
}

class FirebaseService {
  /** Upsert token theo user: cập nhật cả fcm_token lẫn updated_at */
  async registerToken(userId: number, fcmToken: string) {
    await db.query(
      `
      INSERT INTO user_tokens (user_id, fcm_token)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE
        fcm_token = VALUES(fcm_token),
        updated_at = CURRENT_TIMESTAMP
    `,
      [userId, fcmToken]
    );
  }

  /** Gửi đến 1 token */
  async pushToToken(input: PushToTokenInput): Promise<string> {
    const { token, title, body, data, clickAction } = input;
    const message: admin.messaging.Message = {
      token,
      ...buildBasePayload(title, body, data, clickAction),
    };

    try {
      const res = await admin.messaging().send(message);
      console.log("✅ FCM sent successfully:", res);
      return res;
    } catch (err: any) {
      console.error("❌ FCM send failed:", err?.code, err?.message);
      return err?.message ?? "FCM send failed";
    }
  }

  /** Gửi đến nhiều token */
  async pushMulticast(input: PushMulticastInput): Promise<BatchResponse> {
    const { tokens, title, body, data, clickAction } = input;

    // FCM giới hạn 500 tokens/lần – nếu cần, bạn có thể tự cắt mảng ở ngoài.
    const payload = buildBasePayload(title, body, data, clickAction);

    return admin.messaging().sendEachForMulticast({
      tokens,
      ...payload,
    });
  }
}

export default new FirebaseService();
