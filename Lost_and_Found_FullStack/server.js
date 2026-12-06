require("dotenv").config();
const express = require("express");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 24) {
  console.error("Set a JWT_SECRET of at least 24 characters in your .env file.");
  process.exit(1);
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "lost_and_found",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      return cb(new Error("Only JPG, PNG or WEBP images are allowed."));
    }
    cb(null, true);
  }
});

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use("/uploads", express.static(uploadDir));
app.use(express.static(path.join(__dirname, "public")));

function createToken(user) {
  return jwt.sign({ userId: user.user_id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
}
function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ message: "Please log in to continue." });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please log in again." });
  }
}
function validPhone(phone) { return /^[0-9]{10}$/.test(String(phone || "")); }

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (err) {
    res.status(500).json({ status: "error", message: "Database connection failed." });
  }
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const { fullName, email, phone, password } = req.body;
    if (!fullName || !email || !validPhone(phone) || !password || password.length < 6) {
      return res.status(400).json({ message: "Enter your name, valid email, 10-digit phone and password of at least 6 characters." });
    }
    const [existing] = await pool.execute("SELECT user_id FROM users WHERE email = ?", [email.toLowerCase().trim()]);
    if (existing.length) return res.status(409).json({ message: "This email is already registered." });
    const hash = await bcrypt.hash(password, 12);
    const [result] = await pool.execute(
      "INSERT INTO users (full_name,email,phone,password_hash) VALUES (?,?,?,?)",
      [fullName.trim(), email.toLowerCase().trim(), phone, hash]
    );
    res.status(201).json({ message: "Registration successful. Please log in.", userId: result.insertId });
  } catch (err) {
    console.error("Register error:", err.message);
    res.status(500).json({ message: "Could not create account." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const [rows] = await pool.execute(
      "SELECT user_id, full_name, email, phone, password_hash FROM users WHERE email = ?",
      [String(email || "").toLowerCase().trim()]
    );
    if (!rows.length || !(await bcrypt.compare(password || "", rows[0].password_hash))) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }
    const user = rows[0];
    res.json({
      message: "Login successful.",
      token: createToken(user),
      user: { userId: user.user_id, fullName: user.full_name, email: user.email, phone: user.phone }
    });
  } catch (err) {
    console.error("Login error:", err.message);
    res.status(500).json({ message: "Could not log in." });
  }
});

app.get("/api/auth/me", auth, async (req, res) => {
  const [rows] = await pool.execute(
    "SELECT user_id AS userId, full_name AS fullName, email, phone FROM users WHERE user_id = ?",
    [req.user.userId]
  );
  if (!rows.length) return res.status(404).json({ message: "Account not found." });
  res.json({ user: rows[0] });
});

app.post("/api/items", auth, upload.single("photo"), async (req, res) => {
  try {
    const { itemName, category, description, status, location, itemDate, reporterName, phone } = req.body;
    if (!itemName || !category || !description || !["Lost", "Found"].includes(status) ||
        !location || !itemDate || !reporterName || !validPhone(phone)) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ message: "Please complete all required fields with a valid 10-digit phone number." });
    }
    const imagePath = req.file ? `/uploads/${req.file.filename}` : null;
    const [result] = await pool.execute(
      `INSERT INTO items
       (user_id,item_name,category,description,status,location,item_date,reporter_name,contact_number,image_path)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [req.user.userId,itemName.trim(),category,description.trim(),status,location.trim(),itemDate,reporterName.trim(),phone,imagePath]
    );
    res.status(201).json({ message: "Your item report has been submitted.", itemId: result.insertId });
  } catch (err) {
    console.error("Create item error:", err.message);
    res.status(500).json({ message: "Could not save the item report." });
  }
});

app.get("/api/items", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    const status = String(req.query.status || "All");
    const category = String(req.query.category || "All");
    const conditions = [];
    const params = [];
    if (q) {
      conditions.push("(i.item_name LIKE ? OR i.description LIKE ? OR i.location LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (["Lost", "Found"].includes(status)) { conditions.push("i.status = ?"); params.push(status); }
    if (category !== "All") { conditions.push("i.category = ?"); params.push(category); }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const [rows] = await pool.execute(
      `SELECT i.item_id AS id, i.item_name AS itemName, i.category, i.description, i.status,
              i.location, DATE_FORMAT(i.item_date,'%Y-%m-%d') AS itemDate,
              i.reporter_name AS reporterName, i.contact_number AS phone,
              i.image_path AS image, i.created_at AS createdAt
       FROM items i ${where} ORDER BY i.created_at DESC LIMIT 100`,
      params
    );
    res.json({ items: rows });
  } catch (err) {
    console.error("List items error:", err.message);
    res.status(500).json({ message: "Could not load items." });
  }
});

app.get("/api/items/:id", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT item_id AS id,item_name AS itemName,category,description,status,location,
       DATE_FORMAT(item_date,'%Y-%m-%d') AS itemDate,reporter_name AS reporterName,
       contact_number AS phone,image_path AS image,created_at AS createdAt
       FROM items WHERE item_id = ?`, [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: "Item not found." });
    res.json({ item: rows[0] });
  } catch {
    res.status(500).json({ message: "Could not load item." });
  }
});

app.post("/api/items/:id/claims", auth, async (req, res) => {
  try {
    const message = String(req.body.message || "").trim();
    if (message.length < 5) return res.status(400).json({ message: "Please add a short message explaining why you believe this item is yours." });
    const [itemRows] = await pool.execute("SELECT user_id FROM items WHERE item_id = ?", [req.params.id]);
    if (!itemRows.length) return res.status(404).json({ message: "Item not found." });
    if (itemRows[0].user_id === req.user.userId) return res.status(400).json({ message: "You cannot claim your own report." });
    await pool.execute("INSERT INTO claims (item_id,claimant_id,message) VALUES (?,?,?)", [req.params.id,req.user.userId,message]);
    res.status(201).json({ message: "Your claim has been sent to the report owner." });
  } catch (err) {
    console.error("Claim error:", err.message);
    res.status(500).json({ message: "Could not submit claim." });
  }
});

app.post("/api/contact", async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    if (!name || !email || !subject || !message) return res.status(400).json({ message: "Please complete all fields." });
    await pool.execute(
      "INSERT INTO contact_messages (sender_name,sender_email,subject,message) VALUES (?,?,?,?)",
      [name.trim(),email.trim().toLowerCase(),subject.trim(),message.trim()]
    );
    res.status(201).json({ message: "Thank you. Your message has been submitted." });
  } catch (err) {
    console.error("Contact error:", err.message);
    res.status(500).json({ message: "Could not submit your message." });
  }
});

app.use((err, _req, res, _next) => {
  console.error("Request error:", err.message);
  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ message: "Image must be smaller than 2 MB." });
  }
  res.status(400).json({ message: err.message || "Invalid request." });
});

(async () => {
  try {
    await pool.query("SELECT 1");
    console.log("MySQL connected successfully.");
    app.listen(PORT, () => console.log(`Lost and Found Portal running at http://localhost:${PORT}`));
  } catch (err) {
    console.error("Could not connect to MySQL. Check your .env settings and ensure MySQL Server is running.");
    console.error(err.message);
    process.exit(1);
  }
})();
