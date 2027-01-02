import './testDatabase';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import prisma from '../src/config/database';
import { readJwtSecret } from '../src/config/jwtSecret';

const ROOT = path.join(__dirname, '..');
const GOOD_SECRET = randomBytes(16).toString('hex'); // 32 characters
const LOGIN = 'admin@rnrelectrician.com';

type Result = { code: number | null; output: string };

/** Run a script to its end, or stop it as soon as it prints `until`. */
function run(args: string[], env: NodeJS.ProcessEnv, until?: string): Promise<Result> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env } });
    let output = '';
    const timer = setTimeout(() => child.kill(), 60_000);
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      if (until && output.includes(until)) child.kill();
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

const startServer = (secret: string) =>
  run(
    ['--require', 'ts-node/register', 'src/index.ts'],
    { JWT_SECRET: secret, PORT: '0', TS_NODE_TRANSPILE_ONLY: 'true' },
    'Server running'
  );

const setPassword = (password: string) => run(['scripts/seed-admin.js'], { ADMIN_PASSWORD: password });

describe('login signing key', () => {
  const refused: [string, string | undefined][] = [
    ['missing', undefined],
    ['empty', ''],
    ['the old built-in default', 'secret'],
    ['one character short', GOOD_SECRET.slice(1)],
    ['the old example from .env.example', 'your_jwt_secret_key_here_change_in_production'],
    ['the old example from the README', 'your_very_secure_random_string_here'],
  ];

  for (const [label, secret] of refused) {
    it(`refuses a key that is ${label}`, () => {
      assert.throws(() => readJwtSecret({ JWT_SECRET: secret }), /JWT_SECRET/);
    });
  }

  it('accepts a random key of 32 characters', () => {
    assert.equal(readJwtSecret({ JWT_SECRET: GOOD_SECRET }), GOOD_SECRET);
  });

  it('does not start the server with the old built-in default', async () => {
    const { code, output } = await startServer('secret');
    assert.ok(!output.includes('Server running'), 'the server started');
    assert.equal(code, 1);
    assert.match(output, /JWT_SECRET/);
  });

  it('starts the server with a random key', async () => {
    const { output } = await startServer(GOOD_SECRET);
    assert.match(output, /Server running/);
  });
});

describe('scripts/seed-admin.js', () => {
  beforeEach(async () => {
    await prisma.user.deleteMany({ where: { email: LOGIN } });
  });
  after(async () => {
    await prisma.user.deleteMany({ where: { email: LOGIN } });
    await prisma.$disconnect();
  });

  it('creates no account when no password is given', async () => {
    const { code, output } = await setPassword('');
    assert.equal(code, 1);
    assert.match(output, /ADMIN_PASSWORD/);
    assert.equal(await prisma.user.count({ where: { email: LOGIN } }), 0);
  });

  it('leaves the current password alone when the new one is too short', async () => {
    await prisma.user.create({ data: { email: LOGIN, role: 'admin', hashedPassword: 'unchanged' } });
    const { code } = await setPassword('admin123');
    assert.equal(code, 1);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: LOGIN } });
    assert.equal(user.hashedPassword, 'unchanged');
  });

  it('sets the given password on an admin account and never prints it', async () => {
    const { code, output } = await setPassword('invented-test-password');
    assert.equal(code, 0, output);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: LOGIN } });
    assert.equal(user.role, 'admin');
    assert.ok(await bcrypt.compare('invented-test-password', user.hashedPassword ?? ''));
    assert.ok(!output.includes('invented-test-password'));
  });
});
