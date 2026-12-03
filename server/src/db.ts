import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });

export const db = new DatabaseSync(config.databasePath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

const CATEGORY_CHECK = `category IN ('Meetings','Management','Deadlines','HR','Office Politics','Emails','Productivity','Project Management')`;

export function migrate(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT    NOT NULL,
      display_name  TEXT    NOT NULL CHECK (length(display_name) BETWEEN 1 AND 60),
      job_title     TEXT    CHECK (job_title IS NULL OR length(job_title) <= 80),
      bio           TEXT    CHECK (bio IS NULL OR length(bio) <= 280),
      avatar_color  TEXT    NOT NULL DEFAULT 'violet',
      created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS corporate_phrases (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      phrase            TEXT    NOT NULL CHECK (length(phrase) BETWEEN 2 AND 200),
      phrase_normalized TEXT    NOT NULL UNIQUE,
      plain_english     TEXT    NOT NULL CHECK (length(plain_english) BETWEEN 1 AND 500),
      explanation       TEXT    NOT NULL CHECK (length(explanation) BETWEEN 1 AND 1000),
      category          TEXT    NOT NULL CHECK (${CATEGORY_CHECK}),
      example_usage     TEXT    NOT NULL CHECK (length(example_usage) BETWEEN 1 AND 500),
      humour_rating     INTEGER NOT NULL CHECK (humour_rating BETWEEN 1 AND 10),
      user_id           INTEGER REFERENCES users(id) ON DELETE SET NULL,
      is_community      INTEGER NOT NULL DEFAULT 0 CHECK (is_community IN (0,1)),
      ai_generated      INTEGER NOT NULL DEFAULT 0 CHECK (ai_generated IN (0,1)),
      created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_phrases_category ON corporate_phrases(category);
    CREATE INDEX IF NOT EXISTS idx_phrases_user ON corporate_phrases(user_id);
    CREATE INDEX IF NOT EXISTS idx_phrases_created ON corporate_phrases(created_at);

    CREATE TABLE IF NOT EXISTS phrase_votes (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      phrase_id  INTEGER NOT NULL REFERENCES corporate_phrases(id) ON DELETE CASCADE,
      value      INTEGER NOT NULL CHECK (value IN (-1, 1)),
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, phrase_id)
    );
    CREATE INDEX IF NOT EXISTS idx_votes_phrase ON phrase_votes(phrase_id);

    CREATE TABLE IF NOT EXISTS translations (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      direction       TEXT    NOT NULL CHECK (direction IN ('corporate_to_human','human_to_corporate')),
      personality     TEXT,
      intensity       INTEGER CHECK (intensity IS NULL OR intensity BETWEEN 1 AND 10),
      input_text      TEXT    NOT NULL CHECK (length(input_text) BETWEEN 1 AND 2000),
      input_normalized TEXT   NOT NULL,
      translated_text TEXT    NOT NULL,
      explanation     TEXT    NOT NULL DEFAULT '',
      hidden_meaning  TEXT,
      category        TEXT,
      humour_rating   INTEGER CHECK (humour_rating IS NULL OR humour_rating BETWEEN 1 AND 10),
      jargon_score    INTEGER CHECK (jargon_score IS NULL OR jargon_score BETWEEN 0 AND 100),
      details_json    TEXT    NOT NULL DEFAULT '{}',
      created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_translations_user ON translations(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_translations_input ON translations(input_normalized);

    CREATE TABLE IF NOT EXISTS favourites (
      user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      translation_id INTEGER NOT NULL REFERENCES translations(id) ON DELETE CASCADE,
      created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, translation_id)
    );

    CREATE TABLE IF NOT EXISTS daily_phrases (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      day           TEXT    NOT NULL UNIQUE,
      phrase_id     INTEGER REFERENCES corporate_phrases(id) ON DELETE SET NULL,
      phrase        TEXT    NOT NULL,
      translation   TEXT    NOT NULL,
      explanation   TEXT    NOT NULL,
      category      TEXT    NOT NULL,
      humour_rating INTEGER NOT NULL,
      source        TEXT    NOT NULL CHECK (source IN ('ai','dictionary')),
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

migrate();

type Params = SQLInputValue[];

/** Small typed helpers around node:sqlite prepared statements. */
export function all<T>(sql: string, ...params: Params): T[] {
  return db.prepare(sql).all(...params) as T[];
}
export function get<T>(sql: string, ...params: Params): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}
export function run(sql: string, ...params: Params) {
  return db.prepare(sql).run(...params);
}
export function transaction<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
