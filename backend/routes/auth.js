const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

// POST /api/auth/register
router.post("/register", async (req, res) => {
  const { full_name, email, password, phone_no, mobile_banking_provider, mobile_banking_no } = req.body;

  if (!full_name || !email || !password || !phone_no || !mobile_banking_no) {
    return res.status(400).json({ error: "All fields are required" });
  }

  try {
    const [existing] = await pool.query("SELECT user_id FROM users WHERE email = ?", [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, phone_no, mobile_banking_provider, mobile_banking_no, role_id)
       VALUES (?, ?, ?, ?, ?, ?, 2)`,
      [full_name, email, password_hash, phone_no, mobile_banking_provider || "bKash", mobile_banking_no]
    );

    const token = jwt.sign(
      { user_id: result.insertId, role_id: 2, role_name: "standard" },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    res.status(201).json({
      message: "Account created successfully",
      token,
      user: { user_id: result.insertId, full_name, email, role_name: "standard" },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error during registration" });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: "Email and password required" });

  try {
    const [rows] = await pool.query(
      `SELECT u.user_id, u.full_name, u.email, u.password_hash, u.is_active, r.role_id, r.role_name
       FROM users u JOIN roles r ON u.role_id = r.role_id
       WHERE u.email = ?`,
      [email]
    );

    if (rows.length === 0) return res.status(401).json({ error: "Invalid email or password" });
    const user = rows[0];

    if (!user.is_active) return res.status(403).json({ error: "Account is deactivated. Contact admin." });

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(401).json({ error: "Invalid email or password" });

    const token = jwt.sign(
      { user_id: user.user_id, role_id: user.role_id, role_name: user.role_name },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    res.json({
      message: "Login successful",
      token,
      user: { user_id: user.user_id, full_name: user.full_name, email: user.email, role_name: user.role_name },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error during login" });
  }
});

// GET /api/auth/me -> current user's profile
router.get("/me", authenticate, async (req, res) => {
  try {
    const [[user]] = await pool.query(
      `SELECT user_id, full_name, email, phone_no, mobile_banking_provider, mobile_banking_no, role_id
       FROM users WHERE user_id = ?`,
      [req.user.user_id]
    );
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

// PATCH /api/auth/profile -> update name / phone / mobile banking details
router.patch("/profile", authenticate, async (req, res) => {
  const { full_name, phone_no, mobile_banking_provider, mobile_banking_no } = req.body;
  try {
    await pool.query(
      `UPDATE users SET
         full_name = COALESCE(?, full_name),
         phone_no = COALESCE(?, phone_no),
         mobile_banking_provider = COALESCE(?, mobile_banking_provider),
         mobile_banking_no = COALESCE(?, mobile_banking_no)
       WHERE user_id = ?`,
      [full_name || null, phone_no || null, mobile_banking_provider || null, mobile_banking_no || null, req.user.user_id]
    );
    const [[user]] = await pool.query(
      `SELECT user_id, full_name, email, phone_no, mobile_banking_provider, mobile_banking_no FROM users WHERE user_id = ?`,
      [req.user.user_id]
    );
    res.json({ message: "Profile updated", user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

// PATCH /api/auth/password -> change password (requires current password)
router.patch("/password", authenticate, async (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password || new_password.length < 6) {
    return res.status(400).json({ error: "Current password and a new password (6+ characters) are required" });
  }
  try {
    const [[row]] = await pool.query(`SELECT password_hash FROM users WHERE user_id = ?`, [req.user.user_id]);
    const match = await bcrypt.compare(current_password, row.password_hash);
    if (!match) return res.status(401).json({ error: "Current password is incorrect" });

    const newHash = await bcrypt.hash(new_password, 10);
    await pool.query(`UPDATE users SET password_hash = ? WHERE user_id = ?`, [newHash, req.user.user_id]);
    res.json({ message: "Password updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update password" });
  }
});

module.exports = router;
