// api/auth-helper.js — shared session validation for CommonJS API handlers
const { neon } = require('@neondatabase/serverless');

const sql = neon(process.env.DATABASE_URL);

async function getAuthenticatedUser(req) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : authHeader.trim();

  if (!token) return null;

  const rows = await sql`
    SELECT u.id AS user_id, u.user_name, u.email
    FROM user_sessions s
    JOIN ipl_users u ON u.id = s.user_id
    WHERE s.session_token = ${token}
      AND s.expires_at > NOW()
    LIMIT 1
  `;

  return rows.length ? rows[0] : null;
}

module.exports = { getAuthenticatedUser };
