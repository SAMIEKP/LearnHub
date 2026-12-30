import { openDatabase } from './connection.js';

export const db = openDatabase();
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    created_at TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Student' CHECK (role IN ('Admin', 'Teacher', 'Student')),
    is_verified INTEGER NOT NULL DEFAULT 1 CHECK (is_verified IN (0, 1)),
    school TEXT NOT NULL DEFAULT 'Not specified',
    form TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL DEFAULT '',
    registration_number TEXT NOT NULL DEFAULT '',
    staff_number TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    subjects TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    visibility TEXT NOT NULL DEFAULT 'Only me'
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS social_accounts (
    provider TEXT NOT NULL CHECK (provider IN ('google', 'facebook')),
    provider_user_id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (provider, provider_user_id)
  );
  CREATE INDEX IF NOT EXISTS social_accounts_user_idx ON social_accounts(user_id);

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS resources (
    id TEXT PRIMARY KEY,
    contributor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT 'General',
    form TEXT NOT NULL DEFAULT '',
    resource_type TEXT NOT NULL CHECK (resource_type IN ('book', 'paper', 'video')),
    author TEXT NOT NULL,
    school TEXT NOT NULL,
    board TEXT,
    examination_year INTEGER,
    duration TEXT,
    file_name TEXT NOT NULL,
    storage_name TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    mime_type TEXT NOT NULL,
    created_at TEXT NOT NULL,
    review_status TEXT NOT NULL DEFAULT 'verified' CHECK (review_status IN ('pending', 'verified', 'rejected'))
  );
  CREATE INDEX IF NOT EXISTS resources_created_at_idx ON resources(created_at DESC);

  CREATE TABLE IF NOT EXISTS resource_ratings (
    resource_id TEXT NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    updated_at TEXT NOT NULL,
    PRIMARY KEY (resource_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS resource_ratings_user_idx ON resource_ratings(user_id, updated_at DESC);

  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS password_reset_tokens_expiry_idx ON password_reset_tokens(expires_at);

  CREATE TABLE IF NOT EXISTS social_posts (
    id TEXT PRIMARY KEY,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_type TEXT NOT NULL CHECK (post_type IN ('question', 'image', 'video')),
    content TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL DEFAULT '',
    class_form TEXT NOT NULL DEFAULT '',
    topic TEXT NOT NULL DEFAULT '',
    related_resource_id TEXT,
    image_data TEXT,
    image_alt TEXT NOT NULL DEFAULT '',
    image_caption TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    moderation_status TEXT NOT NULL DEFAULT 'visible' CHECK (moderation_status IN ('visible', 'removed')),
    moderated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    moderated_at TEXT
  );
  CREATE INDEX IF NOT EXISTS social_posts_created_at_idx ON social_posts(created_at DESC);

  CREATE TABLE IF NOT EXISTS social_comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    parent_comment_id TEXT REFERENCES social_comments(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS social_comments_post_idx ON social_comments(post_id, created_at);

  CREATE TABLE IF NOT EXISTS social_reactions (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_id TEXT NOT NULL,
    target_type TEXT NOT NULL CHECK (target_type IN ('post', 'comment')),
    reaction_type TEXT NOT NULL CHECK (reaction_type IN ('like', 'repost')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, target_id, target_type, reaction_type)
  );

  CREATE TABLE IF NOT EXISTS social_follows (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_key TEXT NOT NULL,
    target_type TEXT NOT NULL CHECK (target_type IN ('person', 'school')),
    target_name TEXT NOT NULL,
    target_role TEXT NOT NULL DEFAULT '',
    target_school TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, target_key, target_type)
  );

  CREATE TABLE IF NOT EXISTS social_hidden_posts (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id TEXT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, post_id)
  );

  CREATE TABLE IF NOT EXISTS social_post_reports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id TEXT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK (category IN ('spam', 'harassment', 'inappropriate', 'copyright', 'other')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed')),
    created_at TEXT NOT NULL,
    UNIQUE (user_id, post_id)
  );

  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    starts_at TEXT NOT NULL,
    ends_at TEXT,
    location TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS events_starts_at_idx ON events(starts_at);

  CREATE TABLE IF NOT EXISTS event_reminders (
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notified_at TEXT,
    created_at TEXT NOT NULL,
    PRIMARY KEY (event_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS book_questions (
    id TEXT PRIMARY KEY,
    resource_id TEXT NOT NULL,
    resource_title TEXT NOT NULL DEFAULT '',
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    created_at TEXT NOT NULL,
    answer TEXT,
    answered_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    answered_at TEXT
  );
  CREATE INDEX IF NOT EXISTS book_questions_resource_idx ON book_questions(resource_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS book_questions_author_idx ON book_questions(author_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS book_questions_answerer_idx ON book_questions(answered_by_id, answered_at DESC);

  CREATE TABLE IF NOT EXISTS user_library (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    resource_id TEXT NOT NULL,
    resource_json TEXT NOT NULL,
    saved_at TEXT NOT NULL,
    PRIMARY KEY (user_id, resource_id)
  );

  CREATE TABLE IF NOT EXISTS reading_progress (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    resource_id TEXT NOT NULL,
    resource_json TEXT NOT NULL,
    progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    page_info TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, resource_id)
  );

  CREATE TABLE IF NOT EXISTS resource_collections (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS resource_collection_items (
    collection_id TEXT NOT NULL REFERENCES resource_collections(id) ON DELETE CASCADE,
    resource_id TEXT NOT NULL,
    resource_json TEXT NOT NULL,
    added_at TEXT NOT NULL,
    PRIMARY KEY (collection_id, resource_id)
  );
  CREATE TABLE IF NOT EXISTS resource_reports (
    id TEXT PRIMARY KEY,
    resource_id TEXT NOT NULL,
    resource_title TEXT NOT NULL,
    reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed')),
    created_at TEXT NOT NULL
  );
`);

const userColumns = db.pragma('table_info(users)');
if (!userColumns.some((column) => column.name === 'role')) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'Student' CHECK (role IN ('Admin', 'Teacher', 'Student'))");
}
if (!userColumns.some((column) => column.name === 'is_verified')) {
  db.exec('ALTER TABLE users ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 1 CHECK (is_verified IN (0, 1))');
}
const profileColumns = new Set(db.pragma('table_info(users)').map((column) => column.name));
const profileMigrations = {
  school: "TEXT NOT NULL DEFAULT 'Not specified'",
  form: "TEXT NOT NULL DEFAULT ''",
  department: "TEXT NOT NULL DEFAULT ''",
  registration_number: "TEXT NOT NULL DEFAULT ''",
  staff_number: "TEXT NOT NULL DEFAULT ''",
  phone: "TEXT NOT NULL DEFAULT ''",
  subjects: "TEXT NOT NULL DEFAULT ''",
  bio: "TEXT NOT NULL DEFAULT ''",
  visibility: "TEXT NOT NULL DEFAULT 'Only me'",
};
for (const [column, definition] of Object.entries(profileMigrations)) {
  if (!profileColumns.has(column)) db.exec(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
}
const resourceColumns = new Set(db.pragma('table_info(resources)').map((column) => column.name));
if (!resourceColumns.has('form')) {
  db.exec("ALTER TABLE resources ADD COLUMN form TEXT NOT NULL DEFAULT ''");
}
if (!resourceColumns.has('review_status')) {
  db.exec("ALTER TABLE resources ADD COLUMN review_status TEXT NOT NULL DEFAULT 'verified' CHECK (review_status IN ('pending', 'verified', 'rejected'))");
}
const postColumns = new Set(db.pragma('table_info(social_posts)').map((column) => column.name));
if (!postColumns.has('moderation_status')) {
  db.exec("ALTER TABLE social_posts ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'visible' CHECK (moderation_status IN ('visible', 'removed'))");
}
if (!postColumns.has('moderated_by')) db.exec('ALTER TABLE social_posts ADD COLUMN moderated_by TEXT REFERENCES users(id) ON DELETE SET NULL');
if (!postColumns.has('moderated_at')) db.exec('ALTER TABLE social_posts ADD COLUMN moderated_at TEXT');
const questionColumns = new Set(db.pragma('table_info(book_questions)').map((column) => column.name));
if (!questionColumns.has('resource_title')) db.exec("ALTER TABLE book_questions ADD COLUMN resource_title TEXT NOT NULL DEFAULT ''");

db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
db.prepare('DELETE FROM password_reset_tokens WHERE expires_at <= ?').run(Date.now());
