import './testDatabase';
import 'express-async-errors';
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import express, { NextFunction, Response } from 'express';
import request from 'supertest';

process.env.RESEND_API_KEY = 'invented-key';

import prisma from '../src/config/database';
import { AuthRequest } from '../src/middleware/auth';
import clientRoutes from '../src/routes/clients';
import estimateRoutes from '../src/routes/estimates';

// Resend is never called: this stands in for its answer.
let resendAnswer: { status: number; body: unknown };
let emailsTried = 0;
globalThis.fetch = (async () => {
  emailsTried += 1;
  return new globalThis.Response(JSON.stringify(resendAnswer.body), {
    status: resendAnswer.status,
    headers: { 'Content-Type': 'application/json' },
  });
}) as typeof fetch;

const USER_ID = 'invented-owner';
const app = express()
  .use(express.json())
  .use((req: AuthRequest, _res: Response, next: NextFunction) => {
    req.user = { id: USER_ID, email: 'owner@example.com', role: 'admin' };
    next();
  })
  .use('/clients', clientRoutes)
  .use('/estimates', estimateRoutes);

async function estimateFor(email: string) {
  const client = await prisma.client.create({ data: { name: 'Invented Client', email, phone: '5550100' } });
  return prisma.estimate.create({
    data: {
      estimateNumber: `T-${client.id.slice(0, 8)}`,
      clientId: client.id,
      userId: USER_ID,
      title: 'Invented job',
      items: '[]',
      subtotal: 0,
      tax: 0,
      total: 0,
    },
  });
}
const statusOf = async (id: string) => (await prisma.estimate.findUniqueOrThrow({ where: { id } })).status;

const clear = async () => {
  await prisma.client.deleteMany({ where: { name: 'Invented Client' } });
  await prisma.user.deleteMany({ where: { id: USER_ID } });
};

beforeEach(async () => {
  await clear();
  await prisma.user.create({ data: { id: USER_ID, email: 'owner@example.com', role: 'admin' } });
  emailsTried = 0;
  resendAnswer = { status: 200, body: { id: 'message-1' } };
});
after(async () => {
  await clear();
  await prisma.$disconnect();
});

describe('sending an estimate', () => {
  it('marks it sent when the email service accepts it', async () => {
    const { id } = await estimateFor('client@example.com');
    const res = await request(app).post(`/estimates/${id}/send`);
    assert.equal(res.status, 200);
    assert.equal(res.body.messageId, 'message-1');
    assert.equal(await statusOf(id), 'sent');
  });

  it('says so when the client has no email address, and tries nothing', async () => {
    const { id } = await estimateFor('');
    const res = await request(app).post(`/estimates/${id}/send`);
    assert.equal(res.status, 400);
    assert.match(res.body.error, /no email address/);
    assert.equal(emailsTried, 0);
    assert.equal(await statusOf(id), 'draft');
  });
});

describe('creating a client', () => {
  const create = (body: object) => request(app).post('/clients').send({ name: 'Invented Client', ...body });

  it('accepts a phone number without an email', async () => {
    const res = await create({ phone: '5550100' });
    assert.equal(res.status, 201);
    assert.equal(res.body.email, '');
  });

  it('lets an email be removed when the phone stays', async () => {
    const { body } = await create({ email: 'client@example.com', phone: '5550100' });
    const res = await request(app).put(`/clients/${body.id}`).send({ email: null });
    assert.equal(res.status, 200);
    assert.equal(res.body.email, '');
  });

  it('refuses a client with neither', async () => {
    assert.equal((await create({})).status, 400);
  });
});
