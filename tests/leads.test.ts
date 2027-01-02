import './testDatabase';
import 'express-async-errors';
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import express from 'express';
import request from 'supertest';
import prisma from '../src/config/database';
import { AuthRequest } from '../src/middleware/auth';
import { adminLeadRouter, createPublicLeadRouter } from '../src/routes/leads';
import { deriveChannel, recordBookingLead } from '../src/services/leads';

// Every person below is invented.
const ADMIN_ID = 'test-admin';

function buildApp(limit = 100, totalLimit = 100) {
  const app = express();
  app.use(express.json());
  app.use('/api/public/leads', createPublicLeadRouter({ limit, totalLimit }));
  app.use(
    '/api/leads',
    (req: AuthRequest, _res, next) => {
      req.user = { id: ADMIN_ID, email: 'admin@example.test', role: 'admin' };
      next();
    },
    adminLeadRouter
  );
  return app;
}

const visitor = {
  name: 'Pat Example',
  phone: '(555) 010-0199',
  email: 'pat@example.test',
  type: 'panel',
  message: 'Need a 200A panel quote',
};

/** The website sends the service as `type`; the route stores it as `service`. */
function lead(overrides: Record<string, unknown> = {}) {
  const { type, ...rest } = visitor;
  return { ...rest, service: type, ...overrides };
}

beforeEach(async () => {
  await prisma.lead.deleteMany({});
  await prisma.estimate.deleteMany({});
  await prisma.appointment.deleteMany({});
  await prisma.client.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.user.create({ data: { id: ADMIN_ID, email: 'admin@example.test', role: 'admin' } });
});

after(async () => {
  await prisma.$disconnect();
});

describe('deriveChannel', () => {
  const cases: Array<[string, Parameters<typeof deriveChannel>[0], string]> = [
    ['no source at all', undefined, 'direct'],
    ['a Google Ads click id', { gclid: 'abc' }, 'google_ads'],
    ['an iOS Google Ads id', { wbraid: 'abc' }, 'google_ads'],
    ['a click id wins over utm values', { gbraid: 'abc', utm_source: 'facebook' }, 'google_ads'],
    ['google paid search by utm', { utm_source: 'google', utm_medium: 'cpc' }, 'google_ads'],
    ['the Google Business Profile link', { utm_source: 'gbp', utm_medium: 'organic' }, 'google_profile'],
    ['a social utm source', { utm_source: 'instagram' }, 'social'],
    ['an organic utm medium', { utm_source: 'newsletter-site', utm_medium: 'organic' }, 'organic'],
    ['an unknown utm source', { utm_source: 'flyer' }, 'other'],
    ['a search engine referrer', { referrer: 'https://www.google.com/' }, 'organic'],
    ['a social referrer', { referrer: 'https://l.facebook.com/l.php' }, 'social'],
    ['our own site as referrer', { referrer: 'https://www.rnrelectrician.com/services' }, 'direct'],
    ['another site as referrer', { referrer: 'https://example.org/list' }, 'other'],
    ['an unreadable referrer', { referrer: 'not a url' }, 'direct'],
  ];

  for (const [name, source, expected] of cases) {
    it(`${name} is ${expected}`, () => {
      assert.equal(deriveChannel(source), expected);
    });
  }
});

describe('POST /api/public/leads', () => {
  it('saves a lead with a Google Ads click id and the google_ads channel', async () => {
    const res = await request(buildApp())
      .post('/api/public/leads')
      .send(
        lead({
          zipCode: '91101',
          source: {
            gclid: 'TEST-GCLID-123',
            utm_campaign: 'panel-upgrade',
            landingPage: '/services/panel-upgrade?gclid=TEST-GCLID-123',
            referrer: 'https://www.google.com/',
          },
        })
      );

    assert.equal(res.status, 201);
    assert.equal(res.body.channel, 'google_ads');

    const saved = await prisma.lead.findUniqueOrThrow({ where: { id: res.body.id } });
    assert.equal(saved.gclid, 'TEST-GCLID-123');
    assert.equal(saved.channel, 'google_ads');
    assert.equal(saved.utmCampaign, 'panel-upgrade');
    assert.equal(saved.landingPage, '/services/panel-upgrade?gclid=TEST-GCLID-123');
    assert.equal(saved.status, 'new');
    assert.equal(saved.intake, 'contact_form');
    assert.equal(saved.service, 'panel');
    assert.equal(saved.zipCode, '91101');
  });

  it('saves a phone-only lead with no source as direct', async () => {
    const res = await request(buildApp())
      .post('/api/public/leads')
      .send({ name: 'Sam Example', phone: '555-010-0142' });

    assert.equal(res.status, 201);
    assert.equal(res.body.channel, 'direct');
  });

  it('cuts an over-long landing page instead of refusing the lead', async () => {
    const res = await request(buildApp())
      .post('/api/public/leads')
      .send(lead({ source: { landingPage: `/${'a'.repeat(5000)}` } }));

    assert.equal(res.status, 201);
    const saved = await prisma.lead.findUniqueOrThrow({ where: { id: res.body.id } });
    assert.equal(saved.landingPage?.length, 2000);
  });

  const invalid: Array<[string, Record<string, unknown>]> = [
    ['no name', { name: '   ', phone: '555-010-0142' }],
    ['neither phone nor email', { name: 'Sam Example' }],
    ['an email that is not an email', { name: 'Sam Example', email: 'not-an-email' }],
    ['a phone number with too few digits', { name: 'Sam Example', phone: '12' }],
    ['a message that is too long', { name: 'Sam Example', phone: '555-010-0142', message: 'x'.repeat(5001) }],
  ];

  for (const [name, body] of invalid) {
    it(`refuses ${name}`, async () => {
      const res = await request(buildApp()).post('/api/public/leads').send(body);
      assert.equal(res.status, 400);
      assert.equal(await prisma.lead.count(), 0);
    });
  }

  it('refuses the same enquiry sent twice and keeps one lead', async () => {
    const app = buildApp();
    const first = await request(app).post('/api/public/leads').send(lead());
    const second = await request(app).post('/api/public/leads').send(lead());

    assert.equal(first.status, 201);
    assert.equal(second.status, 409);
    assert.equal(second.body.id, first.body.id);
    assert.equal(await prisma.lead.count(), 1);
  });

  it('refuses more requests than the limit from one visitor', async () => {
    const app = buildApp(3);
    const statuses: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      const res = await request(app)
        .post('/api/public/leads')
        .set('x-lead-client-ip', '203.0.113.7')
        .send(lead({ message: `Request ${i}` }));
      statuses.push(res.status);
    }

    assert.deepEqual(statuses, [201, 201, 201, 429]);
    assert.equal(await prisma.lead.count(), 3);

    const other = await request(app)
      .post('/api/public/leads')
      .set('x-lead-client-ip', '203.0.113.8')
      .send(lead({ message: 'A different visitor' }));
    assert.equal(other.status, 201);
  });

  it('caps all visitors together, so a faked address does not get around the limit', async () => {
    const app = buildApp(5, 2);
    const statuses: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app)
        .post('/api/public/leads')
        .set('x-lead-client-ip', `203.0.113.${i + 1}`)
        .send(lead({ message: `Visitor ${i}` }));
      statuses.push(res.status);
    }
    assert.deepEqual(statuses, [201, 201, 503]);
  });

  it('saves nothing when the spam trap is filled, and says so', async () => {
    const res = await request(buildApp())
      .post('/api/public/leads')
      .send(lead({ website: 'https://spam.example' }));

    assert.equal(res.status, 200);
    assert.equal(res.body.spam, true);
    assert.equal(await prisma.lead.count(), 0);
  });
});

describe('bookings', () => {
  it('saves a booking as a lead linked to its appointment', async () => {
    const appointment = await prisma.appointment.create({
      data: {
        startTime: new Date('2027-02-01T18:00:00Z'),
        endTime: new Date('2027-02-01T19:00:00Z'),
        contactName: 'Pat Example',
        contactEmail: 'pat@example.test',
        contactPhone: '555-010-0199',
      },
    });

    const saved = await recordBookingLead({
      appointmentId: appointment.id,
      name: 'Pat Example',
      email: 'Pat@Example.test',
      phone: '555-010-0199',
      service: 'Booking: estimate',
      source: { utm_source: 'gbp', utm_medium: 'organic' },
    });

    assert.equal(saved.intake, 'booking');
    assert.equal(saved.appointmentId, appointment.id);
    assert.equal(saved.channel, 'google_profile');
    assert.equal(saved.email, 'pat@example.test');
  });

  it('still saves the booking lead when its source cannot be read', async () => {
    const saved = await recordBookingLead({
      appointmentId: (
        await prisma.appointment.create({
          data: { startTime: new Date('2027-02-02T18:00:00Z'), endTime: new Date('2027-02-02T19:00:00Z') },
        })
      ).id,
      name: 'Sam Example',
      phone: '555-010-0142',
      source: 'garbage',
    });

    assert.equal(saved.channel, 'direct');
  });
});

describe('admin /api/leads', () => {
  it('lists leads newest first and filters by status and channel', async () => {
    const app = buildApp();
    await request(app).post('/api/public/leads').send(lead({ message: 'first', source: { gclid: 'g1' } }));
    await request(app).post('/api/public/leads').send(lead({ message: 'second' }));
    await request(app).post('/api/leads').send({ name: 'Lee Example', phone: '555-010-0111', service: 'EV charger' });

    const all = await request(app).get('/api/leads');
    assert.equal(all.status, 200);
    assert.equal(all.body.total, 3);
    assert.deepEqual(
      all.body.leads.map((l: { name: string; message: string | null }) => l.message ?? l.name),
      ['Lee Example', 'second', 'first']
    );

    const ads = await request(app).get('/api/leads?channel=google_ads');
    assert.equal(ads.body.total, 1);
    assert.equal(ads.body.leads[0].message, 'first');

    const phone = await request(app).get('/api/leads?channel=phone&status=new');
    assert.equal(phone.body.total, 1);
    assert.equal(phone.body.leads[0].intake, 'phone');

    assert.equal((await request(app).get('/api/leads?status=nonsense')).status, 400);
  });

  it('records when a lead was contacted, won or lost', async () => {
    const app = buildApp();
    const created = await request(app).post('/api/leads').send({ name: 'Lee Example', phone: '555-010-0111' });
    const id = created.body.id;

    const contacted = await request(app).patch(`/api/leads/${id}`).send({ status: 'contacted' });
    assert.equal(contacted.body.status, 'contacted');
    assert.ok(contacted.body.contactedAt);

    const lost = await request(app).patch(`/api/leads/${id}`).send({ status: 'lost', lostReason: 'Price' });
    assert.equal(lost.body.lostReason, 'Price');
    assert.ok(lost.body.lostAt);

    const won = await request(app).patch(`/api/leads/${id}`).send({ status: 'won' });
    assert.ok(won.body.wonAt);
    assert.equal(won.body.lostReason, null);

    assert.equal((await request(app).patch(`/api/leads/${id}`).send({ status: 'maybe' })).status, 400);
    assert.equal((await request(app).patch('/api/leads/missing').send({ status: 'won' })).status, 404);
  });

  it('converts a lead into a client and a draft estimate, once', async () => {
    const app = buildApp();
    const created = await request(app).post('/api/public/leads').send(lead());
    const id = created.body.id;

    const converted = await request(app).post(`/api/leads/${id}/convert`);
    assert.equal(converted.status, 200);
    assert.equal(converted.body.status, 'contacted');
    assert.equal(converted.body.client.name, 'Pat Example');
    assert.equal(converted.body.estimate.status, 'draft');
    assert.match(converted.body.estimate.estimateNumber, /^EST-\d+$/);

    const again = await request(app).post(`/api/leads/${id}/convert`);
    assert.equal(again.body.client.id, converted.body.client.id);
    assert.equal(again.body.estimate.id, converted.body.estimate.id);
    assert.equal(await prisma.client.count(), 1);
    assert.equal(await prisma.estimate.count(), 1);
  });

  it('reuses a client who already exists with the same email', async () => {
    const app = buildApp();
    const existing = await prisma.client.create({ data: { name: 'Pat Example', email: 'PAT@example.test' } });
    const created = await request(app).post('/api/public/leads').send(lead());

    const converted = await request(app).post(`/api/leads/${created.body.id}/convert`);
    assert.equal(converted.body.client.id, existing.id);
    assert.equal(await prisma.client.count(), 1);
  });

  it('converts a phone-only lead', async () => {
    const app = buildApp();
    const created = await request(app).post('/api/leads').send({ name: 'Lee Example', phone: '555-010-0111' });

    const converted = await request(app).post(`/api/leads/${created.body.id}/convert`);
    assert.equal(converted.status, 200);
    assert.equal(converted.body.client.name, 'Lee Example');
  });
});
