export function getUserById(database, id) {
  return database.prepare('SELECT * FROM users WHERE id = ?').get(id) ?? null;
}

export function createUser(database, user) {
  const {
    id,
    name,
    email,
    passwordHash,
    passwordSalt,
    createdAt,
    role = 'Student',
  } = user;

  database.prepare(`
    INSERT INTO users (id, name, email, password_hash, password_salt, created_at, role)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, name, email, passwordHash, passwordSalt, createdAt, role);

  return getUserById(database, id);
}
