const { io } = require("socket.io-client");

const socket = io("http://localhost:6002", {
  transports: ["websocket"],
});

socket.on("connect", () => {
  console.log("✅ Connected to server", socket.id);

  // Test join room
  socket.emit("joinConversation", 123);


});

socket.on("receiveMessage", (data) => {
  console.log("📥 Received message:", data);
});

socket.on("disconnect", () => {
  console.log("❌ Disconnected from server");
});

socket.on("connect_error", (err) => {
  console.error("❌ Connection error:", err);
});
