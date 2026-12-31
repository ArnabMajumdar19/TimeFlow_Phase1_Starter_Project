const express = require("express");
const router = express.Router();
const pool = require("../db");

const DEV_USER_ID = Number(process.env.DEV_USER_ID);
if (!Number.isSafeInteger(DEV_USER_ID) || DEV_USER_ID <= 0) {
  throw new Error("Invalid DEV_USER_ID. Check your server/.env configuration.");
}

const TIME_ZONE = "Asia/Kolkata";
function todayInIndia() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}
function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}
function toTimestamp(date, time) {
  if (!time) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return undefined;
  return `${date}T${time}:00+05:30`;
}

router.get("/", async (req, res) => {
  try {
    const today = todayInIndia();
    const result = await pool.query(
      `SELECT id, attendance_date, check_in, check_out, total_seconds, status
       FROM attendance WHERE user_id = $1
       AND attendance_date >= CURRENT_DATE - INTERVAL '364 days'
       ORDER BY attendance_date DESC`, [DEV_USER_ID]
    );
    res.json({ today: result.rows.find(row => String(row.attendance_date).slice(0, 10) === today) || null, history: result.rows });
  } catch (error) {
    console.error("Attendance fetch error:", error);
    res.status(500).json({ message: "Could not load attendance records." });
  }
});

router.post("/check-in", async (req, res) => {
  try {
    const date = todayInIndia();
    const result = await pool.query(
      `INSERT INTO attendance (user_id, attendance_date, check_in, status)
       VALUES ($1, $2, CURRENT_TIMESTAMP, 'checked_in')
       ON CONFLICT (user_id, attendance_date) DO UPDATE
       SET check_in = CASE WHEN attendance.check_in IS NULL THEN CURRENT_TIMESTAMP ELSE attendance.check_in END,
           status = CASE WHEN attendance.check_in IS NULL THEN 'checked_in' ELSE attendance.status END,
           updated_at = CURRENT_TIMESTAMP
       WHERE attendance.check_in IS NULL AND attendance.check_out IS NULL
       RETURNING *`, [DEV_USER_ID, date]
    );
    if (!result.rows.length) return res.status(409).json({ message: "Attendance is already recorded for today. Use manual attendance to correct it." });
    res.json({ message: "Check-in recorded.", attendance: result.rows[0] });
  } catch (error) {
    console.error("Check-in error:", error);
    res.status(500).json({ message: "Could not record check-in." });
  }
});

router.post("/check-out", async (req, res) => {
  try {
    const date = todayInIndia();
    const result = await pool.query(
      `UPDATE attendance SET check_out = CURRENT_TIMESTAMP,
       total_seconds = GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - check_in))))::INTEGER,
       status = 'checked_out', updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND attendance_date = $2 AND check_in IS NOT NULL AND check_out IS NULL
       RETURNING *`, [DEV_USER_ID, date]
    );
    if (!result.rows.length) return res.status(400).json({ message: "No active check-in found for today." });
    res.json({ message: "Check-out recorded.", attendance: result.rows[0] });
  } catch (error) {
    console.error("Check-out error:", error);
    res.status(500).json({ message: "Could not record check-out." });
  }
});

// Create or correct attendance for a selected date using manually entered times.
router.post("/manual", async (req, res) => {
  const { attendance_date: date, check_in: checkInTime, check_out: checkOutTime } = req.body || {};
  if (!validDate(date) || date > todayInIndia()) {
    return res.status(400).json({ message: "Choose a valid attendance date that is not in the future." });
  }
  if (!checkInTime || !checkOutTime) {
    return res.status(400).json({ message: "Enter both check-in and check-out times." });
  }
  const checkIn = toTimestamp(date, checkInTime);
  const checkOut = toTimestamp(date, checkOutTime);
  if (checkIn === undefined || checkOut === undefined || checkOutTime <= checkInTime) {
    return res.status(400).json({ message: "Check-out time must be later than check-in time on the selected date." });
  }
  try {
    const result = await pool.query(
      `INSERT INTO attendance (user_id, attendance_date, check_in, check_out, total_seconds, status)
       VALUES ($1, $2, $3::timestamptz, $4::timestamptz,
         GREATEST(0, FLOOR(EXTRACT(EPOCH FROM ($4::timestamptz - $3::timestamptz))))::INTEGER, 'checked_out')
       ON CONFLICT (user_id, attendance_date) DO UPDATE SET
         check_in = EXCLUDED.check_in, check_out = EXCLUDED.check_out,
         total_seconds = EXCLUDED.total_seconds, status = 'checked_out', updated_at = CURRENT_TIMESTAMP
       RETURNING *`, [DEV_USER_ID, date, checkIn, checkOut]
    );
    res.json({ message: "Manual attendance saved successfully.", attendance: result.rows[0] });
  } catch (error) {
    console.error("Manual attendance error:", error);
    res.status(500).json({ message: "Could not save manual attendance." });
  }
});

module.exports = router;
