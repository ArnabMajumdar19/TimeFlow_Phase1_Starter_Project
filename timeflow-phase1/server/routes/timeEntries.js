
const express = require("express");
const router = express.Router();
const pool = require("../db");

// Temporary development user.
// Authentication will replace this in Phase 5.
const DEV_USER_ID = Number(process.env.DEV_USER_ID || 1);

// Helper: validate positive database IDs
function isValidId(id) {
  return Number.isSafeInteger(id) && id > 0;
}

// Helper: validate timestamps
function isValidDate(value) {
  return value === null ||
    value === undefined ||
    (!Number.isNaN(Date.parse(value)));
}

// Helper: resolve a project ID or project name
async function resolveProject(client, projectId, projectName) {
  if (projectId !== undefined && projectId !== null && projectId !== "") {
    const id = Number(projectId);

    if (!isValidId(id)) {
      throw new Error("INVALID_PROJECT_ID");
    }

    const result = await client.query(
      `SELECT id, name
       FROM projects
       WHERE id = $1
         AND user_id = $2
         AND is_active = TRUE`,
      [id, DEV_USER_ID]
    );

    if (result.rows.length === 0) {
      throw new Error("PROJECT_NOT_FOUND");
    }

    return result.rows[0];
  }

  if (typeof projectName === "string" && projectName.trim()) {
    const name = projectName.trim();

    if (name.length > 200) {
      throw new Error("INVALID_PROJECT_NAME");
    }

    const existing = await client.query(
      `SELECT id, name
       FROM projects
       WHERE user_id = $1
         AND LOWER(name) = LOWER($2)`,
      [DEV_USER_ID, name]
    );

    if (existing.rows.length > 0) {
      const project = existing.rows[0];

      if (project.is_active === false) {
        await client.query(
          `UPDATE projects
           SET is_active = TRUE,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $1 AND user_id = $2`,
          [project.id, DEV_USER_ID]
        );
      }

      return project;
    }

    const created = await client.query(
      `INSERT INTO projects (user_id, name)
       VALUES ($1, $2)
       RETURNING id, name`,
      [DEV_USER_ID, name]
    );

    return created.rows[0];
  }

  return null;
}

// GET: Retrieve active time entries
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
          id,
          user_id,
          project_id,
          project_name_snapshot,
          description,
          start_time,
          end_time,
          duration_seconds,
          created_at,
          updated_at
       FROM time_entries
       WHERE user_id = $1
         AND is_deleted = FALSE
       ORDER BY start_time DESC NULLS LAST`,
      [DEV_USER_ID]
    );

    res.json(result.rows);
  } catch (error) {
    console.error("GET time entries error:", error);

    res.status(500).json({
      message: "Failed to retrieve time entries"
    });
  }
});

// POST: Create a time entry
router.post("/", async (req, res) => {
  const client = await pool.connect();

  try {
    const {
      project_id,
      project_name,
      description,
      start_time,
      end_time,
      duration_seconds
    } = req.body;

    const cleanDescription =
      typeof description === "string" ? description.trim() : "";

    if (!cleanDescription &&
        !project_id &&
        !(typeof project_name === "string" && project_name.trim())) {
      return res.status(400).json({
        message: "Enter a description or project name"
      });
    }

    if (!isValidDate(start_time) || !isValidDate(end_time)) {
      return res.status(400).json({
        message: "Invalid start_time or end_time"
      });
    }

    if (start_time && end_time &&
        new Date(end_time) < new Date(start_time)) {
      return res.status(400).json({
        message: "End time cannot be earlier than start time"
      });
    }

    const duration = duration_seconds === undefined
      ? 0
      : Number(duration_seconds);

    if (!Number.isSafeInteger(duration) || duration < 0) {
      return res.status(400).json({
        message: "duration_seconds must be a non-negative integer"
      });
    }

    await client.query("BEGIN");

    const project = await resolveProject(
      client,
      project_id,
      project_name
    );

    const result = await client.query(
      `INSERT INTO time_entries (
          user_id,
          project_id,
          project_name_snapshot,
          description,
          start_time,
          end_time,
          duration_seconds
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        DEV_USER_ID,
        project ? project.id : null,
        project ? project.name : null,
        cleanDescription || null,
        start_time || new Date().toISOString(),
        end_time || null,
        duration
      ]
    );

    await client.query("COMMIT");

    res.status(201).json({
      message: "Time entry created successfully",
      entry: result.rows[0]
    });
  } catch (error) {
    await client.query("ROLLBACK");

    if (error.message === "INVALID_PROJECT_ID" ||
        error.message === "INVALID_PROJECT_NAME") {
      return res.status(400).json({
        message: "Invalid project information"
      });
    }

    if (error.message === "PROJECT_NOT_FOUND") {
      return res.status(404).json({
        message: "Active project not found for this user"
      });
    }

    console.error("POST time entry error:", error);

    res.status(500).json({
      message: "Failed to create time entry"
    });
  } finally {
    client.release();
  }
});

// PUT: Update a time entry
router.put("/:id", async (req, res) => {
  const client = await pool.connect();

  try {
    const entryId = Number(req.params.id);

    if (!isValidId(entryId)) {
      return res.status(400).json({
        message: "Invalid time entry ID"
      });
    }

    const {
      project_id,
      project_name,
      description,
      start_time,
      end_time,
      duration_seconds
    } = req.body;

    await client.query("BEGIN");

    const existing = await client.query(
      `SELECT *
       FROM time_entries
       WHERE id = $1
         AND user_id = $2
         AND is_deleted = FALSE`,
      [entryId, DEV_USER_ID]
    );

    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        message: "Time entry not found"
      });
    }

    const current = existing.rows[0];

    let project = {
      id: current.project_id,
      name: current.project_name_snapshot
    };

    if (project_id !== undefined || project_name !== undefined) {
      project = await resolveProject(
        client,
        project_id,
        project_name
      );
    }

    const newDescription = description === undefined
      ? current.description
      : (typeof description === "string" ? description.trim() : "");

    if (!newDescription && !project) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "A description or project is required"
      });
    }

    const newStart = start_time === undefined
      ? current.start_time
      : start_time;

    const newEnd = end_time === undefined
      ? current.end_time
      : end_time;

    if (!isValidDate(newStart) || !isValidDate(newEnd)) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Invalid start_time or end_time"
      });
    }

    if (newStart && newEnd &&
        new Date(newEnd) < new Date(newStart)) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "End time cannot be earlier than start time"
      });
    }

    const duration = duration_seconds === undefined
      ? current.duration_seconds
      : Number(duration_seconds);

    if (!Number.isSafeInteger(duration) || duration < 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Invalid duration_seconds"
      });
    }

    const result = await client.query(
      `UPDATE time_entries
       SET project_id = $1,
           project_name_snapshot = $2,
           description = $3,
           start_time = $4,
           end_time = $5,
           duration_seconds = $6,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $7
         AND user_id = $8
         AND is_deleted = FALSE
       RETURNING *`,
      [
        project ? project.id : null,
        project ? project.name : null,
        newDescription || null,
        newStart,
        newEnd,
        duration,
        entryId,
        DEV_USER_ID
      ]
    );

    await client.query("COMMIT");

    res.json({
      message: "Time entry updated successfully",
      entry: result.rows[0]
    });
  } catch (error) {
    await client.query("ROLLBACK");

    if (error.message === "INVALID_PROJECT_ID" ||
        error.message === "INVALID_PROJECT_NAME") {
      return res.status(400).json({
        message: "Invalid project information"
      });
    }

    if (error.message === "PROJECT_NOT_FOUND") {
      return res.status(404).json({
        message: "Active project not found for this user"
      });
    }

    console.error("PUT time entry error:", error);

    res.status(500).json({
      message: "Failed to update time entry"
    });
  } finally {
    client.release();
  }
});

// DELETE: Soft-delete a time entry
router.delete("/:id", async (req, res) => {
  try {
    const entryId = Number(req.params.id);

    if (!isValidId(entryId)) {
      return res.status(400).json({
        message: "Invalid time entry ID"
      });
    }

    const result = await pool.query(
      `UPDATE time_entries
       SET is_deleted = TRUE,
           deleted_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
         AND user_id = $2
         AND is_deleted = FALSE
       RETURNING id, user_id, description, project_name_snapshot`,
      [entryId, DEV_USER_ID]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Active time entry not found"
      });
    }

    res.json({
      message: "Time entry deleted successfully. Database record preserved.",
      entry: result.rows[0]
    });
  } catch (error) {
    console.error("DELETE time entry error:", error);

    res.status(500).json({
      message: "Failed to delete time entry"
    });
  }
});

module.exports = router;
