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
/** The website's server sends the visitor's address here, since it makes the call itself. */
export declare const CLIENT_IP_HEADER = "x-lead-client-ip";
export declare function createPublicLeadRouter(options?: {
    limit?: number;
    totalLimit?: number;
    windowMs?: number;
}): import("express-serve-static-core").Router;
export declare const adminLeadRouter: import("express-serve-static-core").Router;
//# sourceMappingURL=leads.d.ts.map