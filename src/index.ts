import express from "express";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";
import { connectRedis } from "./services/redisService";
import avatarRouter from "./routes/avatarRoutes";
import authRouter from "./routes/authRoutes";
import conversationRouter from "./routes/coversationRoutes";
import userRoutes from "./routes/userRoutes";
import friendRouter from "./routes/friendRoute";
import postRouter from "./routes/postRoutes";
import profileRouter from "./routes/profileRoutes";

import { setupSocketHandlers } from "./services/socketService";

const app = express();
const PORT = 6002;

// Middlewares
app.use(cors({ origin: "*" }));
app.use(express.json());

// REST API routes
app.use("/auth", authRouter);
app.use("/conversations", conversationRouter);
app.use("/avatars", avatarRouter);
app.use("/users", userRoutes);
app.use("/friends", friendRouter);
app.use("/posts", postRouter);
app.use("/profiles", profileRouter);

// Test route
app.get("/", (_, res) => {
  res.send("✅ REST API is working!");
});

// Create HTTP server
const server = http.createServer(app);

// Create socket.io server and bind to HTTP server
export const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

// Setup socket handlers
setupSocketHandlers(io);
(async () => {
  await connectRedis();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Server ready at http://localhost:${PORT}`);
  });
  app.listen(PORT, "0.0.0.0", () => console.log(`http://localhost:${PORT}`));
})();
// server.listen(PORT,'0.0.0.0', () => {
//   console.log(`🚀 Server ready at http://localhost:${PORT}`);
// });
