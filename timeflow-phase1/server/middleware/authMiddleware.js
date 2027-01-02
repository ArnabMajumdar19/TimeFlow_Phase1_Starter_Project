const jwt = require("jsonwebtoken");

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: "Authentication required. Please log in." });
  }

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      console.error("JWT_SECRET is missing or too short.");
      return res.status(500).json({ message: "Authentication is not configured correctly." });
    }

    const decoded = jwt.verify(token, secret);
    if (!decoded.id) {
      return res.status(401).json({ message: "Invalid authentication token." });
    }

    req.user = { id: String(decoded.id), email: decoded.email };
    return next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired authentication token." });
  }
}

module.exports = authenticateToken;
