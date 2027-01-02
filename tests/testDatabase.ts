// Import this file first in every test file. It points Prisma at the test
// database and refuses to run anywhere but a database on this computer, so a
// test can never reach production whatever .env holds.
import { randomBytes } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  throw new Error('Set TEST_DATABASE_URL to a local test database before running the tests.');
}

const host = new URL(url).hostname;
if (host !== 'localhost' && host !== '127.0.0.1') {
  throw new Error(`TEST_DATABASE_URL must be a database on this computer, not "${host}".`);
}

process.env.DATABASE_URL = url;
// The login code needs a signing key as soon as it is imported.
process.env.JWT_SECRET = randomBytes(32).toString('hex');

export {};
