const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

// GET /api/expenses/tour/:tourId -> all expenses for a tour
router.get("/tour/:tourId", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT e.*, u.full_name AS paid_by_name
       FROM expenses e JOIN users u ON u.user_id = e.paid_by
       WHERE e.tour_id = ? ORDER BY e.expense_date DESC`,
      [req.params.tourId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch expenses" });
  }
});

// POST /api/expenses -> add a new expense; auto-splits dues via stored procedure
router.post("/", async (req, res) => {
  const { tour_id, title, amount } = req.body;
  if (!tour_id || !title || !amount) {
    return res.status(400).json({ error: "tour_id, title, amount are required" });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO expenses (tour_id, paid_by, title, amount) VALUES (?, ?, ?, ?)`,
      [tour_id, req.user.user_id, title, amount]
    );
    // trg_expense_insert_update_total automatically bumps tour_events.total_expenditure
    await conn.query(`CALL sp_split_expense(?)`, [result.insertId]);
    await conn.commit();
    res.status(201).json({ message: "Expense added and split among members", expense_id: result.insertId });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: "Failed to add expense" });
  } finally {
    conn.release();
  }
});

// GET /api/expenses/dues/mine -> dues where I owe or am owed
router.get("/dues/mine", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT d.*, e.title, e.tour_id,
              ower.full_name AS owed_by_name,
              payee.full_name AS owed_to_name,
              payee.phone_no AS owed_to_phone,
              payee.mobile_banking_provider AS owed_to_provider,
              payee.mobile_banking_no AS owed_to_banking_no
       FROM dues d
       JOIN expenses e ON e.expense_id = d.expense_id
       JOIN users ower ON ower.user_id = d.owed_by
       JOIN users payee ON payee.user_id = d.owed_to
       WHERE d.owed_by = ? OR d.owed_to = ?
       ORDER BY d.updated_at DESC`,
      [req.user.user_id, req.user.user_id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch dues" });
  }
});

// POST /api/expenses/dues/:id/request -> ower asks payee to approve settlement
router.post("/dues/:id/request", async (req, res) => {
  try {
    await pool.query(`CALL sp_request_due_approval(?)`, [req.params.id]);
    res.json({ message: "Settlement request sent" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to send request" });
  }
});

// POST /api/expenses/dues/:id/approve -> payee approves; runs inside a DB transaction
router.post("/dues/:id/approve", async (req, res) => {
  try {
    await pool.query(`CALL sp_settle_due(?, ?)`, [req.params.id, req.user.user_id]);
    res.json({ message: "Due approved and marked settled" });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.sqlMessage || "Failed to approve due" });
  }
});

module.exports = router;
