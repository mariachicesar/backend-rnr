import { z } from 'zod';
import type { Lead, Prisma } from '@prisma/client';
import prisma from '../config/database';

export const LEAD_STATUSES = ['new', 'contacted', 'estimate_sent', 'won', 'lost'] as const;
export const LEAD_CHANNELS = [
  'google_ads',
  'google_profile',
  'organic',
  'social',
  'direct',
  'phone',
  'other',
] as const;
export const LEAD_INTAKES = ['contact_form', 'booking', 'phone'] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];
export type LeadChannel = (typeof LEAD_CHANNELS)[number];
export type LeadIntake = (typeof LEAD_INTAKES)[number];

/** A repeat of the same enquiry inside this window is refused as a duplicate. */
export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

// ─── Schemas ──────────────────────────────────────────────────────────────────

/** Optional text: trimmed, and an empty string counts as not given. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : undefined));

/**
 * Source values come from the visitor's address bar, so an over-long one is
 * cut instead of refused: a long URL must never cost a lead.
 */
const sourceText = (max: number) =>
  z
    .string()
    .nullish()
    .transform((value) => {
      const trimmed = value?.trim().slice(0, max);
      return trimmed ? trimmed : undefined;
    });

export const LeadSourceSchema = z.object({
  gclid: sourceText(255),
  gbraid: sourceText(255),
  wbraid: sourceText(255),
  utm_source: sourceText(255),
  utm_medium: sourceText(255),
  utm_campaign: sourceText(255),
  utm_term: sourceText(255),
  utm_content: sourceText(255),
  landingPage: sourceText(2000),
  referrer: sourceText(2000),
});

export type LeadSource = z.infer<typeof LeadSourceSchema>;

const contactFields = {
  name: z.string().trim().min(1, 'Name is required').max(255),
  email: z
    .union([z.literal(''), z.string().trim().email('Email is not valid').max(255)])
    .nullish()
    .transform((value) => (value ? value.toLowerCase() : undefined)),
  phone: optionalText(50).refine(
    (value) => value === undefined || value.replace(/\D/g, '').length >= 7,
    'Phone number is not valid'
  ),
  service: optionalText(255),
  message: optionalText(5000),
  zipCode: optionalText(20),
  clientType: optionalText(100),
  companyName: optionalText(255),
};

const needsContact = (lead: { email?: string; phone?: string }) => Boolean(lead.email || lead.phone);
const needsContactMessage = { message: 'A phone number or an email is required', path: ['phone'] };

/** What the public website may send. `website` is the spam trap: people never fill it. */
export const PublicLeadSchema = z
  .object({
    ...contactFields,
    website: z.string().max(500).nullish(),
    source: LeadSourceSchema.optional(),
  })
  .refine(needsContact, needsContactMessage);

/** A lead an admin types in, usually after a phone call. */
export const ManualLeadSchema = z
  .object({
    ...contactFields,
    channel: z.enum(LEAD_CHANNELS).default('phone'),
  })
  .refine(needsContact, needsContactMessage);

export const UpdateLeadSchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    lostReason: optionalText(500),
  })
  .refine((update) => update.status !== undefined || update.lostReason !== undefined, {
    message: 'Nothing to update',
  });

export const ListLeadsQuerySchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  channel: z.enum(LEAD_CHANNELS).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

// ─── Channel ──────────────────────────────────────────────────────────────────

const PROFILE_SOURCES = /^(gbp|gmb|google[-_ ]?(my[-_ ]?business|business[-_ ]?profile|business|profile|maps))$/;
const SOCIAL_SOURCES = /^(facebook|fb|instagram|ig|meta|tiktok|linkedin|nextdoor|youtube|twitter|x|pinterest)$/;
const PAID_MEDIUMS = /^(cpc|ppc|paid|paidsearch|paid[-_ ]search|sem)$/;
const SEARCH_HOSTS = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|brave)\./;
const SOCIAL_HOSTS = /(^|\.)(facebook|instagram|tiktok|linkedin|nextdoor|youtube|pinterest|twitter|x|t)\.(com|co)$/;
const OWN_HOSTS = /(^|\.)rnrelectrician\.com$|^localhost$|^127\.0\.0\.1$/;

function hostOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

/**
 * One simple channel for a lead, from the most reliable signal to the least:
 * a Google Ads click id, then the utm values, then the referring site.
 */
export function deriveChannel(source: Partial<LeadSource> | undefined): LeadChannel {
  if (!source) return 'direct';
  if (source.gclid || source.gbraid || source.wbraid) return 'google_ads';

  const utmSource = source.utm_source?.toLowerCase();
  const utmMedium = source.utm_medium?.toLowerCase();

  if (utmSource || utmMedium) {
    if (utmSource && PROFILE_SOURCES.test(utmSource)) return 'google_profile';
    if (utmSource === 'google' && utmMedium && PAID_MEDIUMS.test(utmMedium)) return 'google_ads';
    if ((utmSource && SOCIAL_SOURCES.test(utmSource)) || (utmMedium && /social/.test(utmMedium))) {
      return 'social';
    }
    if (utmMedium === 'organic') return 'organic';
    return 'other';
  }

  const referrerHost = hostOf(source.referrer);
  if (!referrerHost || OWN_HOSTS.test(referrerHost)) return 'direct';
  if (SEARCH_HOSTS.test(referrerHost)) return 'organic';
  if (SOCIAL_HOSTS.test(referrerHost)) return 'social';
  return 'other';
}

// ─── Create ───────────────────────────────────────────────────────────────────

export class DuplicateLeadError extends Error {
  constructor(public readonly leadId: string) {
    super('Duplicate lead');
    this.name = 'DuplicateLeadError';
  }
}

export class LeadNotFoundError extends Error {
  constructor() {
    super('Lead not found');
    this.name = 'LeadNotFoundError';
  }
}

type LeadContact = {
  name: string;
  email?: string;
  phone?: string;
  service?: string;
  message?: string;
  zipCode?: string;
  clientType?: string;
  companyName?: string;
};

type NewLead = LeadContact & {
  intake: LeadIntake;
  channel?: LeadChannel;
  source?: LeadSource;
  appointmentId?: string;
};

/** The same person sending the same enquiry again within the window. */
async function findRecentDuplicate(lead: NewLead): Promise<Lead | null> {
  const sameContact: Prisma.LeadWhereInput[] = [];
  if (lead.email) sameContact.push({ email: lead.email });
  if (lead.phone) sameContact.push({ phone: lead.phone });
  if (sameContact.length === 0) return null;

  return prisma.lead.findFirst({
    where: {
      OR: sameContact,
      intake: lead.intake,
      service: lead.service ?? null,
      message: lead.message ?? null,
      createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createLead(lead: NewLead): Promise<Lead> {
  const duplicate = await findRecentDuplicate(lead);
  if (duplicate) throw new DuplicateLeadError(duplicate.id);

  const source = lead.source;
  return prisma.lead.create({
    data: {
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      service: lead.service,
      message: lead.message,
      zipCode: lead.zipCode,
      clientType: lead.clientType,
      companyName: lead.companyName,
      intake: lead.intake,
      channel: lead.channel ?? deriveChannel(source),
      gclid: source?.gclid,
      gbraid: source?.gbraid,
      wbraid: source?.wbraid,
      utmSource: source?.utm_source,
      utmMedium: source?.utm_medium,
      utmCampaign: source?.utm_campaign,
      utmTerm: source?.utm_term,
      utmContent: source?.utm_content,
      landingPage: source?.landingPage,
      referrer: source?.referrer,
      appointmentId: lead.appointmentId,
    },
  });
}

/**
 * Save a website booking as a lead. A booking is never refused because of its
 * source values, so anything unreadable there is dropped.
 */
export async function recordBookingLead(booking: {
  appointmentId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  service?: string | null;
  message?: string | null;
  source?: unknown;
}): Promise<Lead> {
  const source = LeadSourceSchema.safeParse(booking.source ?? {});
  return createLead({
    name: booking.name.trim().slice(0, 255),
    email: booking.email?.trim().toLowerCase().slice(0, 255) || undefined,
    phone: booking.phone?.trim().slice(0, 50) || undefined,
    service: booking.service?.trim().slice(0, 255) || undefined,
    message: booking.message?.trim().slice(0, 5000) || undefined,
    intake: 'booking',
    source: source.success ? source.data : undefined,
    appointmentId: booking.appointmentId,
  });
}

// ─── Read and update ──────────────────────────────────────────────────────────

const leadListInclude = {
  client: { select: { id: true, name: true } },
  estimate: { select: { id: true, estimateNumber: true, status: true } },
} satisfies Prisma.LeadInclude;

export async function listLeads(query: z.infer<typeof ListLeadsQuerySchema>) {
  const where: Prisma.LeadWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.channel ? { channel: query.channel } : {}),
  };

  const [leads, total] = await Promise.all([
    prisma.lead.findMany({
      where,
      include: leadListInclude,
      orderBy: { createdAt: 'desc' },
      take: query.limit,
      skip: query.offset,
    }),
    prisma.lead.count({ where }),
  ]);

  return { leads, total };
}

export async function updateLead(id: string, update: z.infer<typeof UpdateLeadSchema>) {
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) throw new LeadNotFoundError();

  const now = new Date();
  const data: Prisma.LeadUpdateInput = {};

  if (update.status && update.status !== lead.status) {
    data.status = update.status;
    if (update.status !== 'new' && !lead.contactedAt) data.contactedAt = now;
    if (update.status === 'won') data.wonAt = now;
    if (update.status === 'lost') data.lostAt = now;
  }

  const nextStatus = update.status ?? lead.status;
  if (nextStatus === 'lost') {
    if (update.lostReason !== undefined) data.lostReason = update.lostReason;
  } else if (lead.lostReason) {
    // A lead that is no longer lost keeps no reason for having been lost.
    data.lostReason = null;
  }

  return prisma.lead.update({ where: { id }, data, include: leadListInclude });
}

// ─── Convert ──────────────────────────────────────────────────────────────────

async function nextEstimateNumber(tx: Prisma.TransactionClient): Promise<string> {
  const latest = await tx.estimate.findFirst({ orderBy: { createdAt: 'desc' } });
  const number = latest ? parseInt(latest.estimateNumber.split('-')[1], 10) + 1 : 1001;
  return `EST-${number}`;
}

/**
 * Turn a lead into a client and a draft estimate in one step. An existing
 * client with the same email or phone is reused. Converting twice changes
 * nothing the second time.
 */
export async function convertLead(id: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findUnique({ where: { id } });
    if (!lead) throw new LeadNotFoundError();

    let clientId = lead.clientId;
    if (!clientId) {
      const existing = lead.email
        ? await tx.client.findFirst({ where: { email: { equals: lead.email, mode: 'insensitive' } } })
        : lead.phone
          ? await tx.client.findFirst({ where: { phone: lead.phone } })
          : null;

      const client =
        existing ??
        (await tx.client.create({
          data: {
            name: lead.name,
            // Client.email is required; a phone-only lead has none yet.
            email: lead.email ?? '',
            phone: lead.phone,
            zipCode: lead.zipCode,
            notes: lead.companyName ? `Company: ${lead.companyName}` : null,
          },
        }));
      clientId = client.id;
    }

    let estimateId = lead.estimateId;
    if (!estimateId) {
      const estimate = await tx.estimate.create({
        data: {
          estimateNumber: await nextEstimateNumber(tx),
          clientId,
          userId,
          title: `${lead.service ?? 'Electrical work'} - ${lead.name}`.slice(0, 255),
          description: lead.message,
          items: '[]',
          subtotal: 0,
          tax: 0,
          total: 0,
          status: 'draft',
        },
      });
      estimateId = estimate.id;
    }

    return tx.lead.update({
      where: { id },
      data: {
        clientId,
        estimateId,
        ...(lead.status === 'new' ? { status: 'contacted', contactedAt: lead.contactedAt ?? new Date() } : {}),
      },
      include: leadListInclude,
    });
  });
}
