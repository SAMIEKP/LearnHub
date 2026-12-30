import assert from 'node:assert/strict';
import { after, test } from 'node:test';

process.env.NODE_ENV = 'test';

const { db } = await import('../src/db/database.js');

after(() => {
  db.close();
});

test('opens an isolated SQLite database and initializes the application schema', () => {
  assert.equal(db.open, true);
  assert.equal(db.pragma('database_list')[0].file, '');
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1);

  const tables = new Set(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => name),
  );
  for (const table of ['users', 'sessions', 'resources', 'social_posts', 'events']) {
    assert.ok(tables.has(table), `expected ${table} table to exist`);
  }
});

test('enforces required user fields and case-insensitive unique email addresses', () => {
  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, password_salt, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertUser.run('user-1', 'Test Learner', 'learner@example.test', 'hash', 'salt', '2026-01-01');
  assert.throws(
    () => insertUser.run('user-2', 'Duplicate Learner', 'LEARNER@example.test', 'hash', 'salt', '2026-01-01'),
    /UNIQUE constraint failed/i,
  );
});

test('enforces foreign keys when storing a session', () => {
  assert.throws(
    () => db.prepare(`
      INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
      VALUES (?, ?, ?, ?)
    `).run('token', 'missing-user', Date.now() + 60_000, '2026-01-01'),
    /FOREIGN KEY constraint failed/i,
  );
});
