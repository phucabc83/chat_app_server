import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

export const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: Number(process.env.DB_PORT),
  waitForConnections: true,
  connectionLimit: 10,
  timezone: '+07:00', // ⬅️ cấu hình múi giờ Việt Nam

});

// ✅ Kiểm tra kết nối
(async () => {
  try {
    const connection = await db.getConnection();
    await connection.ping();  // Gửi lệnh ping để test kết nối
    console.log('✅ MySQL connection successful!');
    connection.release();
  } catch (err) {
    console.error('❌ MySQL connection failed:', err);
    process.exit(1); // Dừng app nếu cần
  }
})();
