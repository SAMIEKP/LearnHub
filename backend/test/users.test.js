import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { openDatabase } from '../src/db/connection.js';
import { createUser, getUserById } from '../src/users.js';

let db;

beforeEach(() => {
  db = openDatabase({ nodeEnv: 'test' });
  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created_at TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Student'
        CHECK (role IN ('Admin', 'Teacher', 'Student'))
    );
  `);
});

afterEach(() => {
  db.close();
});

test('creates and reads a user', () => {
  const inserted = createUser(db, {
    id: 'user-1',
    name: 'Amina Banda',
    email: 'amina@example.test',
    passwordHash: 'hash',
    passwordSalt: 'salt',
    createdAt: '2026-01-01',
  });

  assert.equal(inserted.id, 'user-1');
  assert.equal(inserted.role, 'Student');
  assert.deepEqual(getUserById(db, 'user-1'), inserted);
  assert.equal(getUserById(db, 'missing-user'), null);
});

test('updates a user profile', () => {
  createUser(db, {
    id: 'user-1',
    name: 'Amina Banda',
    email: 'amina@example.test',
    passwordHash: 'hash',
    passwordSalt: 'salt',
    createdAt: '2026-01-01',
  });

  db.prepare('UPDATE users SET name = ?, role = ? WHERE id = ?').run('Amina Phiri', 'Teacher', 'user-1');

  const user = db.prepare('SELECT name, role FROM users WHERE id = ?').get('user-1');
  assert.deepEqual(user, { name: 'Amina Phiri', role: 'Teacher' });
});

test('rejects duplicate emails regardless of letter case', () => {
  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, password_salt, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertUser.run('user-1', 'Amina Banda', 'amina@example.test', 'hash', 'salt', '2026-01-01');

  assert.throws(
    () => insertUser.run('user-2', 'Amina Phiri', 'AMINA@example.test', 'hash', 'salt', '2026-01-02'),
    /UNIQUE constraint failed/i,
  );
});

test('rejects roles outside the supported set', () => {
  assert.throws(() => db.prepare(`
    INSERT INTO users (id, name, email, password_hash, password_salt, created_at, role)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('user-1', 'Amina Banda', 'amina@example.test', 'hash', 'salt', '2026-01-01', 'Guest'), /CHECK constraint failed/i);
});
