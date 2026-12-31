
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const pool = require("./db");
const projectRoutes = require("./routes/projects");
const timeEntryRoutes = require("./routes/timeEntries");
const attendanceRoutes = require("./routes/attendance");

const app = express();

app.use(cors());
app.use(express.json());

// Welcome API
app.get("/", (req, res) => {
  res.json({
    message: "TimeFlow Backend is running successfully!",
    status: "success"
  });
});

// Database connection test
app.get("/api/test-db", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT current_database() AS database"
    );

    res.json({
      message: "PostgreSQL connected successfully!",
      database: result.rows[0].database,
      status: "success"
    });
  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      message: "Database connection failed",
      status: "error"
    });
  }
});

// Project APIs
app.use("/api/projects", projectRoutes);

// Time Entry APIs
app.use("/api/time-entries", timeEntryRoutes);
app.use("/api/attendance", attendanceRoutes);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`TimeFlow server running on port ${PORT}`);
});
