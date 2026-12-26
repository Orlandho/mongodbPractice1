import { spawnSync } from 'node:child_process';

const isTty = Boolean(process.stdin.isTTY && process.stdout.isTTY);
const ttyFlags = isTty ? ['-it'] : ['-T'];
const extraArgs = process.argv.slice(2);

const result = spawnSync(
  'docker',
  [
    'compose',
    'exec',
    ...ttyFlags,
    'mongodb',
    'sh',
    '-c',
    'exec mongosh --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin "$@"',
    '--',
    ...extraArgs,
  ],
  { stdio: 'inherit' },
);

if (result.error) {
  console.error(`No se pudo abrir mongosh en Docker: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 0);
