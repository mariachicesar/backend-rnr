import './testDatabase';
import 'express-async-errors';
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import express from 'express';
import request from 'supertest';
import prisma from '../src/config/database';
import authRoutes from '../src/routes/auth';

const app = express().use(express.json()).use('/api/auth', authRoutes);
const EMAIL = 'invented.person@example.com';
const password = 'invented-test-password';

describe('accounts', () => {
  const clear = () => prisma.user.deleteMany({ where: { email: EMAIL } });
  beforeEach(clear);
  after(async () => {
    await clear();
    await prisma.$disconnect();
  });

  it('cannot be created by the public', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: EMAIL, password, name: 'Invented' });
    assert.equal(res.status, 404);
    assert.equal(await prisma.user.count({ where: { email: EMAIL } }), 0);
  });

  it('can still sign in', async () => {
    await prisma.user.create({
      data: { email: EMAIL, role: 'admin', hashedPassword: await bcrypt.hash(password, 10) },
    });
    const res = await request(app).post('/api/auth/login').send({ email: EMAIL, password });
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.role, 'admin');
  });
});
