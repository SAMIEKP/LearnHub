import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { env } from '../config/env.js';

export function openDatabase({ nodeEnv = env.nodeEnv, databasePath = env.databasePath } = {}) {
  const filename = nodeEnv === 'test' ? ':memory:' : databasePath;

  if (filename !== ':memory:') {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  }

  const connection = new Database(filename);
  connection.pragma('foreign_keys = ON');

  if (filename !== ':memory:') {
    connection.pragma('journal_mode = WAL');
  }

  return connection;
}
