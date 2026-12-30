import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import mime from 'mime-types';
import { db } from '../db/database.js';
import { env } from '../config/env.js';
import { requireAuth, requireRole } from '../middleware/requireAuth.js';

/**
 * @typedef {Object} ResourceRow
 * SQLite resource row fields used by this backend.
 * @property {string} id
 * @property {string} contributor_id
 * @property {string} [contributor_name]
 * @property {string} title
 * @property {string} description
 * @property {string} subject
 * @property {string} form
 * @property {'book' | 'paper' | 'video'} resource_type
 * @property {string} author
 * @property {string} school
 * @property {string | null} board
 * @property {number | null} examination_year
 * @property {string | null} duration
 * @property {string} file_name
 * @property {string} storage_name
 * @property {number} file_size_bytes
 * @property {string} mime_type
 * @property {string} created_at
 */

/**
 * @typedef {Object} ClientResource
 * @property {string} id
 * @property {string} title
 * @property {'book' | 'paper' | 'video'} type
 * @property {'book' | 'paper' | 'video'} resourceType
 * @property {string} contributorId
 * @property {string} contributorName
 * @property {string} contributorRole
 * @property {string} author
 * @property {string} school
 * @property {string} subject
 * @property {string} form
 * @property {string} description
 * @property {string | null} board
 * @property {number | null} year
 * @property {string | null} duration
 * @property {string} meta
 * @property {string} fileName
 * @property {string} fileType
 * @property {string} fileSize
 * @property {string} fileUrl
 * @property {string} submittedDate
 * @property {string} image
 */

fs.mkdirSync(env.uploadDirectory, { recursive: true });

const router = Router();
const getContributor = db.prepare('SELECT name, role FROM users WHERE id = ?');
const MAX_FILE_SIZE = 100 * 1024 * 1024;
const allowedExtensions = new Set([
  '.pdf', '.epub', '.doc', '.docx', '.mp4', '.webm', '.mov', '.avi', '.mkv',
]);
const validTypes = new Set(['book', 'paper', 'video']);
const validForms = new Set(['Form 1', 'Form 2', 'Form 3', 'Form 4']);
const upload = multer({
  storage: multer.diskStorage({
    destination: env.uploadDirectory,
    filename: (_request, file, callback) => {
      callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
    },
  }),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!allowedExtensions.has(path.extname(file.originalname).toLowerCase())) {
      callback(Object.assign(new Error('Choose a supported PDF, book document, or video file.'), { statusCode: 415 }));
      return;
    }
    callback(null, true);
  },
});

/** @param {ResourceRow} row @returns {ClientResource} */
function toClientResource(row) {
  const type = row.resource_type;
  const contributor = row.contributor_name && row.contributor_role
    ? { name: row.contributor_name, role: row.contributor_role }
    : getContributor.get(row.contributor_id);
  return {
    id: row.id,
    contributorId: row.contributor_id,
    contributorName: contributor?.name || '',
    contributorRole: contributor?.role || '',
    reviewStatus: row.review_status || 'verified',
    title: row.title,
    type,
    resourceType: type,
    author: row.author,
    school: row.school,
    subject: row.subject,
    form: row.form || '',
    description: row.description,
    board: row.board,
    year: row.examination_year,
    duration: row.duration,
    meta: `${row.subject} · Learn Hub submission`,
    fileName: row.file_name,
    fileType: row.mime_type,
    fileSize: `${(row.file_size_bytes / (1024 * 1024)).toFixed(1)} MB`,
    fileUrl: `/api/resources/${encodeURIComponent(row.id)}/file`,
    submittedDate: row.created_at,
    image: '',
  };
}

/**
 * @param {{ user: { id: string, name: string }, file?: import('multer').File, body?: Record<string, unknown> }} request
 * @returns {ResourceRow}
 */
function buildResourceRow(request) {
  const { title = '', description = '', subject = '', form = '', type = '', author = '', instructor = '', board = '', publisher = '', year = '', duration = '' } = request.body || {};
  const normalizedTitle = title.trim();
  return {
    id: randomUUID(),
    contributor_id: request.user.id,
    title: normalizedTitle,
    description: description.trim().slice(0, 5000),
    subject: subject.trim().slice(0, 100) || 'General',
    form: typeof form === 'string' ? form.trim() : '',
    resource_type: type,
    author: (author || instructor || request.user.name).trim().slice(0, 150),
    school: request.user.school || 'Learn Hub community',
    board: type === 'book'
      ? request.user.name
      : (board || publisher || '').trim().slice(0, 150) || null,
    examination_year: /^\d{4}$/.test(year) ? Number(year) : null,
    duration: duration.trim().slice(0, 50) || null,
    file_name: path.basename(request.file.originalname).slice(0, 255),
    storage_name: request.file.filename,
    file_size_bytes: request.file.size,
    mime_type: mime.lookup(path.extname(request.file.originalname)) || 'application/octet-stream',
    created_at: new Date().toISOString(),
    review_status: request.user.role === 'Admin' ? 'verified' : 'pending',
  };
}

router.get('/', requireAuth, (request, response) => {
  const resources = request.user.role === 'Admin'
    ? db.prepare('SELECT * FROM resources ORDER BY created_at DESC LIMIT 500').all()
    : db.prepare("SELECT * FROM resources WHERE review_status = 'verified' ORDER BY created_at DESC LIMIT 500").all();
  response.json({ resources: resources.map(toClientResource) });
});

router.get('/mine', requireAuth, requireRole('Teacher', 'Admin'), (request, response) => {
  const resources = request.user.role === 'Admin'
    ? db.prepare('SELECT * FROM resources ORDER BY created_at DESC LIMIT 500').all()
    : db.prepare('SELECT * FROM resources WHERE contributor_id = ? ORDER BY created_at DESC LIMIT 500').all(request.user.id);
  response.json({ resources: resources.map(toClientResource) });
});

router.get('/publishers/:publisherId', requireAuth, (request, response) => {
  const publisher = db.prepare(`
    SELECT id, name, role, is_verified AS isVerified, school, form, department,
      subjects, bio, visibility
    FROM users WHERE id = ?
  `).get(request.params.publisherId);
  if (!publisher) {
    response.status(404).json({ error: 'Publisher profile not found.' });
    return;
  }

  const isOwnProfile = request.user.id === publisher.id;
  const visibilityAllows = publisher.visibility === 'Everyone'
    || (publisher.visibility === 'My school' && request.user.school === publisher.school)
    || (publisher.visibility === 'My class'
      && request.user.school === publisher.school
      && request.user.form === publisher.form);
  const profile = isOwnProfile || visibilityAllows
    ? publisher
    : { ...publisher, school: 'Not specified', form: '', department: '', subjects: '', bio: '' };

  const resources = db.prepare(`
    SELECT r.*,
      COALESCE(ROUND(AVG(rating.rating), 1), 0) AS rating,
      COUNT(rating.rating) AS reviews
    FROM resources r
    LEFT JOIN resource_ratings rating ON rating.resource_id = r.id
    WHERE r.contributor_id = ? AND r.review_status = 'verified'
    GROUP BY r.id
    ORDER BY r.created_at DESC
    LIMIT 500
  `).all(publisher.id).map((row) => ({
    ...toClientResource(row),
    rating: Number(row.rating),
    reviews: row.reviews,
  }));
  const ratingSummary = db.prepare(`
    SELECT COUNT(rating.rating) AS ratingCount,
      COALESCE(AVG(rating.rating), 0) AS averageRating
    FROM resources r
    LEFT JOIN resource_ratings rating ON rating.resource_id = r.id
    WHERE r.contributor_id = ? AND r.review_status = 'verified'
  `).get(publisher.id);
  const followerCount = db.prepare(`
    SELECT COUNT(*) AS count FROM social_follows
    WHERE target_type = 'person' AND target_key = ?
  `).get(publisher.id).count;
  const isFollowing = Boolean(db.prepare(`
    SELECT 1 FROM social_follows
    WHERE user_id = ? AND target_type = 'person' AND target_key = ?
  `).get(request.user.id, publisher.id));

  response.json({
    profile: { ...profile, isVerified: Boolean(profile.isVerified) },
    resources,
    resourceCount: resources.length,
    averageRating: Number(ratingSummary.averageRating.toFixed(1)),
    ratingCount: ratingSummary.ratingCount,
    followerCount,
    isFollowing,
  });
});

router.get('/review-queue', requireAuth, requireRole('Admin'), (_request, response) => {
  const resources = db.prepare("SELECT * FROM resources WHERE review_status != 'verified' ORDER BY created_at DESC LIMIT 500").all();
  response.json({ resources: resources.map(toClientResource) });
});

router.post('/:id/report', requireAuth, (request, response) => {
  const resource = db.prepare("SELECT id, title FROM resources WHERE id = ? AND resource_type = 'book' AND review_status = 'verified'").get(request.params.id);
  const { reason, details = '' } = request.body || {};
  if (!resource) return response.status(404).json({ error: 'Book not found.' });
  if (!['copyright', 'inappropriate', 'incorrect', 'other'].includes(reason) || typeof details !== 'string' || details.length > 1000) {
    return response.status(400).json({ error: 'Choose a report reason and keep details under 1000 characters.' });
  }
  db.prepare(`INSERT INTO resource_reports (id, resource_id, resource_title, reporter_id, reason, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(randomUUID(), resource.id, resource.title, request.user.id, reason, details.trim(), new Date().toISOString());
  return response.status(201).json({ submitted: true });
});

router.get('/reports', requireAuth, requireRole('Admin'), (_request, response) => {
  const reports = db.prepare(`SELECT rr.*, u.name AS reporter_name, u.email AS reporter_email
    FROM resource_reports rr JOIN users u ON u.id = rr.reporter_id ORDER BY rr.created_at DESC LIMIT 500`).all();
  response.json({ reports });
});

router.patch('/reports/:id', requireAuth, requireRole('Admin'), (request, response) => {
  const { status } = request.body || {};
  if (!['reviewed', 'dismissed'].includes(status)) return response.status(400).json({ error: 'Choose reviewed or dismissed.' });
  const result = db.prepare('UPDATE resource_reports SET status = ? WHERE id = ?').run(status, request.params.id);
  if (!result.changes) return response.status(404).json({ error: 'Report not found.' });
  response.json({ updated: true });
});

router.get('/me/collections', requireAuth, (request, response) => {
  const collections = db.prepare('SELECT id, name, created_at AS createdAt FROM resource_collections WHERE user_id = ? ORDER BY created_at DESC').all(request.user.id).map((collection) => ({
    ...collection,
    resources: db.prepare('SELECT resource_json AS resource FROM resource_collection_items WHERE collection_id = ? ORDER BY added_at DESC').all(collection.id).map(({ resource }) => JSON.parse(resource)),
  }));
  response.json({ collections });
});

router.post('/me/collections', requireAuth, (request, response) => {
  const name = typeof request.body?.name === 'string' ? request.body.name.trim().slice(0, 80) : '';
  if (!name) return response.status(400).json({ error: 'Enter a collection name.' });
  const resourceIds = Array.isArray(request.body?.resourceIds)
    ? [...new Set(request.body.resourceIds.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim()))]
    : [];
  if (!resourceIds.length) return response.status(400).json({ error: 'Add at least one resource to the collection.' });
  const resources = resourceIds.map((id) => getAccessibleResource(id, request));
  if (resources.some((resource) => !resource)) return response.status(404).json({ error: 'One or more selected resources could not be found.' });

  const collection = { id: randomUUID(), name, createdAt: new Date().toISOString(), resources: resources.map(toClientResource) };
  const createWithResources = db.transaction(() => {
    db.prepare('INSERT INTO resource_collections (id, user_id, name, created_at) VALUES (?, ?, ?, ?)').run(collection.id, request.user.id, name, collection.createdAt);
    const insertResource = db.prepare('INSERT INTO resource_collection_items (collection_id, resource_id, resource_json, added_at) VALUES (?, ?, ?, ?)');
    for (const resource of resources) {
      insertResource.run(collection.id, resource.id, JSON.stringify(toClientResource(resource)), collection.createdAt);
    }
  });
  createWithResources();
  return response.status(201).json({ collection });
});

router.delete('/me/collections/:collectionId', requireAuth, (request, response) => {
  db.prepare('DELETE FROM resource_collections WHERE id = ? AND user_id = ?').run(request.params.collectionId, request.user.id);
  response.status(204).end();
});

router.put('/me/collections/:collectionId/:resourceId', requireAuth, (request, response) => {
  const collection = db.prepare('SELECT id FROM resource_collections WHERE id = ? AND user_id = ?').get(request.params.collectionId, request.user.id);
  const resource = getAccessibleResource(request.params.resourceId, request);
  if (!collection || !resource) return response.status(404).json({ error: 'Collection or resource not found.' });
  db.prepare('INSERT OR IGNORE INTO resource_collection_items (collection_id, resource_id, resource_json, added_at) VALUES (?, ?, ?, ?)').run(collection.id, resource.id, JSON.stringify(toClientResource(resource)), new Date().toISOString());
  response.json({ added: true });
});

router.delete('/me/collections/:collectionId/:resourceId', requireAuth, (request, response) => {
  const collection = db.prepare('SELECT id FROM resource_collections WHERE id = ? AND user_id = ?').get(request.params.collectionId, request.user.id);
  if (!collection) return response.status(404).json({ error: 'Collection not found.' });
  const item = db.prepare('SELECT 1 AS found FROM resource_collection_items WHERE collection_id = ? AND resource_id = ?').get(collection.id, request.params.resourceId);
  if (!item) return response.status(404).json({ error: 'Resource not found in this collection.' });
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM resource_collection_items WHERE collection_id = ?').get(collection.id);
  if (count <= 1) return response.status(400).json({ error: 'A collection must keep at least one resource.' });
  db.prepare('DELETE FROM resource_collection_items WHERE collection_id = ? AND resource_id = ?').run(collection.id, request.params.resourceId);
  response.status(204).end();
});

router.patch('/review-queue/:id', requireAuth, requireRole('Admin'), (request, response) => {
  const status = request.body?.status;
  if (!['verified', 'rejected'].includes(status)) {
    response.status(400).json({ error: 'Choose verified or rejected for this resource.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM resources WHERE id = ?').get(request.params.id);
  if (!existing) {
    response.status(404).json({ error: 'Resource not found.' });
    return;
  }
  db.prepare('UPDATE resources SET review_status = ? WHERE id = ?').run(status, request.params.id);
  const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(request.params.id);
  if (status === 'verified' && existing.review_status !== 'verified') {
    db.prepare(`
      INSERT INTO notifications (id, user_id, title, detail, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      existing.contributor_id,
      'Resource approved',
      `“${existing.title}” has been approved and is now available in the resource library.`,
      new Date().toISOString(),
    );
  }
  response.json({ resource: toClientResource(resource) });
});

function getRatingSummary(resourceId, userId) {
  const summary = db.prepare(`
    SELECT COUNT(*) AS reviews, COALESCE(AVG(rating), 0) AS rating
    FROM resource_ratings WHERE resource_id = ?
  `).get(resourceId);
  const userRating = db.prepare(
    'SELECT rating FROM resource_ratings WHERE resource_id = ? AND user_id = ?',
  ).get(resourceId, userId)?.rating || 0;
  return { rating: Number(summary.rating.toFixed(1)), reviews: summary.reviews, userRating };
}

function canRateResource(resource, request) {
  return resource
    && (resource.review_status === 'verified'
      || resource.contributor_id === request.user.id
      || request.user.role === 'Admin');
}

function getAccessibleResource(resourceId, request) {
  const resource = db.prepare('SELECT * FROM resources WHERE id = ?').get(resourceId);
  if (!resource) return null;
  if (resource.review_status !== 'verified'
    && resource.contributor_id !== request.user.id
    && request.user.role !== 'Admin') return null;
  return resource;
}

router.get('/:id/rating', requireAuth, (request, response) => {
  const resource = db.prepare(
    'SELECT id, resource_type, review_status, contributor_id FROM resources WHERE id = ?',
  ).get(request.params.id);
  if (!canRateResource(resource, request)) {
    response.status(404).json({ error: 'Ratings are not available for this resource.' });
    return;
  }
  response.json(getRatingSummary(resource.id, request.user.id));
});

router.put('/:id/rating', requireAuth, requireRole('Student'), (request, response) => {
  const rating = request.body?.rating;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    response.status(400).json({ error: 'Choose a rating from 1 to 5.' });
    return;
  }
  const resource = db.prepare(
    'SELECT id, resource_type, review_status, contributor_id FROM resources WHERE id = ?',
  ).get(request.params.id);
  if (!resource || resource.review_status !== 'verified') {
    response.status(404).json({ error: 'This published resource is not available for rating.' });
    return;
  }
  db.prepare(`
    INSERT INTO resource_ratings (resource_id, user_id, rating, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(resource_id, user_id)
    DO UPDATE SET rating = excluded.rating, updated_at = excluded.updated_at
  `).run(resource.id, request.user.id, rating, new Date().toISOString());
  response.json(getRatingSummary(resource.id, request.user.id));
});

router.get('/:id/questions', requireAuth, (request, response) => {
  const resource = getAccessibleResource(request.params.id, request);
  if (!resource || resource.resource_type !== 'book') {
    response.status(404).json({ error: 'Book questions are not available.' });
    return;
  }
  const questions = db.prepare(`
    SELECT q.id, q.resource_id AS resourceId, q.resource_title AS resourceTitle, q.author_id AS authorId,
      q.question, q.created_at AS createdAt, asker.name AS author,
      q.answer, q.answered_by_id AS answeredById, answerer.name AS answeredBy,
      q.answered_at AS answeredAt
    FROM book_questions q
    JOIN users asker ON asker.id = q.author_id
    LEFT JOIN users answerer ON answerer.id = q.answered_by_id
    WHERE q.resource_id = ?
    ORDER BY q.created_at DESC
    LIMIT 100
  `).all(request.params.id);
  response.json({ questions });
});

router.post('/:id/questions', requireAuth, requireRole('Student'), (request, response) => {
  const resource = db.prepare('SELECT id, title FROM resources WHERE id = ? AND resource_type = \'book\' AND review_status = \'verified\'')
    .get(request.params.id);
  if (!resource) {
    response.status(404).json({ error: 'This published book is not available for questions.' });
    return;
  }
  const question = typeof request.body?.question === 'string' ? request.body.question.trim() : '';
  if (!question || question.length > 2000 || request.params.id.length > 200) {
    response.status(400).json({ error: 'Enter a question of 1 to 2,000 characters.' });
    return;
  }
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare('INSERT INTO book_questions (id, resource_id, resource_title, author_id, question, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, request.params.id, resource.title, request.user.id, question, createdAt);
  const row = db.prepare(`
    SELECT q.id, q.resource_id AS resourceId, q.resource_title AS resourceTitle, q.author_id AS authorId,
      q.question, q.created_at AS createdAt, asker.name AS author,
      q.answer, q.answered_by_id AS answeredById, answerer.name AS answeredBy,
      q.answered_at AS answeredAt
    FROM book_questions q JOIN users asker ON asker.id = q.author_id
    LEFT JOIN users answerer ON answerer.id = q.answered_by_id WHERE q.id = ?
  `).get(id);
  response.status(201).json({ question: row });
});

router.patch('/:id/questions/:questionId/answer', requireAuth, requireRole('Teacher'), (request, response) => {
  const verified = db.prepare('SELECT is_verified FROM users WHERE id = ?').get(request.user.id)?.is_verified;
  if (!verified) {
    response.status(403).json({ error: 'Your Teacher account must be verified before answering book questions.' });
    return;
  }
  const resource = db.prepare('SELECT id FROM resources WHERE id = ? AND resource_type = \'book\' AND review_status = \'verified\'')
    .get(request.params.id);
  if (!resource) {
    response.status(404).json({ error: 'This published book is not available for answers.' });
    return;
  }
  const answer = typeof request.body?.answer === 'string' ? request.body.answer.trim() : '';
  if (!answer || answer.length > 2000) {
    response.status(400).json({ error: 'Enter an answer of 1 to 2,000 characters.' });
    return;
  }
  const question = db.prepare('SELECT id, author_id, resource_title, answered_by_id FROM book_questions WHERE id = ? AND resource_id = ?')
    .get(request.params.questionId, request.params.id);
  if (!question) {
    response.status(404).json({ error: 'Question not found.' });
    return;
  }
  if (question.answered_by_id && question.answered_by_id !== request.user.id) {
    response.status(409).json({ error: 'Another Teacher has already answered this question.' });
    return;
  }
  db.prepare('UPDATE book_questions SET answer = ?, answered_by_id = ?, answered_at = ? WHERE id = ?')
    .run(answer, request.user.id, new Date().toISOString(), question.id);
  if (!question.answered_by_id && question.author_id !== request.user.id) {
    db.prepare(`
      INSERT INTO notifications (id, user_id, title, detail, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      question.author_id,
      'Your question was answered',
      `${request.user.name} answered your question about “${question.resource_title}”.`,
      new Date().toISOString(),
    );
  }
  const updated = db.prepare(`
    SELECT q.id, q.resource_id AS resourceId, q.resource_title AS resourceTitle, q.author_id AS authorId,
      q.question, q.created_at AS createdAt, asker.name AS author,
      q.answer, q.answered_by_id AS answeredById, answerer.name AS answeredBy,
      q.answered_at AS answeredAt
    FROM book_questions q JOIN users asker ON asker.id = q.author_id
    LEFT JOIN users answerer ON answerer.id = q.answered_by_id WHERE q.id = ?
  `).get(question.id);
  response.json({ question: updated });
});

router.put('/:id/library', requireAuth, (request, response) => {
  const active = request.body?.active === true;
  const resource = request.body?.resource;
  if (typeof request.body?.active !== 'boolean'
    || request.params.id.length > 200
    || (active && (!resource || String(resource.id) !== request.params.id))) {
    response.status(400).json({ error: 'Provide valid resource details to update your library.' });
    return;
  }
  if (active) {
    const savedResource = getAccessibleResource(request.params.id, request);
    if (!savedResource) {
      response.status(404).json({ error: 'This resource is not available to save.' });
      return;
    }
    db.prepare(`INSERT INTO user_library (user_id, resource_id, resource_json, saved_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(user_id, resource_id) DO UPDATE SET resource_json = excluded.resource_json`)
      .run(request.user.id, request.params.id, JSON.stringify(toClientResource(savedResource)), new Date().toISOString());
  } else {
    db.prepare('DELETE FROM user_library WHERE user_id = ? AND resource_id = ?').run(request.user.id, request.params.id);
  }
  response.json({ active });
});

router.get('/me/library', requireAuth, (request, response) => {
  const saved = db.prepare('SELECT resource_json AS resource, saved_at AS savedAt FROM user_library WHERE user_id = ? ORDER BY saved_at DESC')
    .all(request.user.id)
    .map((item) => ({ resource: JSON.parse(item.resource), savedAt: item.savedAt }));
  response.json({ saved });
});

router.put('/:id/progress', requireAuth, (request, response) => {
  const { resource, progress, pageInfo = '' } = request.body || {};
  if (!resource || String(resource.id) !== request.params.id || request.params.id.length > 200
    || !Number.isInteger(progress) || progress < 0 || progress > 100
    || typeof pageInfo !== 'string' || pageInfo.length > 200) {
    response.status(400).json({ error: 'Provide valid resource progress details.' });
    return;
  }
  const savedResource = getAccessibleResource(request.params.id, request);
  if (!savedResource) {
    response.status(404).json({ error: 'This resource is not available for progress tracking.' });
    return;
  }
  const updatedAt = new Date().toISOString();
  db.prepare(`INSERT INTO reading_progress (user_id, resource_id, resource_json, progress, page_info, updated_at)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, resource_id) DO UPDATE SET
      resource_json = excluded.resource_json, progress = excluded.progress,
      page_info = excluded.page_info, updated_at = excluded.updated_at`)
    .run(request.user.id, request.params.id, JSON.stringify(toClientResource(savedResource)), progress, pageInfo, updatedAt);
  response.json({ progress, pageInfo, updatedAt });
});

router.get('/me/progress', requireAuth, (request, response) => {
  const items = db.prepare('SELECT resource_json AS resource, progress, page_info AS pageInfo, updated_at AS updatedAt FROM reading_progress WHERE user_id = ? ORDER BY updated_at DESC')
    .all(request.user.id)
    .map((item) => ({ ...item, resource: JSON.parse(item.resource) }));
  response.json({ items });
});

router.delete('/:id', requireAuth, async (request, response, next) => {
  const resource = db.prepare('SELECT id, contributor_id, storage_name FROM resources WHERE id = ?').get(request.params.id);
  if (!resource) {
    response.status(404).json({ error: 'Resource not found.' });
    return;
  }
  if (resource.contributor_id !== request.user.id && request.user.role !== 'Admin') {
    response.status(403).json({ error: 'You can only delete resources you posted.' });
    return;
  }
  try {
    await fs.promises.unlink(path.join(env.uploadDirectory, resource.storage_name));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      next(error);
      return;
    }
  }
  try {
    db.transaction(() => {
      db.prepare('DELETE FROM user_library WHERE resource_id = ?').run(resource.id);
      db.prepare('DELETE FROM reading_progress WHERE resource_id = ?').run(resource.id);
      db.prepare('DELETE FROM book_questions WHERE resource_id = ?').run(resource.id);
      db.prepare('DELETE FROM resources WHERE id = ?').run(resource.id);
    })();
  } catch (error) {
    next(error);
    return;
  }
  response.status(204).end();
});

router.patch('/:id', requireAuth, requireRole('Teacher', 'Admin'), async (request, response, next) => {
  const current = db.prepare('SELECT * FROM resources WHERE id = ?').get(request.params.id);
  if (!current) {
    response.status(404).json({ error: 'Resource not found.' });
    return;
  }
  if (current.contributor_id !== request.user.id && request.user.role !== 'Admin') {
    response.status(403).json({ error: 'You can only edit resources you posted.' });
    return;
  }
  if (request.user.role === 'Teacher') {
    const verification = db.prepare('SELECT is_verified FROM users WHERE id = ?').get(request.user.id);
    if (!verification?.is_verified) {
      response.status(403).json({ error: 'Your Teacher account must be verified before editing resources.' });
      return;
    }
  }
  const input = request.body && typeof request.body === 'object' && !Array.isArray(request.body) ? request.body : {};
  const fields = {
    title: { max: 200 },
    description: { max: 5000 },
    subject: { max: 100 },
    author: { max: 150 },
    board: { max: 150 },
    duration: { max: 50 },
  };
  const updates = {};
  for (const [field, { max }] of Object.entries(fields)) {
    if (!Object.hasOwn(input, field)) continue;
    if (field === 'board' && current.resource_type === 'book') continue;
    if (typeof input[field] !== 'string' || input[field].trim().length > max) {
      response.status(400).json({ error: `Enter a valid ${field}.` });
      return;
    }
    updates[field === 'board' ? 'board' : field] = input[field].trim();
  }
  if (Object.hasOwn(input, 'year')) {
    if (input.year !== '' && input.year !== null && !/^\d{4}$/.test(String(input.year))) {
      response.status(400).json({ error: 'Enter a valid four-digit resource year.' });
      return;
    }
    updates.examination_year = input.year === '' || input.year === null ? null : Number(input.year);
  }
  if (!Object.keys(updates).length) {
    response.status(400).json({ error: 'Provide at least one resource field to update.' });
    return;
  }
  if (Object.hasOwn(updates, 'title') && !updates.title) {
    response.status(400).json({ error: 'A resource title is required.' });
    return;
  }
  try {
    db.prepare(`UPDATE resources SET ${Object.keys(updates).map((field) => `${field} = @${field}`).join(', ')} WHERE id = @id`)
      .run({ ...updates, id: current.id });
  } catch (error) {
    next(error);
    return;
  }
  response.json({ resource: toClientResource(db.prepare('SELECT * FROM resources WHERE id = ?').get(current.id)) });
});

function requireVerifiedTeacherOrAdmin(request, response, next) {
  if (request.user.role === 'Admin') {
    next();
    return;
  }
  const teacher = db.prepare('SELECT is_verified FROM users WHERE id = ?').get(request.user.id);
  if (!teacher?.is_verified) {
    response.status(403).json({ error: 'Your Teacher account must be verified before publishing resources.' });
    return;
  }
  next();
}

router.post('/', requireAuth, requireRole('Teacher', 'Admin'), requireVerifiedTeacherOrAdmin, (request, response, next) => {
  upload.single('file')(request, response, async (uploadError) => {
    if (uploadError) {
      next(uploadError);
      return;
    }
    if (!request.file) {
      response.status(400).json({ error: 'Choose the resource file to upload.' });
      return;
    }

    const { title = '', description = '', subject = '', form = '', type = '', author = '', instructor = '', board = '', publisher = '', year = '', duration = '' } = request.body || {};
    const normalizedTitle = title.trim();
    const normalizedForm = typeof form === 'string' ? form.trim() : '';
    if (!normalizedTitle || normalizedTitle.length > 200 || !validTypes.has(type) || (type === 'book' && !validForms.has(normalizedForm)) || (normalizedForm && !validForms.has(normalizedForm))) {
      await fs.promises.unlink(request.file.path);
      response.status(400).json({ error: type === 'book' ? 'Choose a valid class or Form for this book.' : 'Enter a valid title and resource type.' });
      return;
    }

    const resource = buildResourceRow(request);

    try {
      db.prepare(`
        INSERT INTO resources (
          id, contributor_id, title, description, subject, resource_type, author,
          form, school, board, examination_year, duration, file_name, storage_name,
          file_size_bytes, mime_type, created_at, review_status
        ) VALUES (
          @id, @contributor_id, @title, @description, @subject, @resource_type, @author,
          @form, @school, @board, @examination_year, @duration, @file_name, @storage_name,
          @file_size_bytes, @mime_type, @created_at, @review_status
        )
      `).run(resource);
    } catch (error) {
      await fs.promises.unlink(request.file.path).catch(() => {});
      next(error);
      return;
    }
    response.status(201).json({ resource: toClientResource(resource) });
  });
});

router.get('/:id/file', requireAuth, (request, response) => {
  const resource = db.prepare('SELECT storage_name, mime_type, file_name, contributor_id, review_status FROM resources WHERE id = ?').get(request.params.id);
  if (!resource) {
    response.status(404).json({ error: 'Resource file not found.' });
    return;
  }
  if (resource.review_status !== 'verified' && resource.contributor_id !== request.user.id && request.user.role !== 'Admin') {
    response.status(404).json({ error: 'Resource file not found.' });
    return;
  }

  response.sendFile(resource.storage_name, {
    root: env.uploadDirectory,
    headers: {
      'Content-Type': resource.mime_type,
      'Content-Disposition': `inline; filename="${resource.file_name.replace(/["\\\r\n]/g, '_')}"`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

export default router;
