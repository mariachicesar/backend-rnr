"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminLeadRouter = exports.CLIENT_IP_HEADER = void 0;
exports.createPublicLeadRouter = createPublicLeadRouter;
const express_1 = require("express");
const express_rate_limit_1 = require("express-rate-limit");
const leads_1 = require("../services/leads");
/** The website's server sends the visitor's address here, since it makes the call itself. */
exports.CLIENT_IP_HEADER = 'x-lead-client-ip';
function invalid(res, error) {
    return res.status(400).json({
        error: 'Invalid lead',
        details: error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
    });
}
// ─── Public ───────────────────────────────────────────────────────────────────
function createPublicLeadRouter(options = {}) {
    const router = (0, express_1.Router)();
    const windowMs = options.windowMs ?? 10 * 60 * 1000;
    // The visitor address below comes from a header that a direct caller can
    // fake, so one cap covers everybody together. It answers 503, which the
    // website treats as "could not save" and falls back to the email.
    const totalLimiter = (0, express_rate_limit_1.rateLimit)({
        windowMs,
        limit: options.totalLimit ?? 100,
        standardHeaders: false,
        legacyHeaders: false,
        keyGenerator: () => 'all',
        statusCode: 503,
        message: { error: 'Too many leads at once' },
    });
    const limiter = (0, express_rate_limit_1.rateLimit)({
        windowMs,
        limit: options.limit ?? 5,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        keyGenerator: (req) => {
            const forwarded = req.headers[exports.CLIENT_IP_HEADER];
            const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded) || req.ip || 'unknown';
            return (0, express_rate_limit_1.ipKeyGenerator)(ip);
        },
        message: { error: 'Too many requests. Please try again later or call us.' },
    });
    router.post('/', limiter, totalLimiter, async (req, res) => {
        const parsed = leads_1.PublicLeadSchema.safeParse(req.body);
        if (!parsed.success)
            return invalid(res, parsed.error);
        const { website, source, ...contact } = parsed.data;
        // Spam trap: a real visitor never sees this field. Answer as if it worked,
        // save nothing, and tell the caller so that no email is sent either.
        if (website && website.trim()) {
            console.warn('[public/leads] spam trap filled; nothing saved');
            return res.status(200).json({ success: true, spam: true });
        }
        try {
            const lead = await (0, leads_1.createLead)({ ...contact, intake: 'contact_form', source });
            return res.status(201).json({ success: true, id: lead.id, channel: lead.channel });
        }
        catch (error) {
            if (error instanceof leads_1.DuplicateLeadError) {
                return res.status(409).json({ error: 'This request was already received', duplicate: true, id: error.leadId });
            }
            console.error('[public/leads]', error);
            return res.status(500).json({ error: 'Failed to save lead' });
        }
    });
    return router;
}
// ─── Admin ────────────────────────────────────────────────────────────────────
exports.adminLeadRouter = (0, express_1.Router)();
exports.adminLeadRouter.get('/', async (req, res) => {
    const parsed = leads_1.ListLeadsQuerySchema.safeParse(req.query);
    if (!parsed.success)
        return res.status(400).json({ error: 'Invalid query' });
    res.json(await (0, leads_1.listLeads)(parsed.data));
});
exports.adminLeadRouter.post('/', async (req, res) => {
    const parsed = leads_1.ManualLeadSchema.safeParse(req.body);
    if (!parsed.success)
        return invalid(res, parsed.error);
    try {
        const lead = await (0, leads_1.createLead)({ ...parsed.data, intake: 'phone' });
        res.status(201).json(lead);
    }
    catch (error) {
        if (error instanceof leads_1.DuplicateLeadError) {
            return res.status(409).json({ error: 'This lead was already added a moment ago', duplicate: true, id: error.leadId });
        }
        throw error;
    }
});
exports.adminLeadRouter.patch('/:id', async (req, res) => {
    const parsed = leads_1.UpdateLeadSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: 'Invalid update' });
    try {
        res.json(await (0, leads_1.updateLead)(req.params.id, parsed.data));
    }
    catch (error) {
        if (error instanceof leads_1.LeadNotFoundError)
            return res.status(404).json({ error: 'Lead not found' });
        throw error;
    }
});
exports.adminLeadRouter.post('/:id/convert', async (req, res) => {
    try {
        res.json(await (0, leads_1.convertLead)(req.params.id, req.user.id));
    }
    catch (error) {
        if (error instanceof leads_1.LeadNotFoundError)
            return res.status(404).json({ error: 'Lead not found' });
        throw error;
    }
});
//# sourceMappingURL=leads.js.map