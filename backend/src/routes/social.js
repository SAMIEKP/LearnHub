import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { db } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/requireAuth.js';

const router = Router();
const validReportCategories = new Set(['spam', 'harassment', 'inappropriate', 'copyright', 'other']);
const validPostTypes = new Set(['question', 'image', 'video']);

router.get('/suggested-teachers', requireAuth, requireRole('Student'), (request, response) => {
  const users = db.prepare(`
    SELECT u.id, u.name, u.role, u.is_verified AS isVerified
    FROM users u
    WHERE u.role = 'Teacher'
      AND u.id != ?
      AND NOT EXISTS (
        SELECT 1 FROM social_follows f
        WHERE f.user_id = ? AND f.target_type = 'person' AND f.target_key = u.id
      )
    ORDER BY u.is_verified DESC, u.created_at DESC
    LIMIT 10
  `).all(request.user.id, request.user.id);
  response.json({
    users: users.map((user) => ({
      ...user,
      isVerified: Boolean(user.isVerified),
      school: '',
    })),
  });
});

function cleanText(value, maxLength, field) {
  if (typeof value !== 'string') throw Object.assign(new Error(`${field} must be text.`), { statusCode: 400 });
  const text = value.trim();
  if (text.length > maxLength) throw Object.assign(new Error(`${field} is too long.`), { statusCode: 400 });
  return text;
}

function getPost(postId) {
  return db.prepare(`
    SELECT p.*, u.name AS author_name, u.role AS author_role, u.is_verified AS author_verified,
      (SELECT COUNT(*) FROM social_comments c WHERE c.post_id = p.id) AS comment_count,
      (SELECT COUNT(*) FROM social_comments c WHERE c.post_id = p.id AND c.parent_comment_id IS NULL) AS root_comment_count,
      (SELECT COUNT(*) FROM social_reactions r WHERE r.target_id = p.id AND r.target_type = 'post' AND r.reaction_type = 'like') AS like_count,
      (SELECT COUNT(*) FROM social_reactions r WHERE r.target_id = p.id AND r.target_type = 'post' AND r.reaction_type = 'repost') AS repost_count
    FROM social_posts p
    JOIN users u ON u.id = p.author_id
    WHERE p.id = ? AND p.moderation_status = 'visible'
  `).get(postId);
}

function toClientPost(row, userId) {
  const reactions = db.prepare(`
    SELECT reaction_type FROM social_reactions
    WHERE user_id = ? AND target_id = ? AND target_type = 'post'
  `).all(userId, row.id);
  const liked = reactions.some(({ reaction_type }) => reaction_type === 'like');
  const reposted = reactions.some(({ reaction_type }) => reaction_type === 'repost');
  const createdDate = row.created_at;
  return {
    id: row.id,
    authorId: row.author_id,
    authorRole: row.author_role,
    authorVerified: Boolean(row.author_verified),
    author: row.author_name,
    authorAvatar: row.author_name.split(/\s+/).map((part) => part[0]).join('').slice(0, 3).toUpperCase(),
    school: '',
    type: row.post_type,
    content: row.content,
    image: row.image_data || '',
    imageAlt: row.image_alt,
    imageCaption: row.image_caption,
    subject: row.subject,
    department: row.department,
    classForm: row.class_form,
    topic: row.topic,
    relatedResource: row.related_resource_id || '',
    time: createdDate,
    createdDate,
    edited: row.updated_at !== row.created_at,
    likes: row.like_count - Number(liked),
    comments: row.comment_count - row.root_comment_count,
    shares: row.repost_count - Number(reposted),
    liked,
    reposted,
    status: row.moderation_status === 'removed' ? 'removed' : 'published',
  };
}

function commentRowsForPost(postId, userId) {
  return db.prepare(`
    SELECT c.*, u.name AS author_name,
      (SELECT COUNT(*) FROM social_reactions r WHERE r.target_id = c.id AND r.target_type = 'comment' AND r.reaction_type = 'like') AS like_count,
      EXISTS (SELECT 1 FROM social_reactions r WHERE r.user_id = ? AND r.target_id = c.id AND r.target_type = 'comment' AND r.reaction_type = 'like') AS liked
    FROM social_comments c
    JOIN users u ON u.id = c.author_id
    WHERE c.post_id = ?
    ORDER BY c.created_at ASC
  `).all(userId, postId);
}

function toClientComments(rows) {
  const commentsById = new Map();
  for (const row of rows) {
    commentsById.set(row.id, {
      id: row.id,
      authorId: row.author_id,
      author: row.author_name,
      authorAvatar: row.author_name.split(/\s+/).map((part) => part[0]).join('').slice(0, 3).toUpperCase(),
      content: row.content,
      likes: row.like_count,
      liked: Boolean(row.liked),
      edited: row.updated_at !== row.created_at,
      createdDate: row.created_at,
      replies: [],
    });
  }
  const roots = [];
  for (const row of rows) {
    const comment = commentsById.get(row.id);
    if (row.parent_comment_id) commentsById.get(row.parent_comment_id)?.replies.push(comment);
    else roots.push(comment);
  }
  return roots;
}

function toClientComment(row) {
  return {
    id: row.id,
    authorId: row.author_id,
    author: row.author_name,
    authorAvatar: row.author_name.split(/\s+/).map((part) => part[0]).join('').slice(0, 3).toUpperCase(),
    content: row.content,
    likes: row.like_count,
    liked: Boolean(row.liked),
    edited: row.updated_at !== row.created_at,
    createdDate: row.created_at,
    replies: [],
  };
}

router.get('/feed', requireAuth, (request, response) => {
  const userId = request.user.id;
  const rows = db.prepare(`
    SELECT p.*, u.name AS author_name, u.role AS author_role, u.is_verified AS author_verified,
      (SELECT COUNT(*) FROM social_comments c WHERE c.post_id = p.id) AS comment_count,
      (SELECT COUNT(*) FROM social_comments c WHERE c.post_id = p.id AND c.parent_comment_id IS NULL) AS root_comment_count,
      (SELECT COUNT(*) FROM social_reactions r WHERE r.target_id = p.id AND r.target_type = 'post' AND r.reaction_type = 'like') AS like_count,
      (SELECT COUNT(*) FROM social_reactions r WHERE r.target_id = p.id AND r.target_type = 'post' AND r.reaction_type = 'repost') AS repost_count
    FROM social_posts p
    JOIN users u ON u.id = p.author_id
    WHERE p.moderation_status = 'visible'
    ORDER BY p.created_at DESC
    LIMIT 500
  `).all();
  const commentsByPost = {};
  for (const post of rows) commentsByPost[post.id] = toClientComments(commentRowsForPost(post.id, userId));
  const interactions = {};
  for (const row of db.prepare(`
    SELECT target_id, reaction_type FROM social_reactions
    WHERE user_id = ? AND target_type = 'post'
  `).all(userId)) {
    interactions[row.target_id] ||= {};
    interactions[row.target_id][row.reaction_type === 'like' ? 'liked' : 'reposted'] = true;
  }
  const hiddenPostIds = db.prepare('SELECT post_id FROM social_hidden_posts WHERE user_id = ?').all(userId).map(({ post_id }) => post_id);
  const reportedPostIds = db.prepare('SELECT post_id FROM social_post_reports WHERE user_id = ?').all(userId).map(({ post_id }) => post_id);
  const follows = db.prepare(`
    SELECT target_key, target_type, target_name, target_role, target_school
    FROM social_follows WHERE user_id = ?
  `).all(userId).map((row) => ({
    ...row,
    targetRole: row.target_role,
    targetSchool: row.target_school,
  }));
  response.json({
    posts: rows.map((row) => toClientPost(row, userId)),
    commentsByPost,
    interactions,
    hiddenPostIds,
    reportedPostIds,
    follows,
  });
});

router.post('/posts', requireAuth, (request, response) => {
  const content = cleanText(request.body?.content, 2000, 'Post');
  const postType = request.body?.post_type;
  if (!content || !validPostTypes.has(postType)) {
    response.status(400).json({ error: 'Enter post content and choose a valid post type.' });
    return;
  }
  const image = request.body?.image;
  if (image !== undefined && image !== null && (typeof image !== 'string' || image.length > 7_000_000)) {
    response.status(400).json({ error: 'The post image is too large or invalid.' });
    return;
  }
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO social_posts (
      id, author_id, post_type, content, subject, department, class_form, topic,
      related_resource_id, image_data, image_alt, image_caption, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    request.user.id,
    postType,
    content,
    cleanText(request.body.subject || '', 100, 'Subject'),
    cleanText(request.body.department || '', 100, 'Department'),
    cleanText(request.body.class_form || '', 50, 'Class'),
    cleanText(request.body.topic || '', 150, 'Topic'),
    request.body.related_resource_id || null,
    image || null,
    cleanText(request.body.image_alt || '', 300, 'Image description'),
    cleanText(request.body.image_caption || '', 500, 'Image caption'),
    now,
    now,
  );
  response.status(201).json({ post: toClientPost(getPost(id), request.user.id) });
});

router.patch('/posts/:id', requireAuth, (request, response) => {
  const post = db.prepare('SELECT id, author_id FROM social_posts WHERE id = ?').get(request.params.id);
  if (!post) {
    response.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (post.author_id !== request.user.id) {
    response.status(403).json({ error: 'You can only edit your own posts.' });
    return;
  }
  const content = cleanText(request.body?.content, 2000, 'Post');
  if (!content) {
    response.status(400).json({ error: 'Post cannot be empty.' });
    return;
  }
  db.prepare('UPDATE social_posts SET content = ?, updated_at = ? WHERE id = ?').run(content, new Date().toISOString(), post.id);
  response.json({ post: toClientPost(getPost(post.id), request.user.id) });
});

router.delete('/posts/:id', requireAuth, (request, response) => {
  const post = db.prepare('SELECT id, author_id FROM social_posts WHERE id = ?').get(request.params.id);
  if (!post) {
    response.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (post.author_id !== request.user.id) {
    response.status(403).json({ error: 'You can only delete your own posts.' });
    return;
  }
  db.prepare('DELETE FROM social_posts WHERE id = ?').run(post.id);
  response.status(204).end();
});

router.post('/posts/:id/comments', requireAuth, (request, response) => {
  const post = db.prepare("SELECT id FROM social_posts WHERE id = ? AND moderation_status = 'visible'").get(request.params.id);
  if (!post) {
    response.status(404).json({ error: 'Post not found.' });
    return;
  }
  const content = cleanText(request.body?.content, 500, 'Comment');
  if (!content) {
    response.status(400).json({ error: 'Comment cannot be empty.' });
    return;
  }
  const parentId = request.body?.parent_comment_id || null;
  if (parentId) {
    const parent = db.prepare('SELECT id, post_id FROM social_comments WHERE id = ?').get(parentId);
    if (!parent || parent.post_id !== post.id) {
      response.status(400).json({ error: 'The parent comment does not belong to this post.' });
      return;
    }
  }
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO social_comments (id, post_id, parent_comment_id, author_id, content, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, post.id, parentId, request.user.id, content, now, now);
  const row = commentRowsForPost(post.id, request.user.id).find((item) => item.id === id);
  const comment = toClientComment(row);
  response.status(201).json({ comment });
});

router.patch('/comments/:id', requireAuth, (request, response) => {
  const comment = db.prepare('SELECT id, post_id, author_id FROM social_comments WHERE id = ?').get(request.params.id);
  if (!comment) {
    response.status(404).json({ error: 'Comment not found.' });
    return;
  }
  if (comment.author_id !== request.user.id) {
    response.status(403).json({ error: 'You can only edit your own comments.' });
    return;
  }
  const content = cleanText(request.body?.content, 500, 'Comment');
  if (!content) {
    response.status(400).json({ error: 'Comment cannot be empty.' });
    return;
  }
  db.prepare('UPDATE social_comments SET content = ?, updated_at = ? WHERE id = ?').run(content, new Date().toISOString(), comment.id);
  const row = commentRowsForPost(comment.post_id, request.user.id).find((item) => item.id === comment.id);
  response.json({ comment: toClientComment(row) });
});

router.delete('/comments/:id', requireAuth, (request, response) => {
  const comment = db.prepare('SELECT id, author_id FROM social_comments WHERE id = ?').get(request.params.id);
  if (!comment) {
    response.status(404).json({ error: 'Comment not found.' });
    return;
  }
  if (comment.author_id !== request.user.id) {
    response.status(403).json({ error: 'You can only delete your own comments.' });
    return;
  }
  db.prepare('DELETE FROM social_comments WHERE id = ?').run(comment.id);
  response.status(204).end();
});

router.put('/reactions/:targetType/:targetId/:reactionType', requireAuth, (request, response) => {
  const { targetType, targetId, reactionType } = request.params;
  if (!['post', 'comment'].includes(targetType) || !['like', 'repost'].includes(reactionType) || (targetType === 'comment' && reactionType !== 'like')) {
    response.status(400).json({ error: 'Choose a valid reaction.' });
    return;
  }
  const exists = targetType === 'post'
    ? db.prepare('SELECT id FROM social_posts WHERE id = ?').get(targetId)
    : db.prepare('SELECT id FROM social_comments WHERE id = ?').get(targetId);
  if (!exists) {
    response.status(404).json({ error: 'The item to react to was not found.' });
    return;
  }
  const active = request.body?.active === true;
  if (active) {
    db.prepare(`
      INSERT OR IGNORE INTO social_reactions (user_id, target_id, target_type, reaction_type, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(request.user.id, targetId, targetType, reactionType, new Date().toISOString());
  } else {
    db.prepare('DELETE FROM social_reactions WHERE user_id = ? AND target_id = ? AND target_type = ? AND reaction_type = ?')
      .run(request.user.id, targetId, targetType, reactionType);
  }
  response.json({ active });
});

router.put('/follows', requireAuth, (request, response) => {
  const follow = request.body?.follow;
  const targetType = follow?.target_type;
  const targetKey = cleanText(follow?.target_key, 200, 'Follow target');
  if (!['person', 'school'].includes(targetType) || !targetKey) {
    response.status(400).json({ error: 'Choose a valid follow target.' });
    return;
  }
  let targetRole = '';
  if (targetType === 'person') {
    const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(targetKey);
    if (!target || target.role !== 'Teacher' || target.id === request.user.id) {
      response.status(400).json({ error: 'Only another Teacher account can be followed.' });
      return;
    }
    targetRole = target.role;
  }
  if (request.body?.active === true) {
    db.prepare(`
      INSERT OR IGNORE INTO social_follows (
        user_id, target_key, target_type, target_name, target_role, target_school, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      request.user.id,
      targetKey,
      targetType,
      cleanText(follow.target_name || '', 200, 'Follow name'),
      targetRole,
      cleanText(follow.target_school || '', 200, 'Follow school'),
      new Date().toISOString(),
    );
  } else {
    db.prepare('DELETE FROM social_follows WHERE user_id = ? AND target_key = ? AND target_type = ?')
      .run(request.user.id, targetKey, targetType);
  }
  response.json({ active: request.body?.active === true });
});

router.put('/posts/:id/hidden', requireAuth, (request, response) => {
  const post = db.prepare("SELECT id FROM social_posts WHERE id = ? AND moderation_status = 'visible'").get(request.params.id);
  if (!post) {
    response.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (request.body?.hidden === true) {
    db.prepare('INSERT OR IGNORE INTO social_hidden_posts (user_id, post_id, created_at) VALUES (?, ?, ?)')
      .run(request.user.id, post.id, new Date().toISOString());
  } else {
    db.prepare('DELETE FROM social_hidden_posts WHERE user_id = ? AND post_id = ?').run(request.user.id, post.id);
  }
  response.json({ hidden: request.body?.hidden === true });
});

router.post('/posts/:id/reports', requireAuth, (request, response) => {
  const post = db.prepare("SELECT id FROM social_posts WHERE id = ? AND moderation_status = 'visible'").get(request.params.id);
  if (!post) {
    response.status(404).json({ error: 'Post not found.' });
    return;
  }
  const category = request.body?.category;
  if (!validReportCategories.has(category)) {
    response.status(400).json({ error: 'Choose a valid report category.' });
    return;
  }
  db.prepare(`
    INSERT OR IGNORE INTO social_post_reports (id, user_id, post_id, category, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(randomUUID(), request.user.id, post.id, category, new Date().toISOString());
  response.status(201).json({ status: 'pending' });
});

router.get('/reports', requireAuth, requireRole('Admin'), (_request, response) => {
  const reports = db.prepare(`
    SELECT r.id, r.category, r.status, r.created_at AS createdAt,
      reporter.name AS reporterName, reporter.email AS reporterEmail,
      author.name AS authorName, p.post_type AS postType, p.content AS postContent,
      p.moderation_status AS postStatus
    FROM social_post_reports r
    JOIN users reporter ON reporter.id = r.user_id
    JOIN social_posts p ON p.id = r.post_id
    JOIN users author ON author.id = p.author_id
    ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.created_at DESC
  `).all();
  response.json({ reports });
});

router.patch('/reports/:id/status', requireAuth, requireRole('Admin'), (request, response) => {
  const status = request.body?.status;
  if (!['reviewed', 'dismissed'].includes(status)) {
    response.status(400).json({ error: 'Report status must be reviewed or dismissed.' });
    return;
  }
  const result = db.prepare(`
    UPDATE social_post_reports
    SET status = ?
    WHERE id = ?
  `).run(status, request.params.id);
  if (result.changes === 0) {
    response.status(404).json({ error: 'Report not found.' });
    return;
  }
  const report = db.prepare(`
    SELECT r.id, r.category, r.status, r.created_at AS createdAt,
      reporter.name AS reporterName, reporter.email AS reporterEmail,
      author.name AS authorName, p.post_type AS postType, p.content AS postContent,
      p.moderation_status AS postStatus
    FROM social_post_reports r
    JOIN users reporter ON reporter.id = r.user_id
    JOIN social_posts p ON p.id = r.post_id
    JOIN users author ON author.id = p.author_id
    WHERE r.id = ?
  `).get(request.params.id);
  response.json({ report });
});

router.patch('/reports/:id/remove-post', requireAuth, requireRole('Admin'), (request, response) => {
  const report = db.prepare('SELECT id, post_id FROM social_post_reports WHERE id = ?').get(request.params.id);
  if (!report) {
    response.status(404).json({ error: 'Report not found.' });
    return;
  }
  const now = new Date().toISOString();
  db.transaction(() => {
    db.prepare("UPDATE social_posts SET moderation_status = 'removed', moderated_by = ?, moderated_at = ? WHERE id = ?")
      .run(request.user.id, now, report.post_id);
    db.prepare("UPDATE social_post_reports SET status = 'reviewed' WHERE id = ?").run(report.id);
  })();
  const updatedReport = db.prepare(`
    SELECT r.id, r.category, r.status, r.created_at AS createdAt,
      reporter.name AS reporterName, reporter.email AS reporterEmail,
      author.name AS authorName, p.post_type AS postType, p.content AS postContent,
      p.moderation_status AS postStatus
    FROM social_post_reports r
    JOIN users reporter ON reporter.id = r.user_id
    JOIN social_posts p ON p.id = r.post_id
    JOIN users author ON author.id = p.author_id
    WHERE r.id = ?
  `).get(report.id);
  response.json({ report: updatedReport });
});

export default router;
