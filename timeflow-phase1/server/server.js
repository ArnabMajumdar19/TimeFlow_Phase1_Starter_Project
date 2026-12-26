
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const pool = require("./db");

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

// Database connection test API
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
    console.error("Database connection failed:", error.message);

    res.status(500).json({
      message: "Database connection failed",
      error: error.message,
      status: "error"
    });
  }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`TimeFlow server running on port ${PORT}`);
});
