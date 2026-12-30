import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { db } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/requireAuth.js';

const router = Router();

function toClientEvent(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    location: row.location,
    creatorId: row.creator_id,
    creatorName: row.creator_name,
    createdAt: row.created_at,
    notificationOn: Boolean(row.notification_on),
  };
}

router.get('/', requireAuth, (request, response) => {
  const events = db.prepare(`
    SELECT e.*, u.name AS creator_name,
      EXISTS (SELECT 1 FROM event_reminders r WHERE r.event_id = e.id AND r.user_id = ?) AS notification_on
    FROM events e
    JOIN users u ON u.id = e.creator_id
    WHERE e.starts_at >= ?
    ORDER BY e.starts_at
    LIMIT 100
  `).all(request.user.id, new Date().toISOString());
  response.json({ events: events.map(toClientEvent) });
});

router.post('/', requireAuth, requireRole('Teacher'), (request, response) => {
  const teacher = db.prepare('SELECT is_verified FROM users WHERE id = ?').get(request.user.id);
  if (!teacher?.is_verified) {
    response.status(403).json({ error: 'Your Teacher account must be verified before creating events.' });
    return;
  }
  const title = typeof request.body?.title === 'string' ? request.body.title.trim() : '';
  const description = typeof request.body?.description === 'string' ? request.body.description.trim() : '';
  const location = typeof request.body?.location === 'string' ? request.body.location.trim() : '';
  const startsAt = typeof request.body?.startsAt === 'string' ? new Date(request.body.startsAt) : null;
  const endsAt = typeof request.body?.endsAt === 'string' && request.body.endsAt
    ? new Date(request.body.endsAt)
    : null;

  if (!title || title.length > 150 || description.length > 2000 || location.length > 200
    || !startsAt || Number.isNaN(startsAt.getTime()) || startsAt.getTime() <= Date.now()
    || (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt))) {
    response.status(400).json({ error: 'Enter an event title, a future start time, and valid event details.' });
    return;
  }

  const event = {
    id: randomUUID(),
    creator_id: request.user.id,
    title,
    description,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt?.toISOString() || null,
    location,
    created_at: new Date().toISOString(),
  };
  db.prepare(`
    INSERT INTO events (id, creator_id, title, description, starts_at, ends_at, location, created_at)
    VALUES (@id, @creator_id, @title, @description, @starts_at, @ends_at, @location, @created_at)
  `).run(event);
  const row = db.prepare(`
    SELECT e.*, u.name AS creator_name, 0 AS notification_on
    FROM events e JOIN users u ON u.id = e.creator_id
    WHERE e.id = ?
  `).get(event.id);
  response.status(201).json({ event: toClientEvent(row) });
});

router.delete('/:id', requireAuth, (request, response) => {
  const event = db.prepare('SELECT id, creator_id FROM events WHERE id = ?').get(request.params.id);
  if (!event) {
    response.status(404).json({ error: 'Event not found.' });
    return;
  }
  if (event.creator_id !== request.user.id && request.user.role !== 'Admin') {
    response.status(403).json({ error: 'You can only delete events you created.' });
    return;
  }
  db.prepare('DELETE FROM events WHERE id = ?').run(event.id);
  response.status(204).end();
});

router.put('/:id/reminder', requireAuth, requireRole('Student'), (request, response) => {
  if (typeof request.body?.active !== 'boolean') {
    response.status(400).json({ error: 'Choose whether the event reminder should be active.' });
    return;
  }
  const event = db.prepare('SELECT id, starts_at FROM events WHERE id = ?').get(request.params.id);
  if (!event) {
    response.status(404).json({ error: 'Event not found.' });
    return;
  }
  if (request.body?.active === true && new Date(event.starts_at).getTime() <= Date.now()) {
    response.status(400).json({ error: 'Notifications can only be enabled before an event starts.' });
    return;
  }
  if (request.body?.active === true) {
    db.prepare(`
      INSERT INTO event_reminders (event_id, user_id, created_at)
      VALUES (?, ?, ?)
      ON CONFLICT(event_id, user_id) DO UPDATE SET notified_at = NULL
    `).run(event.id, request.user.id, new Date().toISOString());
  } else {
    db.prepare('DELETE FROM event_reminders WHERE event_id = ? AND user_id = ?').run(event.id, request.user.id);
  }
  response.json({ active: request.body?.active === true });
});

router.post('/reminders/:id/delivered', requireAuth, requireRole('Student'), (request, response) => {
  const result = db.prepare(`
    UPDATE event_reminders AS reminder
    SET notified_at = ?
    WHERE reminder.event_id = ? AND reminder.user_id = ? AND reminder.notified_at IS NULL
      AND EXISTS (
        SELECT 1 FROM events
        WHERE events.id = reminder.event_id AND events.starts_at <= ?
      )
  `).run(new Date().toISOString(), request.params.id, request.user.id, new Date().toISOString());
  response.json({ delivered: result.changes > 0 });
});

router.get('/reminders/due', requireAuth, requireRole('Student'), (request, response) => {
  const now = new Date().toISOString();
  const due = db.prepare(`
    SELECT e.id, e.title, e.starts_at, e.location
    FROM event_reminders r
    JOIN events e ON e.id = r.event_id
    WHERE r.user_id = ? AND r.notified_at IS NULL AND e.starts_at <= ?
    ORDER BY e.starts_at
  `).all(request.user.id, now);
  response.json({ reminders: due.map((event) => ({
    id: event.id,
    title: event.title,
    startsAt: event.starts_at,
    location: event.location,
  })) });
});

export default router;
