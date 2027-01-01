import { z } from 'zod';
import type { Lead } from '@prisma/client';
export declare const LEAD_STATUSES: readonly ["new", "contacted", "estimate_sent", "won", "lost"];
export declare const LEAD_CHANNELS: readonly ["google_ads", "google_profile", "organic", "social", "direct", "phone", "other"];
export declare const LEAD_INTAKES: readonly ["contact_form", "booking", "phone"];
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export type LeadChannel = (typeof LEAD_CHANNELS)[number];
export type LeadIntake = (typeof LEAD_INTAKES)[number];
/** A repeat of the same enquiry inside this window is refused as a duplicate. */
export declare const DUPLICATE_WINDOW_MS: number;
export declare const LeadSourceSchema: z.ZodObject<{
    gclid: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    gbraid: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    wbraid: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    utm_source: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    utm_medium: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    utm_campaign: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    utm_term: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    utm_content: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    landingPage: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    referrer: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
}, z.core.$strip>;
export type LeadSource = z.infer<typeof LeadSourceSchema>;
/** What the public website may send. `website` is the spam trap: people never fill it. */
export declare const PublicLeadSchema: z.ZodObject<{
    website: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    source: z.ZodOptional<z.ZodObject<{
        gclid: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
        gbraid: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
        wbraid: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
        utm_source: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
        utm_medium: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
        utm_campaign: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
        utm_term: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
        utm_content: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
        landingPage: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
        referrer: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    }, z.core.$strip>>;
    name: z.ZodString;
    email: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    phone: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    service: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    message: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    zipCode: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    clientType: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    companyName: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
}, z.core.$strip>;
/** A lead an admin types in, usually after a phone call. */
export declare const ManualLeadSchema: z.ZodObject<{
    channel: z.ZodDefault<z.ZodEnum<{
        other: "other";
        phone: "phone";
        google_ads: "google_ads";
        google_profile: "google_profile";
        organic: "organic";
        social: "social";
        direct: "direct";
    }>>;
    name: z.ZodString;
    email: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    phone: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    service: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    message: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    zipCode: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    clientType: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
    companyName: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
}, z.core.$strip>;
export declare const UpdateLeadSchema: z.ZodObject<{
    status: z.ZodOptional<z.ZodEnum<{
        new: "new";
        contacted: "contacted";
        estimate_sent: "estimate_sent";
        won: "won";
        lost: "lost";
    }>>;
    lostReason: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | undefined, string | null | undefined>>;
}, z.core.$strip>;
export declare const ListLeadsQuerySchema: z.ZodObject<{
    status: z.ZodOptional<z.ZodEnum<{
        new: "new";
        contacted: "contacted";
        estimate_sent: "estimate_sent";
        won: "won";
        lost: "lost";
    }>>;
    channel: z.ZodOptional<z.ZodEnum<{
        other: "other";
        phone: "phone";
        google_ads: "google_ads";
        google_profile: "google_profile";
        organic: "organic";
        social: "social";
        direct: "direct";
    }>>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    offset: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
/**
 * One simple channel for a lead, from the most reliable signal to the least:
 * a Google Ads click id, then the utm values, then the referring site.
 */
export declare function deriveChannel(source: Partial<LeadSource> | undefined): LeadChannel;
export declare class DuplicateLeadError extends Error {
    readonly leadId: string;
    constructor(leadId: string);
}
export declare class LeadNotFoundError extends Error {
    constructor();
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
export declare function createLead(lead: NewLead): Promise<Lead>;
/**
 * Save a website booking as a lead. A booking is never refused because of its
 * source values, so anything unreadable there is dropped.
 */
export declare function recordBookingLead(booking: {
    appointmentId: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    service?: string | null;
    message?: string | null;
    source?: unknown;
}): Promise<Lead>;
export declare function listLeads(query: z.infer<typeof ListLeadsQuerySchema>): Promise<{
    leads: ({
        client: {
            id: string;
            name: string;
        } | null;
        estimate: {
            id: string;
            status: string;
            estimateNumber: string;
        } | null;
    } & {
        id: string;
        email: string | null;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        clientId: string | null;
        service: string | null;
        status: string;
        appointmentId: string | null;
        phone: string | null;
        zipCode: string | null;
        gclid: string | null;
        gbraid: string | null;
        wbraid: string | null;
        landingPage: string | null;
        referrer: string | null;
        message: string | null;
        clientType: string | null;
        companyName: string | null;
        channel: string;
        lostReason: string | null;
        intake: string;
        utmSource: string | null;
        utmMedium: string | null;
        utmCampaign: string | null;
        utmTerm: string | null;
        utmContent: string | null;
        estimateId: string | null;
        contactedAt: Date | null;
        wonAt: Date | null;
        lostAt: Date | null;
    })[];
    total: number;
}>;
export declare function updateLead(id: string, update: z.infer<typeof UpdateLeadSchema>): Promise<{
    client: {
        id: string;
        name: string;
    } | null;
    estimate: {
        id: string;
        status: string;
        estimateNumber: string;
    } | null;
} & {
    id: string;
    email: string | null;
    name: string;
    createdAt: Date;
    updatedAt: Date;
    clientId: string | null;
    service: string | null;
    status: string;
    appointmentId: string | null;
    phone: string | null;
    zipCode: string | null;
    gclid: string | null;
    gbraid: string | null;
    wbraid: string | null;
    landingPage: string | null;
    referrer: string | null;
    message: string | null;
    clientType: string | null;
    companyName: string | null;
    channel: string;
    lostReason: string | null;
    intake: string;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    utmTerm: string | null;
    utmContent: string | null;
    estimateId: string | null;
    contactedAt: Date | null;
    wonAt: Date | null;
    lostAt: Date | null;
}>;
/**
 * Turn a lead into a client and a draft estimate in one step. An existing
 * client with the same email or phone is reused. Converting twice changes
 * nothing the second time.
 */
export declare function convertLead(id: string, userId: string): Promise<{
    client: {
        id: string;
        name: string;
    } | null;
    estimate: {
        id: string;
        status: string;
        estimateNumber: string;
    } | null;
} & {
    id: string;
    email: string | null;
    name: string;
    createdAt: Date;
    updatedAt: Date;
    clientId: string | null;
    service: string | null;
    status: string;
    appointmentId: string | null;
    phone: string | null;
    zipCode: string | null;
    gclid: string | null;
    gbraid: string | null;
    wbraid: string | null;
    landingPage: string | null;
    referrer: string | null;
    message: string | null;
    clientType: string | null;
    companyName: string | null;
    channel: string;
    lostReason: string | null;
    intake: string;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    utmTerm: string | null;
    utmContent: string | null;
    estimateId: string | null;
    contactedAt: Date | null;
    wonAt: Date | null;
    lostAt: Date | null;
}>;
export {};
//# sourceMappingURL=leads.d.ts.map