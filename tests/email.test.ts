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
import invoiceRoutes from '../src/routes/invoices';
import publicRoutes from '../src/routes/public';

// Resend is never called: this stands in for its answer.
let resendAnswer: { status: number; body: unknown };
let emails: { from: string; to: string }[] = [];
globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
  emails.push(JSON.parse(String(init.body)));
  return new globalThis.Response(JSON.stringify(resendAnswer.body), {
    status: resendAnswer.status,
    headers: { 'Content-Type': 'application/json' },
  });
}) as typeof fetch;

const USER_ID = 'invented-owner';
const OTHER_USER_ID = 'invented-other-owner';
const app = express()
  .use(express.json())
  .use((req: AuthRequest, _res: Response, next: NextFunction) => {
    req.user = { id: USER_ID, email: 'owner@example.com', role: 'admin' };
    next();
  })
  .use('/clients', clientRoutes)
  .use('/estimates', estimateRoutes)
  .use('/invoices', invoiceRoutes)
  .use('/public', publicRoutes);

async function estimateFor(email: string, data: { status?: string; total?: number } = {}) {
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
      ...data,
    },
  });
}
const statusOf = async (id: string) => (await prisma.estimate.findUniqueOrThrow({ where: { id } })).status;

const clear = async () => {
  await prisma.emailLog.deleteMany({ where: { recipient: 'client@example.com' } });
  await prisma.client.deleteMany({ where: { name: 'Invented Client' } });
  await prisma.user.deleteMany({ where: { id: { in: [USER_ID, OTHER_USER_ID] } } });
};

beforeEach(async () => {
  await clear();
  await prisma.user.create({ data: { id: USER_ID, email: 'owner@example.com', role: 'admin' } });
  emails = [];
  resendAnswer = { status: 200, body: { id: 'message-1' } };
});
after(async () => {
  await clear();
  await prisma.$disconnect();
});

const delivery = { recipient: 'client@example.com', subject: 'Estimate #1', body: '<p>Invented</p>' };

describe('recording that the website emailed an estimate', () => {
  it('marks it sent and keeps the email, without emailing again', async () => {
    const { id } = await estimateFor('client@example.com');
    const res = await request(app).post(`/estimates/${id}/send`).send(delivery);
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'sent');
    const saved = await prisma.estimate.findUniqueOrThrow({ where: { id }, include: { emailLogs: true } });
    assert.equal(saved.status, 'sent');
    assert.ok(saved.sentAt);
    assert.deepEqual(
      saved.emailLogs.map((log) => [log.recipient, log.subject, log.body, log.status]),
      [['client@example.com', 'Estimate #1', '<p>Invented</p>', 'sent']]
    );
    assert.equal(emails.length, 0);
  });

  it('keeps an accepted estimate accepted when it is emailed again', async () => {
    const { id } = await estimateFor('client@example.com', { status: 'accepted' });
    const res = await request(app).post(`/estimates/${id}/send`).send(delivery);
    assert.equal(res.body.status, 'accepted');
    assert.equal(await statusOf(id), 'accepted');
  });

  it('is refused when the client has no email address', async () => {
    const { id } = await estimateFor('');
    const res = await request(app).post(`/estimates/${id}/send`).send({});
    assert.equal(res.status, 400);
    assert.match(res.body.error, /no email address/);
    assert.equal(await statusOf(id), 'draft');
  });
});

describe('marking an estimate sent by text or by hand', () => {
  it('marks a draft sent without an email, also for a client with only a phone', async () => {
    const { id } = await estimateFor('');
    const res = await request(app).post(`/estimates/${id}/mark-sent`).send({});
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'sent');
    const saved = await prisma.estimate.findUniqueOrThrow({ where: { id }, include: { emailLogs: true } });
    assert.equal(saved.status, 'sent');
    assert.ok(saved.sentAt);
    assert.equal(saved.emailLogs.length, 0);
    assert.equal(emails.length, 0);
  });

  it("keeps the client's answer", async () => {
    for (const status of ['accepted', 'rejected']) {
      const { id } = await estimateFor('', { status });
      const res = await request(app).post(`/estimates/${id}/mark-sent`).send({});
      assert.equal(res.status, 200);
      assert.equal(res.body.status, status);
      assert.equal(await statusOf(id), status);
    }
  });

  it("does not touch another user's estimate", async () => {
    const { id } = await estimateFor('');
    await prisma.user.create({ data: { id: OTHER_USER_ID, email: 'other@example.com', role: 'admin' } });
    await prisma.estimate.update({ where: { id }, data: { userId: OTHER_USER_ID } });
    const res = await request(app).post(`/estimates/${id}/mark-sent`).send({});
    assert.equal(res.status, 404);
    assert.equal(await statusOf(id), 'draft');
  });
});

describe('recording that the website emailed an invoice', () => {
  it('keeps it sent after a later edit', async () => {
    const { clientId } = await estimateFor('client@example.com');
    const fields = { clientId, title: 'Invented invoice', items: [], subtotal: 100, tax: 0, total: 100 };
    const { body: invoice } = await request(app).post('/invoices').send(fields);
    const res = await request(app).post(`/invoices/${invoice.id}/send`).send(delivery);
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'sent');
    await request(app).put(`/invoices/${invoice.id}`).send({ ...fields, title: 'Edited' });
    const saved = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { emailLogs: true } });
    assert.equal(saved.status, 'sent');
    assert.ok(saved.sentAt);
    assert.equal(saved.emailLogs.length, 1);
    assert.equal(emails.length, 0);
  });
});

describe('the automatic deposit invoice', () => {
  const accept = async () => {
    const { id, clientId } = await estimateFor('client@example.com', { status: 'sent', total: 1000 });
    const res = await request(app).post(`/public/track/estimate/${id}`).send({ clientId, action: 'accept' });
    assert.equal(res.status, 200);
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: res.body.depositInvoice.id } });
    return { message: res.body.message as string, status: invoice.status };
  };

  it('is emailed from the verified address and marked sent', async () => {
    const { message, status } = await accept();
    assert.equal(status, 'sent');
    assert.match(message, /We sent your deposit invoice/);
    assert.equal(emails.length, 1);
    assert.match(emails[0].from, /<no-reply@rnrelectrician\.com>/);
  });

  it('stays a draft when the email service refuses it', async () => {
    resendAnswer = {
      status: 403,
      body: { statusCode: 403, name: 'validation_error', message: 'The domain is not verified.' },
    };
    const { message, status } = await accept();
    assert.equal(status, 'draft');
    assert.match(message, /email delivery failed/);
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
