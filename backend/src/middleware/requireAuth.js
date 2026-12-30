import { createHash } from 'node:crypto';
import { db } from '../db/database.js';

const SESSION_COOKIE = 'learnhub_session';

function sessionTokenFromRequest(request) {
  const cookie = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return cookie ? decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1)) : null;
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function requireAuth(request, response, next) {
  const token = sessionTokenFromRequest(request);
  if (!token) {
    response.status(401).json({ error: 'Sign in to continue.' });
    return;
  }

  const session = db.prepare(`
    SELECT users.id, users.email, users.name, users.role, users.is_verified,
      users.school, users.form, users.department, users.registration_number,
      users.staff_number, users.phone, users.subjects, users.bio, users.visibility,
      sessions.token_hash
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(hashSessionToken(token), Date.now());

  if (!session) {
    response.status(401).json({ error: 'Your session has expired. Sign in again.' });
    return;
  }

  request.user = {
    id: session.id,
    email: session.email,
    name: session.name,
    role: session.role,
    isVerified: Boolean(session.is_verified),
    school: session.school,
    form: session.form,
    department: session.department,
    registrationNumber: session.registration_number,
    staffNumber: session.staff_number,
    phone: session.phone,
    subjects: session.subjects,
    bio: session.bio,
    visibility: session.visibility,
  };
  next();
}

export function requireRole(...allowedRoles) {
  return (request, response, next) => {
    if (!request.user || !allowedRoles.includes(request.user.role)) {
      response.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export { SESSION_COOKIE };
