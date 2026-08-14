const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

// GET /api/dashboard -> uses vw_user_dashboard view
router.get("/", async (req, res) => {
  try {
    const [[row]] = await pool.query(`SELECT * FROM vw_user_dashboard WHERE user_id = ?`, [req.user.user_id]);
    res.json(row || {});
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch dashboard" });
  }
});

// GET /api/dashboard/notifications
router.get("/notifications", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`,
      [req.user.user_id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch notifications" });
  }
});

// PATCH /api/dashboard/notifications/:id/read
router.patch("/notifications/:id/read", async (req, res) => {
  await pool.query(`UPDATE notifications SET is_read = TRUE WHERE notification_id = ? AND user_id = ?`, [
    req.params.id,
    req.user.user_id,
  ]);
  res.json({ message: "Marked as read" });
});

module.exports = router;
