
const express = require("express");
const router = express.Router();
const pool = require("../db");
const authenticateToken = require("../middleware/authMiddleware");

// Every project operation is scoped to the authenticated user.
router.use(authenticateToken);

// GET: Display active projects
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, is_active, created_at
       FROM projects
       WHERE user_id = $1 AND is_active = TRUE
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch projects" });
  }
});

// POST: Create a project
router.post("/", async (req, res) => {
  try {
    const name = req.body.name?.trim();

    if (!name) {
      return res.status(400).json({
        message: "Project name is required"
      });
    }

    if (name.length > 200) {
      return res.status(400).json({
        message: "Project name cannot exceed 200 characters"
      });
    }

    // Check whether this project already exists
    const existing = await pool.query(
      `SELECT id, name, is_active
       FROM projects
       WHERE user_id = $1 AND LOWER(name) = LOWER($2)`,
      [req.user.id, name]
    );

    if (existing.rows.length > 0) {
      const project = existing.rows[0];

      // Reactivate an existing inactive project
      const updated = await pool.query(
        `UPDATE projects
         SET is_active = TRUE, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND user_id = $2
         RETURNING *`,
        [project.id, req.user.id]
      );

      return res.json({
        message: "Existing project activated",
        project: updated.rows[0]
      });
    }

    const result = await pool.query(
      `INSERT INTO projects (user_id, name)
       VALUES ($1, $2)
       RETURNING *`,
      [req.user.id, name]
    );

    res.status(201).json({
      message: "Project created successfully",
      project: result.rows[0]
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to create project" });
  }
});

// PUT: Update project name and keep existing time-entry snapshots in sync
router.put("/:id", async (req, res) => {
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    const projectId = Number(req.params.id);
    const name = req.body.name?.trim();

    if (!Number.isSafeInteger(projectId) || projectId <= 0) {
      return res.status(400).json({ message: "Invalid project ID" });
    }

    if (!name || name.length > 200) {
      return res.status(400).json({
        message: "A valid project name is required"
      });
    }

    await client.query("BEGIN");
    transactionStarted = true;

    const result = await client.query(
      `UPDATE projects
       SET name = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND user_id = $3 AND is_active = TRUE
       RETURNING *`,
      [name, projectId, req.user.id]
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return res.status(404).json({ message: "Project not found" });
    }

    // Keep historical entries displaying the renamed project.
    await client.query(
      `UPDATE time_entries
       SET project_name_snapshot = $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE project_id = $2
         AND user_id = $3
         AND is_deleted = FALSE`,
      [name, projectId, req.user.id]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    res.json({
      message: "Project updated successfully",
      project: result.rows[0]
    });
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    if (error.code === "23505") {
      return res.status(409).json({
        message: "A project with this name already exists"
      });
    }

    console.error(error);
    res.status(500).json({ message: "Failed to update project" });
  } finally {
    client.release();
  }
});

// DELETE: Soft-delete a project
router.delete("/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.id);

    if (!Number.isSafeInteger(projectId) || projectId <= 0) {
      return res.status(400).json({
        message: "Invalid project ID"
      });
    }

    const result = await pool.query(
      `UPDATE projects
       SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND user_id = $2 AND is_active = TRUE
       RETURNING id, name`,
      [projectId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Active project not found"
      });
    }

    res.json({
      message: "Project deactivated successfully. Database record preserved.",
      project: result.rows[0]
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to deactivate project" });
  }
});

module.exports = router;
