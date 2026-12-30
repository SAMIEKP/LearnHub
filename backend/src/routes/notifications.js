import { Router } from 'express';
import { db } from '../db/database.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

router.get('/', requireAuth, (request, response) => {
  const notifications = db.prepare(`
    SELECT id, title, detail, created_at AS createdAt
    FROM notifications
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT 100
  `).all(request.user.id);
  response.json({ notifications });
});

router.delete('/', requireAuth, (request, response) => {
  db.prepare('DELETE FROM notifications WHERE user_id = ?').run(request.user.id);
  response.status(204).end();
});

router.delete('/:id', requireAuth, (request, response) => {
  db.prepare('DELETE FROM notifications WHERE id = ? AND user_id = ?')
    .run(request.params.id, request.user.id);
  response.status(204).end();
});

export default router;
