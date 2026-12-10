const assert = require('node:assert/strict');
const net = require('node:net');
const { spawn } = require('node:child_process');

const base = 'http://localhost:8092/api/v1';
const headers = { 'Content-Type': 'application/json', 'X-DentoBee-Request': 'DentoBee' };
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const messages = [];
const sockets = new Set();

const smtp = net.createServer(socket => {
  sockets.add(socket);
  socket.on('close', () => sockets.delete(socket));
  socket.write('220 Test SMTP\r\n');
  let buffer = '';
  let message = null;
  socket.on('data', chunk => {
    buffer += chunk.toString();
    for (let lineEnd; (lineEnd = buffer.indexOf('\r\n')) >= 0;) {
      const line = buffer.slice(0, lineEnd);
      buffer = buffer.slice(lineEnd + 2);
      if (message !== null) {
        if (line === '.') {
          messages.push(message);
          message = null;
          socket.write('250 Stored\r\n');
        } else {
          message += line + '\n';
        }
      } else if (line === 'DATA') {
        message = '';
        socket.write('354 Continue\r\n');
      } else if (line === 'QUIT') {
        socket.end('221 Bye\r\n');
      } else {
        socket.write('250 OK\r\n');
      }
    }
  });
});

function request(path, method = 'GET', body, cookie) {
  return fetch(base + path, {
    method, headers: { ...headers, ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual',
  });
}

(async () => {
  await new Promise(resolve => smtp.listen(0, '127.0.0.1', resolve));
  const api = spawn(process.env.DENTOBEE_TEST_JAVA || 'java', ['-jar','backend/target/dentobee-api-0.1.0-SNAPSHOT.jar'], {
    env: {
      ...process.env, SERVER_PORT: '8092', SPRING_MAIL_HOST: '127.0.0.1',
      SPRING_MAIL_PORT: String(smtp.address().port), SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH: 'false',
      SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE: 'false', DENTOBEE_MAIL_FROM: 'local@example.test',
      DENTOBEE_PUBLIC_URL: 'http://localhost:5173', DENTOBEE_SECURE_COOKIE: 'false',
      DENTOBEE_GOOGLE_CLIENT_ID: 'test-client', DENTOBEE_GOOGLE_CLIENT_SECRET: 'test-secret',
    },
    stdio: ['ignore','pipe','pipe'],
  });
  let logs = '';
  let spawnError;
  api.on('error', error => { spawnError = error; });
  api.stdout.on('data', data => { logs += data; });
  api.stderr.on('data', data => { logs += data; });
  try {
    let ready;
    for (let i = 0; i < 60; i++) {
      if (spawnError) throw spawnError;
      if (api.exitCode !== null) throw new Error(logs);
      try {
        ready = await request('/auth/options');
        if (ready.ok) break;
      } catch {}
      await delay(500);
    }
    assert.ok(ready?.ok, logs);
    assert.deepEqual(await ready.json(), { google: true, passwordReset: true });
    const google = await request('/auth/google?mode=register');
    assert.equal(google.status, 303);
    const provider = new URL(google.headers.get('location'));
    assert.equal(provider.origin, 'https://accounts.google.com');
    assert.equal(provider.searchParams.get('redirect_uri'), 'http://localhost:5173/api/v1/auth/google/callback');
    assert.equal(provider.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(provider.searchParams.get('prompt'), 'select_account');
    const googleLogin = await request('/auth/google?mode=login');
    assert.equal(new URL(googleLogin.headers.get('location')).searchParams.get('prompt'), 'select_account');
    assert.ok(provider.searchParams.get('state') && provider.searchParams.get('nonce'));
    const oauthCookie = google.headers.get('set-cookie').split(';')[0];
    const invalid = await request('/auth/google/callback?state=invalid&code=fake','GET',undefined,oauthCookie);
    assert.equal(invalid.headers.get('location'), '/login?google=failed');
    assert.equal((await request('/google/registration','POST',{name:'Test'},oauthCookie)).status, 401);

    const email = 'reset-test-' + Date.now() + '@example.test';
    const password = 'Original-secret-2026!';
    const newPassword = 'Updated-secret-2026!';
    const registered = await request('/register','POST',{
      name:'Test Owner', clinic:'Recovery Smoke Clinic', timezone:'Asia/Kolkata', email, password,
    });
    assert.equal(registered.status, 200);
    const originalSession = registered.headers.get('set-cookie').split(';')[0];
    const known = await request('/auth/password/forgot','POST',{email});
    const unknown = await request('/auth/password/forgot','POST',{email:'missing-' + email});
    assert.equal(known.status, 200);
    assert.equal(unknown.status, 200);
    assert.deepEqual(await known.json(), await unknown.json());
    for (let i = 0; i < 100 && !messages.length; i++) await delay(100);
    assert.equal(messages.length, 1);
    const match = messages[0].match(/reset-password#token=([A-Za-z0-9_-]+)/);
    assert.ok(match, 'The reset email must contain a reset link');
    const reset = { token: match[1], password: newPassword };
    assert.equal((await request('/auth/password/reset','POST',reset)).status, 200);
    assert.equal((await request('/auth/password/reset','POST',reset)).status, 400);
    assert.equal((await request('/session','GET',undefined,originalSession)).status, 401);
    assert.equal((await request('/login','POST',{email,password})).status, 401);
    assert.equal((await request('/login','POST',{email,password:newPassword})).status, 200);
    console.log('Recovery and Google redirect checks passed.');
  } finally {
    api.kill();
    for (const socket of sockets) socket.destroy();
    smtp.close();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
