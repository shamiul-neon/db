const express = require("express");
const pool = require("../config/db");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L to avoid confusion

function generateCode(length = 6) {
  let code = "";
  for (let i = 0; i < length; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}

async function uniqueJoinCode(conn) {
  for (let i = 0; i < 10; i++) {
    const code = generateCode();
    const [rows] = await conn.query(`SELECT tour_id FROM tour_events WHERE join_code = ?`, [code]);
    if (rows.length === 0) return code;
  }
  throw new Error("Could not generate a unique join code, try again");
}

// Auto-derive planning/ongoing from today's date; completed/cancelled are
// manual, creator-set terminal states and are never overridden here.
function computeStatus(row) {
  if (row.status === "completed" || row.status === "cancelled") return row.status;
  const today = new Date().toISOString().slice(0, 10);
  if (today < row.start_date) return "planning";
  if (today >= row.start_date && today <= row.end_date) return "ongoing";
  return "ongoing"; // past end date but the creator hasn't closed it out yet
}

// Returns true if any due tied to this tour's expenses is not yet approved —
// used to block closing out or deleting a tour while money is still owed.
async function hasUnsettledDues(tourId) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS cnt FROM dues d
     JOIN expenses e ON e.expense_id = d.expense_id
     WHERE e.tour_id = ? AND d.status <> 'approved'`,
    [tourId]
  );
  return row.cnt > 0;
}

// GET /api/tours  -> tours the logged-in user is a member of
router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.*, (SELECT COUNT(*) FROM tour_members tm WHERE tm.tour_id = t.tour_id) AS member_count
       FROM tour_events t
       JOIN tour_members m ON m.tour_id = t.tour_id
       WHERE m.user_id = ?
       ORDER BY t.start_date DESC`,
      [req.user.user_id]
    );
    res.json(rows.map((r) => ({ ...r, status: computeStatus(r) })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch tours" });
  }
});

// POST /api/tours  -> create a new tour event (creator auto-joins, gets a join_code)
router.post("/", async (req, res) => {
  const { tour_name, destination, start_date, end_date } = req.body;
  if (!tour_name || !destination || !start_date || !end_date) {
    return res.status(400).json({ error: "tour_name, destination, start_date, end_date are required" });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const join_code = await uniqueJoinCode(conn);
    const [result] = await conn.query(
      `INSERT INTO tour_events (tour_name, destination, join_code, start_date, end_date, created_by) VALUES (?, ?, ?, ?, ?, ?)`,
      [tour_name, destination, join_code, start_date, end_date, req.user.user_id]
    );
    await conn.query(`INSERT INTO tour_members (tour_id, user_id) VALUES (?, ?)`, [result.insertId, req.user.user_id]);
    await conn.commit();
    res.status(201).json({ message: "Tour created", tour_id: result.insertId, join_code });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: "Failed to create tour" });
  } finally {
    conn.release();
  }
});

// POST /api/tours/join-by-code  -> join a tour using its shared invite code
router.post("/join-by-code", async (req, res) => {
  const { join_code } = req.body;
  if (!join_code) return res.status(400).json({ error: "join_code is required" });
  try {
    const [[tour]] = await pool.query(`SELECT tour_id, tour_name FROM tour_events WHERE join_code = ?`, [
      join_code.trim().toUpperCase(),
    ]);
    if (!tour) return res.status(404).json({ error: "No tour found with that code" });

    await pool.query(`INSERT IGNORE INTO tour_members (tour_id, user_id) VALUES (?, ?)`, [
      tour.tour_id,
      req.user.user_id,
    ]);
    res.json({ message: `Joined "${tour.tour_name}"`, tour_id: tour.tour_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to join tour" });
  }
});

// GET /api/tours/:id  -> single tour detail with members
router.get("/:id", async (req, res) => {
  try {
    const [[tour]] = await pool.query(`SELECT * FROM tour_events WHERE tour_id = ?`, [req.params.id]);
    if (!tour) return res.status(404).json({ error: "Tour not found" });

    const [members] = await pool.query(
      `SELECT u.user_id, u.full_name, u.email, u.phone_no, u.mobile_banking_provider, u.mobile_banking_no
       FROM tour_members tm JOIN users u ON u.user_id = tm.user_id WHERE tm.tour_id = ? ORDER BY u.full_name`,
      [req.params.id]
    );
    const [summary] = await pool.query(`SELECT * FROM vw_tour_expense_summary WHERE tour_id = ?`, [req.params.id]);

    res.json({ ...tour, status: computeStatus(tour), members, summary: summary[0] || null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch tour" });
  }
});

// PATCH /api/tours/:id/status  -> creator marks the tour completed or cancelled
router.patch("/:id/status", async (req, res) => {
  const { status } = req.body;
  if (!["completed", "cancelled"].includes(status)) {
    return res.status(400).json({ error: "status must be 'completed' or 'cancelled'" });
  }
  try {
    const [[tour]] = await pool.query(`SELECT created_by FROM tour_events WHERE tour_id = ?`, [req.params.id]);
    if (!tour) return res.status(404).json({ error: "Tour not found" });
    if (tour.created_by !== req.user.user_id && req.user.role_name !== "admin") {
      return res.status(403).json({ error: "Only the tour creator can change its status" });
    }
    if (status === "completed" && (await hasUnsettledDues(req.params.id))) {
      return res.status(400).json({
        error: "This tour still has unsettled dues — everyone must settle up and get approved before it can be marked completed.",
      });
    }
    await pool.query(`UPDATE tour_events SET status = ? WHERE tour_id = ?`, [status, req.params.id]);
    res.json({ message: `Tour marked as ${status}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update tour status" });
  }
});

// DELETE /api/tours/:id  -> creator or admin only; cascades to members/expenses/dues
router.delete("/:id", async (req, res) => {
  try {
    const [[tour]] = await pool.query(`SELECT created_by FROM tour_events WHERE tour_id = ?`, [req.params.id]);
    if (!tour) return res.status(404).json({ error: "Tour not found" });
    if (tour.created_by !== req.user.user_id && req.user.role_name !== "admin") {
      return res.status(403).json({ error: "Only the tour creator or an admin can delete this tour" });
    }
    if (await hasUnsettledDues(req.params.id)) {
      return res.status(400).json({
        error: "This tour still has unsettled dues — everyone must settle up and get approved before it can be deleted.",
      });
    }
    await pool.query(`DELETE FROM tour_events WHERE tour_id = ?`, [req.params.id]);
    res.json({ message: "Tour deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete tour" });
  }
});

// POST /api/tours/:id/members  -> creator adds a member by email
router.post("/:id/members", async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "email is required" });
  try {
    const [[tour]] = await pool.query(`SELECT created_by FROM tour_events WHERE tour_id = ?`, [req.params.id]);
    if (!tour) return res.status(404).json({ error: "Tour not found" });
    if (tour.created_by !== req.user.user_id) {
      return res.status(403).json({ error: "Only the tour creator can add members" });
    }
    const [[person]] = await pool.query(`SELECT user_id, full_name FROM users WHERE email = ?`, [email.trim()]);
    if (!person) return res.status(404).json({ error: "No Expensio account found with that email" });

    await pool.query(`INSERT IGNORE INTO tour_members (tour_id, user_id) VALUES (?, ?)`, [
      req.params.id,
      person.user_id,
    ]);
    res.status(201).json({ message: `${person.full_name} added to the tour` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to add member" });
  }
});

// DELETE /api/tours/:id/members/:userId  -> creator removes a member (not themselves)
router.delete("/:id/members/:userId", async (req, res) => {
  try {
    const [[tour]] = await pool.query(`SELECT created_by FROM tour_events WHERE tour_id = ?`, [req.params.id]);
    if (!tour) return res.status(404).json({ error: "Tour not found" });
    if (tour.created_by !== req.user.user_id) {
      return res.status(403).json({ error: "Only the tour creator can remove members" });
    }
    if (Number(req.params.userId) === tour.created_by) {
      return res.status(400).json({ error: "The tour creator can't be removed" });
    }
    await pool.query(`DELETE FROM tour_members WHERE tour_id = ? AND user_id = ?`, [req.params.id, req.params.userId]);
    res.json({ message: "Member removed" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to remove member" });
  }
});

module.exports = router;
