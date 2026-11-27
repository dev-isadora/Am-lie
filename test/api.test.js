const test = require('node:test');
const assert = require('node:assert');
process.env.LOCAL_DB = ':memory:';
process.env.ADMIN_EMAIL = 'isa@teste.com';
process.env.ADMIN_PASSWORD = 'senha-forte-123';
const db = require('../server/db');
const { createServer, ensureAdmin } = require('../server/index');

test('login, salvar e ler o progresso', async () => {
  await db.init(); await ensureAdmin();
  const srv = createServer().listen(0); const base = `http://127.0.0.1:${srv.address().port}/api`;
  try {
    assert.equal((await fetch(base + '/state')).status, 401);
    assert.equal((await fetch(base + '/login', { method: 'POST', body: JSON.stringify({ email: 'isa@teste.com', password: 'errada' }) })).status, 401);
    const ok = await fetch(base + '/login', { method: 'POST', body: JSON.stringify({ email: 'ISA@teste.com', password: 'senha-forte-123' }) });
    assert.equal(ok.status, 200);
    const cookie = ok.headers.get('set-cookie').split(';')[0];
    assert.deepEqual(await (await fetch(base + '/state', { headers: { cookie } })).json(), { data: null });
    const put = await fetch(base + '/state', { method: 'PUT', headers: { cookie }, body: JSON.stringify({ log: { '2026-11-28': { cont: 2 } }, kv: {} }) });
    assert.equal(put.status, 200);
    assert.equal((await fetch(base + '/state', { method: 'PUT', headers: { cookie }, body: JSON.stringify({ log: [] }) })).status, 400);
    const got = await (await fetch(base + '/state', { headers: { cookie } })).json();
    assert.deepEqual(got.data.log, { '2026-11-28': { cont: 2 } });
    await fetch(base + '/logout', { method: 'POST', headers: { cookie } });
    assert.equal((await fetch(base + '/state', { headers: { cookie } })).status, 401);
    assert.equal((await fetch(base.replace('/api', '') + '/../server/db.js')).status !== 200, true);
  } finally { srv.close(); }
});
