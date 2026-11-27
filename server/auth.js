const crypto = require('node:crypto');
const { get, run } = require('./db');

const SESSION_DAYS = 60;
const COOKIE = 'estudos_session';

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const orig = Buffer.from(hash, 'hex');
  return orig.length === test.length && crypto.timingSafeEqual(orig, test);
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  await run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)', token, userId, expires);
  return token;
}

function readCookie(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function sessionCookie(token, req) {
  const https = req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === '1';
  const age = token ? SESSION_DAYS * 86400 : 0;
  return `${COOKIE}=${token || ''}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${age}${https ? '; Secure' : ''}`;
}

async function currentUser(req) {
  const token = readCookie(req);
  if (!token) return null;
  const row = await get(`SELECT u.id, u.name, u.email, s.expires_at FROM sessions s
    JOIN users u ON u.id = s.user_id WHERE s.token = ?`, token);
  if (!row || row.expires_at < new Date().toISOString()) return null;
  return { id: Number(row.id), name: row.name, email: row.email, token };
}

module.exports = { hashPassword, verifyPassword, createSession, sessionCookie, currentUser };
