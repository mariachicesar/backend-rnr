-- CreateTable
CREATE TABLE "Lead" (
    "id" VARCHAR(255) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255),
    "phone" VARCHAR(50),
    "service" VARCHAR(255),
    "message" TEXT,
    "zipCode" VARCHAR(20),
    "clientType" VARCHAR(100),
    "companyName" VARCHAR(255),
    "status" VARCHAR(50) NOT NULL DEFAULT 'new',
    "lostReason" VARCHAR(500),
    "intake" VARCHAR(50) NOT NULL DEFAULT 'contact_form',
    "channel" VARCHAR(50) NOT NULL DEFAULT 'direct',
    "gclid" VARCHAR(255),
    "gbraid" VARCHAR(255),
    "wbraid" VARCHAR(255),
    "utmSource" VARCHAR(255),
    "utmMedium" VARCHAR(255),
    "utmCampaign" VARCHAR(255),
    "utmTerm" VARCHAR(255),
    "utmContent" VARCHAR(255),
    "landingPage" VARCHAR(2000),
    "referrer" VARCHAR(2000),
    "clientId" VARCHAR(255),
    "estimateId" VARCHAR(255),
    "appointmentId" VARCHAR(255),
    "contactedAt" TIMESTAMP(3),
    "wonAt" TIMESTAMP(3),
    "lostAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Lead_status_idx" ON "Lead"("status");

-- CreateIndex
CREATE INDEX "Lead_channel_idx" ON "Lead"("channel");

-- CreateIndex
CREATE INDEX "Lead_createdAt_idx" ON "Lead"("createdAt");

-- CreateIndex
CREATE INDEX "Lead_email_idx" ON "Lead"("email");

-- CreateIndex
CREATE INDEX "Lead_phone_idx" ON "Lead"("phone");

-- CreateIndex
CREATE INDEX "Lead_clientId_idx" ON "Lead"("clientId");

-- CreateIndex
CREATE INDEX "Lead_estimateId_idx" ON "Lead"("estimateId");

-- CreateIndex
CREATE INDEX "Lead_appointmentId_idx" ON "Lead"("appointmentId");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_estimateId_fkey" FOREIGN KEY ("estimateId") REFERENCES "Estimate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

