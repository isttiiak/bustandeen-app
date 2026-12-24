// The website's own server on this computer with a throwaway in-memory database, for the Maestro flows. Nothing is
// kept, and it can never reach the live database: the address is always the one this script has just started.
//   WEB_REPO=../bustandeen [NOW=2027-02-18T14:00:00+06:00] node e2e/local-api.mjs      (port 5001)
// NOW moves the server's clock with the emulator's, for days that have not come yet. The app: Metro with
// EXPO_PUBLIC_API_URL=http://localhost:5001/api, signed in with a TEST account (the server does not check the token).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const backend = join(resolve(process.env.WEB_REPO ?? '../bustandeen'), 'backend');
const require = createRequire(join(backend, 'package.json'));
const { MongoMemoryServer } = require('mongodb-memory-server');

const mongo = await MongoMemoryServer.create();
const shift = process.env.NOW ? Date.parse(process.env.NOW) - Date.now() : 0;
if (Number.isNaN(shift)) throw new Error(`NOW is not a date: ${process.env.NOW}`);
const clock = `const D=Date,s=${shift};globalThis.Date=class Date extends D{constructor(...a){a.length?super(...a):super(D.now()+s)}static now(){return D.now()+s}};`;

const api = spawn(
  process.execPath,
  [
    '--import',
    `data:text/javascript,${encodeURIComponent(clock)}`,
    '--import',
    require.resolve('tsx'),
    'src/index.ts',
  ],
  {
    cwd: backend,
    stdio: 'inherit',
    // Only these: a `.env` beside the server never replaces a variable that is already set.
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      NODE_ENV: 'development',
      PORT: '5001',
      MONGODB_URI: mongo.getUri('e2e'),
      DEV_AUTH_BYPASS: '1',
      FIREBASE_PROJECT_ID: '',
      FIREBASE_CLIENT_EMAIL: '',
      FIREBASE_PRIVATE_KEY: '',
    },
  }
);
const stop = async () => {
  api.kill();
  await mongo.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
api.on('exit', stop);
