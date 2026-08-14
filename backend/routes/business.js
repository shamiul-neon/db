const express = require("express");
const pool = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

// POST /api/business/upgrade-request -> Standard user requests Premium Business access
router.post("/upgrade-request", async (req, res) => {
  const { plan } = req.body;
  if (!["monthly", "yearly"].includes(plan)) {
    return res.status(400).json({ error: "plan must be 'monthly' or 'yearly'" });
  }
  if (req.user.role_name !== "standard") {
    return res.status(400).json({ error: "Your account doesn't need an upgrade request." });
  }
  try {
    const [result] = await pool.query(
      `INSERT INTO upgrade_requests (user_id, plan) VALUES (?, ?)`,
      [req.user.user_id, plan]
    );
    const [admins] = await pool.query(`SELECT user_id FROM users WHERE role_id = 1`);
    for (const a of admins) {
      await pool.query(
        `INSERT INTO notifications (user_id, message) VALUES (?, ?)`,
        [a.user_id, `A user requested a ${plan} Premium Business upgrade. Review it in the admin panel.`]
      );
    }
    res.status(201).json({ message: "Upgrade request sent — an admin will review it shortly.", request_id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to send upgrade request" });
  }
});

// GET /api/business -> businesses the user belongs to
router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT b.*, bp.total_investment, bp.total_profit, bp.total_expense, bp.member_count
       FROM businesses b
       JOIN business_members bm ON bm.business_id = b.business_id
       JOIN vw_business_performance bp ON bp.business_id = b.business_id
       WHERE bm.user_id = ?`,
      [req.user.user_id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch businesses" });
  }
});

// POST /api/business -> create a business (premium_business or admin only)
router.post("/", authorize("premium_business", "admin"), async (req, res) => {
  const { business_name, description } = req.body;
  if (!business_name) return res.status(400).json({ error: "business_name is required" });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO businesses (business_name, owner_id, description) VALUES (?, ?, ?)`,
      [business_name, req.user.user_id, description || null]
    );
    await conn.query(
      `INSERT INTO business_members (business_id, user_id, role_in_business) VALUES (?, ?, 'owner')`,
      [result.insertId, req.user.user_id]
    );
    await conn.commit();
    res.status(201).json({ message: "Business created", business_id: result.insertId });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: "Failed to create business" });
  } finally {
    conn.release();
  }
});

// POST /api/business/:id/transaction -> log investment / profit / expense
router.post("/:id/transaction", authorize("premium_business", "admin"), async (req, res) => {
  const { txn_type, amount, note } = req.body;
  if (!["investment", "profit", "expense"].includes(txn_type) || !amount) {
    return res.status(400).json({ error: "Valid txn_type and amount are required" });
  }
  try {
    await pool.query(
      `INSERT INTO business_transactions (business_id, user_id, txn_type, amount, note) VALUES (?, ?, ?, ?, ?)`,
      [req.params.id, req.user.user_id, txn_type, amount, note || null]
    );
    res.status(201).json({ message: "Transaction recorded" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to record transaction" });
  }
});

// GET /api/business/:id -> business detail dashboard
router.get("/:id", async (req, res) => {
  try {
    const [[biz]] = await pool.query(`SELECT * FROM businesses WHERE business_id = ?`, [req.params.id]);
    if (!biz) return res.status(404).json({ error: "Business not found" });

    const [members] = await pool.query(
      `SELECT u.full_name, bm.role_in_business FROM business_members bm JOIN users u ON u.user_id = bm.user_id WHERE bm.business_id = ?`,
      [req.params.id]
    );
    const [txns] = await pool.query(
      `SELECT bt.*, u.full_name FROM business_transactions bt JOIN users u ON u.user_id = bt.user_id WHERE bt.business_id = ? ORDER BY txn_date DESC`,
      [req.params.id]
    );
    const [[perf]] = await pool.query(`SELECT * FROM vw_business_performance WHERE business_id = ?`, [req.params.id]);

    res.json({ ...biz, members, transactions: txns, performance: perf });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch business" });
  }
});

module.exports = router;
