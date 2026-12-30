import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import { db } from '../db/database.js';
import { env } from '../config/env.js';
import { hashSessionToken, requireAuth, requireRole, SESSION_COOKIE } from '../middleware/requireAuth.js';
import { isEmailDeliveryConfigured, sendPasswordResetEmail } from '../services/email.js';

const scrypt = promisify(scryptCallback);
const router = Router();
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const PASSWORD_HASH_BYTES = 64;
const OAUTH_STATE_COOKIE = 'learnhub_oauth_state';

function oauthCredentials(provider) {
  if (provider === 'google') {
    return { clientId: env.googleClientId, clientSecret: env.googleClientSecret };
  }
  if (provider === 'facebook') {
    return { clientId: env.facebookAppId, clientSecret: env.facebookAppSecret };
  }
  return null;
}

function oauthCallbackUrl(provider) {
  return new URL(`/api/auth/oauth/${provider}/callback`, env.apiPublicOrigin).toString();
}

function appendSetCookie(response, cookie) {
  const existing = response.getHeader('Set-Cookie');
  response.setHeader('Set-Cookie', existing
    ? [...(Array.isArray(existing) ? existing : [existing]), cookie]
    : cookie);
}

function setOAuthStateCookie(response, state) {
  const secure = env.nodeEnv === 'production' ? '; Secure' : '';
  appendSetCookie(response, `${OAUTH_STATE_COOKIE}=${encodeURIComponent(state)}; HttpOnly; SameSite=Lax; Path=/api/auth/oauth; Max-Age=600${secure}`);
}

function clearOAuthStateCookie(response) {
  const secure = env.nodeEnv === 'production' ? '; Secure' : '';
  appendSetCookie(response, `${OAUTH_STATE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/api/auth/oauth; Max-Age=0${secure}`);
}

function oauthStateFromRequest(request) {
  const cookie = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${OAUTH_STATE_COOKIE}=`));
  return cookie ? decodeURIComponent(cookie.slice(OAUTH_STATE_COOKIE.length + 1)) : '';
}

function oauthErrorRedirect(response, reason) {
  const url = new URL('/login', env.clientOrigin);
  url.searchParams.set('socialError', reason);
  response.redirect(url.toString());
}

async function readProviderJson(response) {
  if (!response.ok) throw new Error('Social provider request failed.');
  const value = await response.json();
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Social provider returned invalid data.');
  }
  return value;
}

async function getSocialIdentity(provider, code) {
  const credentials = oauthCredentials(provider);
  const redirectUri = oauthCallbackUrl(provider);
  if (provider === 'google') {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(10000),
    });
    const tokenData = await readProviderJson(tokenResponse);
    if (typeof tokenData.access_token !== 'string') throw new Error('Google did not return an access token.');
    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    const profile = await readProviderJson(profileResponse);
    if (profile.email_verified !== true) throw new Error('Google account email is not verified.');
    return {
      providerUserId: profile.sub,
      email: profile.email,
      name: profile.name,
    };
  }

  const tokenUrl = new URL('https://graph.facebook.com/oauth/access_token');
  tokenUrl.search = new URLSearchParams({
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret,
    redirect_uri: redirectUri,
    code,
  }).toString();
  const tokenResponse = await fetch(tokenUrl, { signal: AbortSignal.timeout(10000) });
  const tokenData = await readProviderJson(tokenResponse);
  if (typeof tokenData.access_token !== 'string') throw new Error('Facebook did not return an access token.');
  const profileUrl = new URL('https://graph.facebook.com/me');
  profileUrl.search = new URLSearchParams({
    fields: 'id,name,email',
    access_token: tokenData.access_token,
  }).toString();
  const profileResponse = await fetch(profileUrl, { signal: AbortSignal.timeout(10000) });
  const profile = await readProviderJson(profileResponse);
  return {
    providerUserId: profile.id,
    email: profile.email,
    name: profile.name,
  };
}

function getOrCreateSocialUser(provider, identity) {
  const providerUserId = typeof identity.providerUserId === 'string' ? identity.providerUserId : '';
  const email = typeof identity.email === 'string' ? identity.email.trim().toLowerCase() : '';
  const name = typeof identity.name === 'string' ? identity.name.trim().slice(0, 100) : '';
  if (!providerUserId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
    throw new Error('The social account did not provide a verified name and email address.');
  }

  const linked = db.prepare(`
    SELECT users.* FROM social_accounts
    JOIN users ON users.id = social_accounts.user_id
    WHERE social_accounts.provider = ? AND social_accounts.provider_user_id = ?
  `).get(provider, providerUserId);
  if (linked) return linked;

  const matchingUser = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (matchingUser?.role === 'Admin') {
    throw new Error('Admin accounts must use the Admin sign-in form.');
  }
  const now = new Date().toISOString();
  const userId = matchingUser?.id || randomUUID();
  const transaction = db.transaction(() => {
    if (!matchingUser) {
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, password_salt, created_at, role, is_verified)
        VALUES (?, ?, ?, ?, ?, ?, 'Student', 1)
      `).run(
        userId,
        name,
        email,
        randomBytes(PASSWORD_HASH_BYTES).toString('hex'),
        randomBytes(16).toString('hex'),
        now,
      );
    }
    db.prepare(`
      INSERT INTO social_accounts (provider, provider_user_id, user_id, email, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(provider, providerUserId, userId, email, now);
  });
  transaction();
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
}

function publicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isVerified: Boolean(row.is_verified),
    school: row.school || 'Not specified',
    form: row.form || '',
    department: row.department || '',
    registrationNumber: row.registration_number || '',
    staffNumber: row.staff_number || '',
    phone: row.phone || '',
    subjects: row.subjects || '',
    bio: row.bio || '',
    visibility: row.visibility || 'Only me',
  };
}

function setSessionCookie(response, token) {
  const secure = env.nodeEnv === 'production' ? '; Secure' : '';
  appendSetCookie(response, `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DURATION_MS / 1000}${secure}`);
}

function clearSessionCookie(response) {
  const secure = env.nodeEnv === 'production' ? '; Secure' : '';
  appendSetCookie(response, `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

async function createSession(userId, response) {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(hashSessionToken(token), userId, now + SESSION_DURATION_MS, new Date(now).toISOString());
  setSessionCookie(response, token);
}

router.post('/register', async (request, response) => {
  const name = typeof request.body?.name === 'string' ? request.body.name.trim() : '';
  const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
  const password = typeof request.body?.password === 'string' ? request.body.password : '';
  const requestedRole = request.body?.role ?? 'Student';
  const role = requestedRole === 'Teacher' || requestedRole === 'Student' ? requestedRole : null;

  if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    response.status(400).json({ error: 'Enter a valid name and email address.' });
    return;
  }
  if (!role) {
    response.status(400).json({ error: 'Choose Student or Teacher. Admin accounts are provisioned separately.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    response.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  const salt = randomBytes(16);
  const passwordHash = await scrypt(password, salt, PASSWORD_HASH_BYTES);
  const user = {
    id: randomUUID(),
    name,
    email,
    role,
    is_verified: role === 'Student' ? 1 : 0,
    password_hash: passwordHash.toString('hex'),
    password_salt: salt.toString('hex'),
    created_at: new Date().toISOString(),
  };

  try {
    db.prepare(`
      INSERT INTO users (id, name, email, role, is_verified, password_hash, password_salt, created_at)
      VALUES (@id, @name, @email, @role, @is_verified, @password_hash, @password_salt, @created_at)
    `).run(user);
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      response.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });
      return;
    }
    throw error;
  }

  await createSession(user.id, response);
  response.status(201).json({ user: publicUser(user) });
});

async function authenticate(request, response, allowedRoles, errorMessage) {
  const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
  const password = typeof request.body?.password === 'string' ? request.body.password : '';
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

  if (!user || !password) {
    response.status(401).json({ error: errorMessage });
    return false;
  }

  const candidate = await scrypt(password, Buffer.from(user.password_salt, 'hex'), PASSWORD_HASH_BYTES);
  const expected = Buffer.from(user.password_hash, 'hex');
  if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) {
    response.status(401).json({ error: errorMessage });
    return false;
  }

  if (!allowedRoles.includes(user.role)) {
    response.status(403).json({ error: errorMessage });
    return false;
  }

  await createSession(user.id, response);
  response.json({ user: publicUser(user) });
  return true;
}

router.get('/oauth/:provider', (request, response) => {
  const { provider } = request.params;
  const credentials = oauthCredentials(provider);
  if (!credentials) {
    oauthErrorRedirect(response, 'provider_unavailable');
    return;
  }
  if (!credentials.clientId || !credentials.clientSecret) {
    oauthErrorRedirect(response, 'provider_unavailable');
    return;
  }

  const state = randomBytes(32).toString('base64url');
  setOAuthStateCookie(response, state);
  const authorizationUrl = provider === 'google'
    ? new URL('https://accounts.google.com/o/oauth2/v2/auth')
    : new URL('https://www.facebook.com/dialog/oauth');
  authorizationUrl.search = new URLSearchParams({
    client_id: credentials.clientId,
    redirect_uri: oauthCallbackUrl(provider),
    response_type: 'code',
    scope: provider === 'google' ? 'openid email profile' : 'email public_profile',
    state,
  }).toString();
  response.redirect(authorizationUrl.toString());
});

router.get('/oauth/:provider/callback', async (request, response) => {
  const { provider } = request.params;
  const credentials = oauthCredentials(provider);
  const suppliedState = typeof request.query.state === 'string' ? request.query.state : '';
  const savedState = oauthStateFromRequest(request);
  clearOAuthStateCookie(response);

  if (!credentials || !credentials.clientId || !credentials.clientSecret) {
    oauthErrorRedirect(response, 'provider_unavailable');
    return;
  }
  if (!savedState || !suppliedState
    || Buffer.byteLength(savedState) !== Buffer.byteLength(suppliedState)
    || !timingSafeEqual(Buffer.from(savedState), Buffer.from(suppliedState))) {
    oauthErrorRedirect(response, 'invalid_state');
    return;
  }
  if (request.query.error || typeof request.query.code !== 'string') {
    oauthErrorRedirect(response, 'cancelled');
    return;
  }

  try {
    const identity = await getSocialIdentity(provider, request.query.code);
    const user = getOrCreateSocialUser(provider, identity);
    await createSession(user.id, response);
    const successUrl = new URL('/login', env.clientOrigin);
    successUrl.searchParams.set('socialSuccess', '1');
    response.redirect(successUrl.toString());
  } catch (error) {
    console.error(`Social sign-in failed for ${provider}:`, error);
    oauthErrorRedirect(response, error.message.includes('Admin accounts') ? 'admin_account' : 'failed');
  }
});

router.post('/login', async (request, response) => {
  await authenticate(
    request,
    response,
    ['Student', 'Teacher'],
    'Unable to sign in here. Check your email or password',
  );
});

router.post('/admin/login', async (request, response) => {
  await authenticate(
    request,
    response,
    ['Admin'],
    'Unable to sign in to the Admin portal. Check your credentials.',
  );
});

router.post('/password/forgot', async (request, response) => {
  const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    response.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  const emailConfigured = isEmailDeliveryConfigured();
  if (!emailConfigured && env.nodeEnv !== 'development') {
    response.status(503).json({ error: 'Password reset email is not configured. Contact the Learn Hub administrator.' });
    return;
  }

  const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);
  let developmentResetUrl;
  if (user) {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = Date.now() + 30 * 60 * 1000;
    db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(user.id);
    db.prepare(`
      INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, created_at)
      VALUES (?, ?, ?, ?)
    `).run(tokenHash, user.id, expiresAt, new Date().toISOString());

    try {
      const resetUrl = new URL('/reset-password', env.clientOrigin);
      resetUrl.searchParams.set('token', token);
      if (emailConfigured) {
        await sendPasswordResetEmail(user.email, resetUrl.toString());
      } else {
        developmentResetUrl = resetUrl.toString();
      }
    } catch (error) {
      db.prepare('DELETE FROM password_reset_tokens WHERE token_hash = ?').run(tokenHash);
      throw error;
    }
  }

  response.status(202).json({
    message: emailConfigured
      ? 'If an account exists for that email, a password reset link has been sent.'
      : 'If an account exists for that email, use the development reset link below. It expires in 30 minutes.',
    ...(developmentResetUrl ? { resetUrl: developmentResetUrl } : {}),
  });
});

router.post('/password/reset', async (request, response) => {
  const token = typeof request.body?.token === 'string' ? request.body.token : '';
  const password = typeof request.body?.password === 'string' ? request.body.password : '';
  if (password.length < 8 || password.length > 128) {
    response.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }
  if (!token || token.length > 200) {
    response.status(400).json({ error: 'This password reset link is invalid or has expired.' });
    return;
  }

  const tokenHash = createHash('sha256').update(token).digest('hex');
  const reset = db.prepare(`
    SELECT user_id FROM password_reset_tokens
    WHERE token_hash = ? AND expires_at > ?
  `).get(tokenHash, Date.now());
  if (!reset) {
    response.status(400).json({ error: 'This password reset link is invalid or has expired.' });
    return;
  }

  const salt = randomBytes(16);
  const passwordHash = await scrypt(password, salt, PASSWORD_HASH_BYTES);
  const updatePassword = db.transaction(() => {
    db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
      .run(passwordHash.toString('hex'), salt.toString('hex'), reset.user_id);
    db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(reset.user_id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(reset.user_id);
  });
  updatePassword();
  clearSessionCookie(response);
  response.json({ message: 'Password updated. Sign in with your new password.' });
});

router.get('/me', requireAuth, (request, response) => {
  response.json({ user: request.user });
});

router.patch('/me/profile', requireAuth, (request, response) => {
  const input = request.body && typeof request.body === 'object' && !Array.isArray(request.body)
    ? request.body
    : {};
  const fields = {
    name: { column: 'name', max: 100 },
    school: { column: 'school', max: 160 },
    form: { column: 'form', max: 40 },
    department: { column: 'department', max: 100 },
    registrationNumber: { column: 'registration_number', max: 100 },
    staffNumber: { column: 'staff_number', max: 100 },
    phone: { column: 'phone', max: 40 },
    subjects: { column: 'subjects', max: 500 },
    bio: { column: 'bio', max: 500 },
    visibility: { column: 'visibility', max: 20 },
  };
  const entries = Object.entries(fields).filter(([key]) => Object.hasOwn(input, key));
  const hasEmail = Object.hasOwn(input, 'email');
  if (!entries.length && !hasEmail) {
    response.status(400).json({ error: 'Update at least one profile field.' });
    return;
  }
  if (hasEmail && request.user.role !== 'Admin') {
    response.status(403).json({ error: 'Only an Admin can change the account email address.' });
    return;
  }
  if (entries.some(([key, field]) => typeof input[key] !== 'string' || input[key].trim().length > field.max)) {
    response.status(400).json({ error: 'One or more profile fields are invalid or too long.' });
    return;
  }
  if (entries.some(([key]) => key === 'visibility') && !['My school', 'My class', 'Everyone', 'Only me'].includes(input.visibility)) {
    response.status(400).json({ error: 'Choose a valid profile visibility.' });
    return;
  }
  const updatedValues = Object.fromEntries(entries.map(([key, field]) => [field.column, input[key].trim()]));
  if (Object.hasOwn(updatedValues, 'name') && !updatedValues.name) {
    response.status(400).json({ error: 'Enter a name.' });
    return;
  }
  if (hasEmail) {
    if (typeof input.email !== 'string') {
      response.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    updatedValues.email = input.email.trim().toLowerCase();
    if (updatedValues.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updatedValues.email)) {
      response.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
  }

  const columns = Object.keys(updatedValues);
  const sql = `UPDATE users SET ${columns.map((column) => `${column} = @${column}`).join(', ')} WHERE id = @id`;
  try {
    db.prepare(sql).run({ ...updatedValues, id: request.user.id });
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      response.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    throw error;
  }

  const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(request.user.id);
  response.json({ user: publicUser(updatedUser) });
});

router.get('/users', requireAuth, requireRole('Admin'), (_request, response) => {
  const users = db.prepare(`
    SELECT id, name, email, role, is_verified AS isVerified, created_at AS createdAt
    FROM users
    ORDER BY created_at DESC
  `).all().map((user) => ({ ...user, isVerified: Boolean(user.isVerified) }));
  response.json({ users });
});

router.get('/users/:id/profile', requireAuth, (request, response) => {
  const user = db.prepare(`
    SELECT id, name, role, is_verified AS isVerified, school, form, department,
      subjects, bio, visibility
    FROM users
    WHERE id = ?
  `).get(request.params.id);
  if (!user) {
    response.status(404).json({ error: 'Account not found.' });
    return;
  }
  const isOwnProfile = request.user.id === user.id;
  const visibilityAllows = user.visibility === 'Everyone'
    || (user.visibility === 'My school' && request.user.school === user.school)
    || (user.visibility === 'My class' && request.user.school === user.school && request.user.form === user.form);
  const profile = isOwnProfile || visibilityAllows
    ? user
    : { ...user, school: 'Not specified', form: '', department: '', subjects: '', bio: '' };
  response.json({ user: { ...profile, isVerified: Boolean(profile.isVerified) } });
});

router.get('/me/book-questions', requireAuth, (request, response) => {
  const questions = db.prepare(`
    SELECT q.id, q.resource_id AS resourceId, q.resource_title AS resourceTitle, q.question, q.created_at AS createdAt,
      q.answer, q.answered_at AS answeredAt, asker.name AS author,
      answerer.name AS answeredBy, q.author_id AS authorId, q.answered_by_id AS answeredById
    FROM book_questions q
    JOIN users asker ON asker.id = q.author_id
    LEFT JOIN users answerer ON answerer.id = q.answered_by_id
    WHERE q.author_id = ? OR q.answered_by_id = ?
    ORDER BY q.created_at DESC
    LIMIT 100
  `).all(request.user.id, request.user.id);
  response.json({ questions });
});

router.get('/me/activity', requireAuth, (request, response) => {
  const userId = request.user.id;
  const posts = db.prepare(`
    SELECT id, post_type AS type, content, created_at AS createdAt
    FROM social_posts WHERE author_id = ? AND moderation_status = 'visible'
    ORDER BY created_at DESC LIMIT 30
  `).all(userId).map((item) => ({ ...item, kind: 'post' }));
  const comments = db.prepare(`
    SELECT c.id, c.content, c.created_at AS createdAt, p.id AS postId, p.content AS postContent
    FROM social_comments c JOIN social_posts p ON p.id = c.post_id
    WHERE c.author_id = ? AND p.moderation_status = 'visible'
    ORDER BY c.created_at DESC LIMIT 30
  `).all(userId).map((item) => ({ ...item, kind: 'comment' }));
  const activity = [...posts, ...comments]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 40);
  response.json({ activity });
});

router.get('/admin/analytics', requireAuth, requireRole('Admin'), (_request, response) => {
  const usersByRole = db.prepare(`
    SELECT role, COUNT(*) AS count
    FROM users
    GROUP BY role
    ORDER BY role
  `).all();
  const resourcesByType = db.prepare(`
    SELECT resource_type AS type, COUNT(*) AS count
    FROM resources
    GROUP BY resource_type
    ORDER BY resource_type
  `).all();
  const totals = {
    users: db.prepare('SELECT COUNT(*) AS count FROM users').get().count,
    resources: db.prepare('SELECT COUNT(*) AS count FROM resources').get().count,
    activeSessions: db.prepare('SELECT COUNT(*) AS count FROM sessions WHERE expires_at > ?').get(Date.now()).count,
  };
  response.json({ totals, usersByRole, resourcesByType });
});

router.patch('/users/:id/role', requireAuth, requireRole('Admin'), (request, response) => {
  const role = request.body?.role;
  if (!['Student', 'Teacher'].includes(role)) {
    response.status(400).json({ error: 'Role must be Student or Teacher.' });
    return;
  }
  if (request.params.id === request.user.id) {
    response.status(400).json({ error: 'You cannot change your own account role.' });
    return;
  }

  const result = db.prepare(`
    UPDATE users
    SET role = ?,
      is_verified = CASE
        WHEN ? = 'Teacher' AND role = 'Teacher' THEN is_verified
        WHEN ? = 'Teacher' THEN 0
        ELSE 1
      END
    WHERE id = ?
  `).run(role, role, role, request.params.id);
  if (result.changes === 0) {
    response.status(404).json({ error: 'Account not found.' });
    return;
  }
  const updatedUser = db.prepare(`
    SELECT id, name, email, role, is_verified AS isVerified, created_at AS createdAt
    FROM users
    WHERE id = ?
  `).get(request.params.id);
  response.json({ user: { ...updatedUser, isVerified: Boolean(updatedUser.isVerified) } });
});

router.patch('/users/:id/verification', requireAuth, requireRole('Admin'), (request, response) => {
  if (typeof request.body?.verified !== 'boolean') {
    response.status(400).json({ error: 'Verification status must be true or false.' });
    return;
  }
  const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(request.params.id);
  if (!user) {
    response.status(404).json({ error: 'Account not found.' });
    return;
  }
  if (user.role !== 'Teacher') {
    response.status(400).json({ error: 'Only Teacher accounts can be verified.' });
    return;
  }
  db.prepare('UPDATE users SET is_verified = ? WHERE id = ?').run(request.body.verified ? 1 : 0, user.id);
  const updatedUser = db.prepare(`
    SELECT id, name, email, role, is_verified AS isVerified, created_at AS createdAt
    FROM users
    WHERE id = ?
  `).get(user.id);
  response.json({ user: { ...updatedUser, isVerified: Boolean(updatedUser.isVerified) } });
});

router.post('/logout', (request, response) => {
  const cookie = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (cookie) {
    const token = decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1));
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashSessionToken(token));
  }
  clearSessionCookie(response);
  response.status(204).end();
});

export default router;
