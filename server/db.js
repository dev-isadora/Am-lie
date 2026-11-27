// Banco de dados: Turso quando TURSO_DATABASE_URL estiver definido (no Render);
// sem ele, um SQLite local do próprio Node (para testes no computador).
const path = require('node:path');
const fs = require('node:fs');

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS study_state (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];

let impl;
const isRemote = Boolean(process.env.TURSO_DATABASE_URL);

if (isRemote) {
  const { createClient } = require('@libsql/client');
  const client = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  impl = {
    async run(sql, ...args) { await client.execute({ sql, args }); },
    async get(sql, ...args) { const r = await client.execute({ sql, args }); return r.rows[0] ? { ...r.rows[0] } : undefined; },
  };
} else {
  const { DatabaseSync } = require('node:sqlite');
  const file = process.env.LOCAL_DB || path.join(__dirname, '..', 'data', 'estudos.db');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  impl = {
    async run(sql, ...args) { db.prepare(sql).run(...args); },
    async get(sql, ...args) { return db.prepare(sql).get(...args); },
  };
}

async function init() {
  for (const sql of SCHEMA) await impl.run(sql);
}

module.exports = { run: (...a) => impl.run(...a), get: (...a) => impl.get(...a), init, isRemote };
