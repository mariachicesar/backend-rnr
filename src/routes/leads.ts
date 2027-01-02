/**
 * Leads
 *
 * Public, mounted at /api/public/leads (no auth):
 *   POST /            Save a lead from the website
 *
 * Admin, mounted at /api/leads with authMiddleware + adminMiddleware:
 *   GET    /              List leads, newest first (filters: status, channel, limit, offset)
 *   POST   /              Add a lead by hand, usually after a phone call
 *   PATCH  /:id           Change status or lost reason
 *   POST   /:id/convert   Create the client and a draft estimate
 */

import { Router, Request, Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import {
  DuplicateLeadError,
  LeadNotFoundError,
  ListLeadsQuerySchema,
  ManualLeadSchema,
  PublicLeadSchema,
  UpdateLeadSchema,
  convertLead,
  createLead,
  listLeads,
  updateLead,
} from '../services/leads';

/** The website's server sends the visitor's address here, since it makes the call itself. */
export const CLIENT_IP_HEADER = 'x-lead-client-ip';

function invalid(res: Response, error: z.ZodError) {
  return res.status(400).json({
    error: 'Invalid lead',
    details: error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
  });
}

// ─── Public ───────────────────────────────────────────────────────────────────

export function createPublicLeadRouter(options: { limit?: number; totalLimit?: number; windowMs?: number } = {}) {
  const router = Router();
  const windowMs = options.windowMs ?? 10 * 60 * 1000;

  // The visitor address below comes from a header that a direct caller can
  // fake, so one cap covers everybody together. It answers 503, which the
  // website treats as "could not save" and falls back to the email.
  const totalLimiter = rateLimit({
    windowMs,
    limit: options.totalLimit ?? 100,
    standardHeaders: false,
    legacyHeaders: false,
    keyGenerator: () => 'all',
    statusCode: 503,
    message: { error: 'Too many leads at once' },
  });

  const limiter = rateLimit({
    windowMs,
    limit: options.limit ?? 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req: Request) => {
      const forwarded = req.headers[CLIENT_IP_HEADER];
      const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded) || req.ip || 'unknown';
      return ipKeyGenerator(ip);
    },
    message: { error: 'Too many requests. Please try again later or call us.' },
  });

  router.post('/', limiter, totalLimiter, async (req: Request, res: Response) => {
    const parsed = PublicLeadSchema.safeParse(req.body);
    if (!parsed.success) return invalid(res, parsed.error);

    const { website, source, ...contact } = parsed.data;

    // Spam trap: a real visitor never sees this field. Answer as if it worked,
    // save nothing, and tell the caller so that no email is sent either.
    if (website && website.trim()) {
      console.warn('[public/leads] spam trap filled; nothing saved');
      return res.status(200).json({ success: true, spam: true });
    }

    try {
      const lead = await createLead({ ...contact, intake: 'contact_form', source });
      return res.status(201).json({ success: true, id: lead.id, channel: lead.channel });
    } catch (error) {
      if (error instanceof DuplicateLeadError) {
        return res.status(409).json({ error: 'This request was already received', duplicate: true, id: error.leadId });
      }
      console.error('[public/leads]', error);
      return res.status(500).json({ error: 'Failed to save lead' });
    }
  });

  return router;
}

// ─── Admin ────────────────────────────────────────────────────────────────────

export const adminLeadRouter = Router();

adminLeadRouter.get('/', async (req: AuthRequest, res: Response) => {
  const parsed = ListLeadsQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid query' });
  res.json(await listLeads(parsed.data));
});

adminLeadRouter.post('/', async (req: AuthRequest, res: Response) => {
  const parsed = ManualLeadSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);

  try {
    const lead = await createLead({ ...parsed.data, intake: 'phone' });
    res.status(201).json(lead);
  } catch (error) {
    if (error instanceof DuplicateLeadError) {
      return res.status(409).json({ error: 'This lead was already added a moment ago', duplicate: true, id: error.leadId });
    }
    throw error;
  }
});

adminLeadRouter.patch('/:id', async (req: AuthRequest, res: Response) => {
  const parsed = UpdateLeadSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid update' });

  try {
    res.json(await updateLead(req.params.id, parsed.data));
  } catch (error) {
    if (error instanceof LeadNotFoundError) return res.status(404).json({ error: 'Lead not found' });
    throw error;
  }
});

adminLeadRouter.post('/:id/convert', async (req: AuthRequest, res: Response) => {
  try {
    res.json(await convertLead(req.params.id, req.user!.id));
  } catch (error) {
    if (error instanceof LeadNotFoundError) return res.status(404).json({ error: 'Lead not found' });
    throw error;
  }
});
