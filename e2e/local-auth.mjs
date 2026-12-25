// Accounts on this computer only, to try sign-up, password reset, email confirmation and sign-in: the Firebase Auth
// emulator, the website's own server on a throwaway in-memory database, and a mail catcher that prints the links
// instead of sending them. The `demo-` project name keeps Firebase's tools away from every real project.
//   WEB_REPO=../bustandeen node e2e/local-auth.mjs          (server 5021, Firebase 9099, mail 2525)
// The app: Metro with EXPO_PUBLIC_API_URL=http://10.0.2.2:5021/api EXPO_PUBLIC_AUTH_EMULATOR=http://localhost:9099
// (development builds only). Links point to bustandeen.com; use their codes against this server, not the website.
import { spawn } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PROJECT = 'demo-bustandeen';
const backend = join(resolve(process.env.WEB_REPO ?? '../bustandeen'), 'backend');
const require = createRequire(join(backend, 'package.json'));
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const mail = createServer((socket) => {
  let body = null;
  socket.setEncoding('utf8');
  socket.on('error', () => undefined);
  socket.write('220 local\r\n');
  let buffer = '';
  socket.on('data', (chunk) => {
    buffer += chunk;
    for (let end = buffer.indexOf('\r\n'); end >= 0; end = buffer.indexOf('\r\n')) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (body !== null) {
        if (line !== '.') {
          body += `${line}\n`;
          continue;
        }
        const text = body.replace(/=\n/g, '').replace(/=3D/g, '=');
        const to = /^To: (.*)$/m.exec(text)?.[1];
        const link = /https:\/\/bustandeen\.com\/\S+/.exec(text)?.[0];
        process.stdout.write(`MAIL to ${to}: ${link}\n`);
        body = null;
        socket.write('250 ok\r\n');
      } else if (/^EHLO/i.test(line)) socket.write('250-local\r\n250 AUTH PLAIN\r\n');
      else if (/^AUTH/i.test(line)) socket.write('235 ok\r\n');
      else if (/^DATA/i.test(line)) {
        body = '';
        socket.write('354 go\r\n');
      } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
      else socket.write('250 ok\r\n');
    }
  });
}).listen(2525, '127.0.0.1');

const folder = mkdtempSync(join(tmpdir(), 'bustandeen-auth-'));
writeFileSync(
  join(folder, 'firebase.json'),
  JSON.stringify({
    emulators: { auth: { host: '127.0.0.1', port: 9099 }, ui: { enabled: false } },
  })
);
const firebase = spawn(
  'npx',
  ['--yes', 'firebase-tools@16.0.1', 'emulators:start', '--only', 'auth', '--project', PROJECT],
  { cwd: folder, stdio: 'inherit' }
);

// A replica set: the server's writes use transactions, which a single database refuses.
const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const api = spawn(process.execPath, ['--import', require.resolve('tsx'), 'src/index.ts'], {
  cwd: backend,
  stdio: 'inherit',
  // Only these: a `.env` beside the server never replaces a variable that is already set.
  env: {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: 'development',
    PORT: '5021', // not 5001: `local-api.mjs` may be running too
    MONGODB_URI: mongo.getUri('e2e'),
    DEV_AUTH_BYPASS: '',
    FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
    FIREBASE_PROJECT_ID: PROJECT,
    FIREBASE_CLIENT_EMAIL: `local@${PROJECT}.example`,
    FIREBASE_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    // Private fields (cycle days, notes on āyāt) are stored encrypted: a new key for each throwaway database.
    FIELD_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    ZOHO_SMTP_HOST: '127.0.0.1',
    ZOHO_SMTP_PORT: '2525',
    ANSAR_SMTP_USER: 'local@example.com',
    ANSAR_SMTP_PASS: 'local',
  },
});

const stop = async () => {
  api.kill();
  firebase.kill('SIGINT');
  mail.close();
  await mongo.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
api.on('exit', stop);
firebase.on('exit', stop);
