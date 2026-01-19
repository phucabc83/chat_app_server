import Redis from 'ioredis-mock';
import { selectFriendByUserId } from "../models/friend";

export const client = new Redis();
const FRIENDS_KEY = (userId: number) => `friends:${userId}`;

export async function connectRedis() {
  console.log("⚡ Redis Mock ready (in-memory)");
}

export async function cacheFriendsFromDb(userId: number, friendIds: number[]) {
  if (!friendIds || friendIds.length === 0) return;
  const key = FRIENDS_KEY(userId);
  await client.del(key);
  await client.sadd(key, ...friendIds.map(String)); // lowercase, spread operator
}

export async function getFriendIdsCached(userId: number): Promise<number[]> {
  const key = FRIENDS_KEY(userId);
  const members = await client.smembers(key); // lowercase
    console.log(`userid ${userId}`)

  if (members && members.length > 0) return members.map(Number);

  const friends = await selectFriendByUserId(userId);
      console.log(`friends ${friends}`)

  const dbList = friends.map((f: any) => f.id);
  await client.sadd(key, ...dbList.map(String));
  return dbList;
}

export async function addFriendCache(a: number, b: number) {
  await client.sadd(FRIENDS_KEY(a), String(b));
  await client.sadd(FRIENDS_KEY(b), String(a));
}

export async function removeFriendCache(a: number, b: number) {
  await client.srem(FRIENDS_KEY(a), String(b));
  await client.srem(FRIENDS_KEY(b), String(a));
}
