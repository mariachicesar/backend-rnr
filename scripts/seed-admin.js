// Creates the admin account, or sets a new password on it.
// The password comes from ADMIN_PASSWORD and is never printed. See the README.
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const LOGIN = 'admin@rnrelectrician.com';
const MIN_LENGTH = 12;

async function main() {
  const password = process.env.ADMIN_PASSWORD || '';
  if (password.length < MIN_LENGTH) {
    console.error(`Nothing changed: set ADMIN_PASSWORD to at least ${MIN_LENGTH} characters.`);
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient();
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    await prisma.user.upsert({
      where: { email: LOGIN },
      update: { hashedPassword, role: 'admin' },
      create: { email: LOGIN, name: 'Admin', hashedPassword, role: 'admin' },
    });
    console.log(`Password set for ${LOGIN}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
