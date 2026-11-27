const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const db = require('./db');
const auth = require('./auth');

const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const MAX_BODY = 1024 * 1024;

// Limite de tentativas de login: 8 erros em 15 minutos por IP + e-mail.
const fails = new Map();
const WINDOW = 15 * 60 * 1000;
const blocked = (k) => { const f = fails.get(k); if (!f || Date.now() - f.first > WINDOW) { fails.delete(k); return false; } return f.n >= 8; };
const failed = (k) => { const f = fails.get(k); if (!f || Date.now() - f.first > WINDOW) fails.set(k, { n: 1, first: Date.now() }); else f.n++; };

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Dados grandes demais.'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('JSON inválido.'), { status: 400 })); } });
    req.on('error', reject);
  });
}

async function api(req, res, route) {
  if (route === '/health') return send(res, 200, { ok: true });

  if (route === '/login' && req.method === 'POST') {
    const { email, password } = await readJson(req);
    const key = `${req.socket.remoteAddress}|${String(email || '').trim().toLowerCase()}`;
    if (blocked(key)) return send(res, 429, { error: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.' });
    const user = await db.get('SELECT * FROM users WHERE email = ?', String(email || '').trim());
    if (!user || !auth.verifyPassword(String(password || ''), user.password_hash)) {
      failed(key);
      return send(res, 401, { error: 'E-mail ou senha inválidos.' });
    }
    fails.delete(key);
    const token = await auth.createSession(Number(user.id));
    return send(res, 200, { ok: true }, { 'Set-Cookie': auth.sessionCookie(token, req) });
  }

  if (route === '/logout' && req.method === 'POST') {
    const u = await auth.currentUser(req);
    if (u) await db.run('DELETE FROM sessions WHERE token = ?', u.token);
    return send(res, 200, { ok: true }, { 'Set-Cookie': auth.sessionCookie(null, req) });
  }

  const user = await auth.currentUser(req);
  if (!user) return send(res, 401, { error: 'Faça login para continuar.' });

  if (route === '/me' && req.method === 'GET') return send(res, 200, { name: user.name, email: user.email });

  if (route === '/state' && req.method === 'GET') {
    const row = await db.get('SELECT data, updated_at FROM study_state WHERE user_id = ?', user.id);
    return send(res, 200, row ? { data: JSON.parse(row.data), updated_at: row.updated_at } : { data: null });
  }

  if (route === '/state' && req.method === 'PUT') {
    const body = await readJson(req);
    const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    if (!isObj(body.log) || !isObj(body.kv)) return send(res, 400, { error: 'Dados inválidos.' });
    if (body.extra !== undefined && !isObj(body.extra)) return send(res, 400, { error: 'Dados inválidos.' });
    if (body.cfg !== undefined && body.cfg !== null && !isObj(body.cfg)) return send(res, 400, { error: 'Dados inválidos.' });
    // log/kv: marcações da Receita · extra: marcações dos outros concursos · cfg: concursos e configurações
    const data = JSON.stringify({ log: body.log, kv: body.kv, extra: body.extra || {}, cfg: body.cfg || null, v: 2 });
    await db.run(`INSERT INTO study_state (user_id, data, updated_at) VALUES (?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`, user.id, data);
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'Não encontrado.' });
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Página não encontrada.'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

function createServer() {
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    const { pathname } = new URL(req.url, 'http://x');
    try {
      if (pathname.startsWith('/api/')) return await api(req, res, pathname.slice(4));
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
      return serveStatic(req, res, pathname);
    } catch (e) {
      if (!e.status) console.error(e);
      if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Erro interno do servidor.' });
    }
  });
}

/** Cria a conta da Isa a partir de ADMIN_EMAIL e ADMIN_PASSWORD se ainda não houver ninguém. */
async function ensureAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  if (Number((await db.get('SELECT COUNT(*) AS n FROM users')).n) > 0) return;
  await db.run('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)', ADMIN_NAME || 'Isa', ADMIN_EMAIL.trim(), auth.hashPassword(ADMIN_PASSWORD));
  console.log(`Conta criada para ${ADMIN_EMAIL}.`);
}

async function main() {
  if (process.env.RENDER && !db.isRemote) {
    console.error('ERRO: faltam TURSO_DATABASE_URL e TURSO_AUTH_TOKEN no Render (Environment). Sem eles os dados seriam apagados a cada reinício.');
    process.exit(1);
  }
  await db.init();
  await ensureAdmin();
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, () => console.log(`Ada rodando na porta ${port} (banco: ${db.isRemote ? 'Turso' : 'arquivo local'})`));
}

if (require.main === module) main().catch((e) => { console.error('Falha ao iniciar:', e.message); process.exit(1); });

module.exports = { createServer, ensureAdmin };
