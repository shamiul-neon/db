const express = require("express");
const pool = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, authorize("admin"));

// GET /api/admin/users
router.get("/users", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.user_id, u.full_name, u.email, u.phone_no, u.is_active, r.role_name, u.created_at
     FROM users u JOIN roles r ON r.role_id = u.role_id ORDER BY u.created_at DESC`
  );
  res.json(rows);
});

// PATCH /api/admin/users/:id/role  { role_id }
router.patch("/users/:id/role", async (req, res) => {
  const { role_id } = req.body;
  if (![1, 2, 3].includes(Number(role_id))) return res.status(400).json({ error: "Invalid role_id" });
  await pool.query(`UPDATE users SET role_id = ? WHERE user_id = ?`, [role_id, req.params.id]);
  res.json({ message: "Role updated" });
});

// PATCH /api/admin/users/:id/status  { is_active }
router.patch("/users/:id/status", async (req, res) => {
  const { is_active } = req.body;
  await pool.query(`UPDATE users SET is_active = ? WHERE user_id = ?`, [is_active ? 1 : 0, req.params.id]);
  res.json({ message: "Status updated" });
});

// GET /api/admin/upgrade-requests -> pending business upgrade requests
router.get("/upgrade-requests", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT ur.*, u.full_name, u.email
     FROM upgrade_requests ur JOIN users u ON u.user_id = ur.user_id
     WHERE ur.status = 'pending'
     ORDER BY ur.requested_at DESC`
  );
  res.json(rows);
});

// PATCH /api/admin/upgrade-requests/:id  { decision: 'approved' | 'rejected' }
router.patch("/upgrade-requests/:id", async (req, res) => {
  const { decision } = req.body;
  if (!["approved", "rejected"].includes(decision)) {
    return res.status(400).json({ error: "decision must be 'approved' or 'rejected'" });
  }
  try {
    const [[request]] = await pool.query(`SELECT * FROM upgrade_requests WHERE request_id = ?`, [req.params.id]);
    if (!request) return res.status(404).json({ error: "Request not found" });

    await pool.query(`UPDATE upgrade_requests SET status = ?, resolved_at = NOW() WHERE request_id = ?`, [
      decision,
      req.params.id,
    ]);

    if (decision === "approved") {
      await pool.query(`UPDATE users SET role_id = 3 WHERE user_id = ?`, [request.user_id]);
    }
    await pool.query(`INSERT INTO notifications (user_id, message) VALUES (?, ?)`, [
      request.user_id,
      decision === "approved"
        ? "Your Premium Business upgrade request was approved! You can now launch a business."
        : "Your Premium Business upgrade request was declined.",
    ]);

    res.json({ message: `Request ${decision}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to resolve upgrade request" });
  }
});

// GET /api/admin/stats -> overview numbers for admin dashboard
router.get("/stats", async (req, res) => {
  const [[{ total_users }]] = await pool.query(`SELECT COUNT(*) AS total_users FROM users`);
  const [[{ total_tours }]] = await pool.query(`SELECT COUNT(*) AS total_tours FROM tour_events`);
  const [[{ total_businesses }]] = await pool.query(`SELECT COUNT(*) AS total_businesses FROM businesses`);
  const [[{ total_expenditure }]] = await pool.query(`SELECT COALESCE(SUM(amount),0) AS total_expenditure FROM expenses`);
  res.json({ total_users, total_tours, total_businesses, total_expenditure });
});

// GET /api/admin/audit -> audit log
router.get("/audit", async (req, res) => {
  const [rows] = await pool.query(`SELECT * FROM audit_log ORDER BY changed_at DESC LIMIT 100`);
  res.json(rows);
});

module.exports = router;
