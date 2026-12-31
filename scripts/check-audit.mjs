// `npm audit` for what the app is built from: fails on a high or critical advisory that nobody has looked at yet.
// npm itself cannot leave out an advisory that does not reach the app, so those stand here with the reason.
import { spawnSync } from 'node:child_process';

/** Advisory -> why it cannot reach the app. Look again when the package or the way it is used changes. */
const ACCEPTED = {
  // Both in `domutils`, which react-native-svg uses only in `react-native-svg/css`. The app never imports that part, and
  // its bundle does not hold it (checked 2026-12-31).
  'GHSA-42h4-gpjh-8xhf': 'domutils, not in the app',
  'GHSA-67qx-9g9r-35qr': 'domutils, not in the app',
};

const { stdout } = spawnSync('npm', ['audit', '--omit=dev', '--json'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
let report;
try {
  report = JSON.parse(stdout);
} catch {
  report = {};
}
if (!report.vulnerabilities) {
  console.error('npm audit gave no report:', report.message ?? report.error?.summary ?? 'unknown');
  process.exit(1);
}

const found = new Map();
for (const { via } of Object.values(report.vulnerabilities)) {
  for (const v of via) {
    if (typeof v === 'string' || !['high', 'critical'].includes(v.severity)) continue;
    found.set(v.url.split('/').pop(), v);
  }
}
const open = [...found].filter(([id]) => !(id in ACCEPTED));
const past = Object.keys(ACCEPTED).filter((id) => !found.has(id));
if (past.length) console.warn(`No longer reported, take out of the list: ${past.join(', ')}`);
for (const [id, v] of open) console.error(`${v.severity}: ${v.name}: ${v.title} (${id})`);
if (open.length) process.exit(1);
process.stdout.write(
  `OK: no new high or critical advisory (${found.size} known, not in the app).\n`
);
