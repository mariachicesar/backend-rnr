# RnR Electrical Admin API

A Node.js Express backend API for managing electrical service estimates, contracts, invoices, and payments with PostgreSQL.

## Features

- **Authentication**: JWT-based auth with role-based access control (admin/user)
- **Client Management**: CRUD operations for client information
- **Estimates**: Create, send, and track estimate acceptance
- **Contracts**: Generate contracts from estimates
- **Invoices**: Create invoices with payment tracking
- **Payments**: Track client payments with multiple payment methods (cash, check, credit card, Zelle)
- **Email Integration**: Using Resend for sending estimates and invoices
- **Payment Reminders**: Automated alerts for overdue invoices (3, 7, 14 days)

## Prerequisites

- Node.js 18+
- PostgreSQL 12+ (AWS RDS recommended)
- Resend API key (for email)

## Setup

### 1. Clone and Install

```bash
npm install
```

### 2. Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Required variables:
- `DATABASE_URL`: PostgreSQL connection string
  - Format: `postgresql://username:password@host:port/database?schema=public`
- `JWT_SECRET`: Random key that signs logins, at least 32 characters. Create one with `openssl rand -hex 32`. The server does not start without it. Changing it signs everyone out.
- `RESEND_API_KEY`: Your Resend API key
- `ADMIN_EMAIL`: Office address that receives replies. Emails are sent from `no-reply@rnrelectrician.com`, which must be verified in the Resend account of `RESEND_API_KEY`
- `FRONTEND_URL`: URL of your frontend application (for email links)
- `STRIPE_SECRET_KEY`: Stripe API secret key used to create Checkout sessions
- `STRIPE_WEBHOOK_SECRET`: Stripe webhook signing secret for `/api/stripe/webhook`

Stripe notes:
- `STRIPE_SECRET_KEY` starts with `sk_...`
- `STRIPE_WEBHOOK_SECRET` starts with `whsec_...`
- The webhook secret is created per webhook endpoint. It is not the same as your API key.
- For local testing, run `stripe listen --forward-to localhost:5000/api/stripe/webhook` and copy the printed `whsec_...` value into `.env`

### 3. Database Setup

#### Option A: Local Development (PostgreSQL locally)

Install PostgreSQL and create a database:

```bash
createdb rnr_electrical
```

Update `DATABASE_URL` in `.env`:
```
DATABASE_URL="postgresql://username:password@localhost:5432/rnr_electrical?schema=public"
```

#### Option B: AWS RDS Setup

1. Create an RDS PostgreSQL instance in AWS Console
2. Get the connection string from RDS
3. Update `DATABASE_URL` in `.env`:
   ```
   DATABASE_URL="postgresql://admin:YourPassword@rnr-db.xxx.us-east-1.rds.amazonaws.com:5432/rnr_electrical?schema=public"
   ```

### 4. Initialize Database

```bash
npm run prisma:migrate
```

This will create all tables and set up the database schema.

### 5. (Optional) Seed Database

To add initial test data:

```bash
npm run seed
```

## Database Migration Workflow

### Normal Day-to-Day Flow

```
1. Edit prisma/schema.prisma locally
2. Run: npm run prisma:migrate    → creates migration file + updates local DB
3. Commit and push the new migration file
4. Deploy: ./scripts/deploy-ec2.sh → automatically runs prisma migrate deploy on the server
```

### Key Rules

| Environment | Command | Notes |
|-------------|---------|-------|
| Local dev | `npm run prisma:migrate` (`prisma migrate dev`) | May reset local DB, creates migration files |
| Production | `prisma migrate deploy` | Never resets, only applies pending migrations. Run via `deploy-ec2.sh`. |
| Production (one-time drift fix) | `npx prisma migrate resolve --applied <migration_name>` | Use when a migration was applied manually and Prisma doesn't know about it |

### What NOT to do in Production

- Never run `prisma migrate dev` on the production server — it can reset your database
- Never run `prisma db push` on production — it bypasses migration history
- Never manually edit tables in production without creating a corresponding migration file locally

### Setting Up a New, Empty Database

The early migrations cannot run on an empty database: one of them was added
later with an earlier date. For a **new, empty** database only, create the
tables from the schema, then record the migrations as applied:

```bash
npx prisma db push
for m in prisma/migrations/*/; do npx prisma migrate resolve --applied "$(basename "$m")"; done
npx prisma migrate status
```

Check first that `DATABASE_URL` is the new database. Later migrations then run
as usual.

### Resolving Migration Drift in Production

If production has tables that aren't in migration history (e.g. added via `db push`):

```bash
# On the production server, mark the migration as already applied without re-running it
DATABASE_URL=<prod-url> npx prisma migrate resolve --applied <migration_name>

# Then future deploys will work normally
npx prisma migrate deploy
```



Start the dev server with hot reload:

```bash
npm run dev
```

Server runs on `http://localhost:5000` by default.

View database in Prisma Studio:

```bash
npm run prisma:studio
```

## API Endpoints

### Authentication
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user profile

### Clients (Protected)
- `GET /api/clients` - List all clients
- `GET /api/clients/:id` - Get client details
- `POST /api/clients` - Create new client
- `PUT /api/clients/:id` - Update client
- `DELETE /api/clients/:id` - Delete client

### Estimates (Protected)
- `GET /api/estimates` - List your estimates
- `GET /api/estimates/:id` - Get estimate details
- `POST /api/estimates` - Create estimate
- `PUT /api/estimates/:id` - Update estimate
- `DELETE /api/estimates/:id` - Delete estimate
- `POST /api/estimates/:id/send` - Record that the website emailed the estimate (sends nothing)
- `POST /api/estimates/:id/mark-sent` - Mark a draft as sent when the client got the link another way, such as by text
- `POST /api/estimates/:id/accept` - Client accepts estimate

### Contracts (Protected)
- `GET /api/contracts` - List your contracts
- `GET /api/contracts/:id` - Get contract details
- `POST /api/contracts` - Create contract
- `PUT /api/contracts/:id` - Update contract
- `DELETE /api/contracts/:id` - Delete contract

### Invoices (Protected)
- `GET /api/invoices` - List your invoices
- `GET /api/invoices/:id` - Get invoice details
- `POST /api/invoices` - Create invoice
- `PUT /api/invoices/:id` - Update invoice
- `DELETE /api/invoices/:id` - Delete invoice
- `POST /api/invoices/:id/send` - Record that the website emailed the invoice (sends nothing)

### Payments (Protected)
- `GET /api/payments` - List all payments
- `GET /api/payments/:id` - Get payment details
- `POST /api/payments` - Record a payment
- `DELETE /api/payments/:id` - Delete payment record

### Leads
- `POST /api/public/leads` - Save a website lead (public, validated, limited to 5 requests per visitor in 10 minutes)
- `GET /api/leads` - List leads, newest first (filters: `status`, `channel`, `limit`, `offset`)
- `POST /api/leads` - Add a phone lead
- `PATCH /api/leads/:id` - Change status or lost reason
- `POST /api/leads/:id/convert` - Create the client and a draft estimate

A booking through `POST /api/public/book` is saved as a lead too.

### Public Payment Tracking
- `GET /api/public/track/invoice/:id?clientId=...` - Fetch invoice for client payment page
- `POST /api/public/track/invoice/:id/checkout` - Create Stripe Checkout session for ACH or card

### Stripe Webhooks
- `POST /api/stripe/webhook` - Receive Stripe payment events and mark invoices as paid/partial

## Building for Production

```bash
npm run build
npm start
```

## Deployment

### AWS EC2/ECS

1. Build Docker image (Dockerfile needed)
2. Push to ECR
3. Deploy to ECS service

### AWS EC2 (Direct VM Deployment)

Use the helper script on your EC2 instance:

```bash
chmod +x ./scripts/deploy-ec2.sh
APP_NAME=rnr-backend BRANCH=main ./scripts/deploy-ec2.sh
```

Or through npm:

```bash
npm run deploy:ec2
```

### Heroku

```bash
heroku create rnr-electrical-api
heroku addons:create heroku-postgresql:standard-0
git push heroku main
heroku run npm run prisma:migrate
```

### DigitalOcean App Platform

1. Connect GitHub repo
2. Set environment variables in dashboard
3. Deploy via dashboard

## Environment Configuration

### Production Environment Variables

```env
NODE_ENV=production
PORT=5000
DATABASE_URL=postgresql://...
JWT_SECRET=<output of: openssl rand -hex 32>
RESEND_API_KEY=re_...
ADMIN_EMAIL=rnrelectrical2@gmail.com
FRONTEND_URL=https://yourdomain.com
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

## Stripe Local Testing

Install the Stripe CLI, authenticate it, and forward webhook events to your local API:

```bash
stripe login
stripe listen --forward-to localhost:5000/api/stripe/webhook
```

Stripe prints a webhook signing secret like `whsec_...` when the listener starts. Use that value for `STRIPE_WEBHOOK_SECRET` in your local `.env`, then restart the backend.

## Database Backup

### AWS RDS Automated Backups

RDS automatically backs up your database. Configure:
- Backup retention period: 30 days
- Backup window: Off-peak hours
- Enable automated backups in RDS console

### Manual Backup

```bash
pg_dump YOUR_DATABASE_URL > backup.sql
```

Restore:
```bash
psql YOUR_DATABASE_URL < backup.sql
```

### Local PostgreSQL to AWS RDS Migration

Use the helper script from your local machine:

```bash
chmod +x ./scripts/migrate-local-db-to-rds.sh
SOURCE_DB_URL='postgresql://local_user:local_pass@localhost:5432/rnr_electrical?schema=public' \
TARGET_DB_URL='postgresql://rds_user:rds_pass@your-rds-host:5432/rnr_electrical?schema=public' \
./scripts/migrate-local-db-to-rds.sh
```

Or through npm:

```bash
SOURCE_DB_URL='postgresql://...' TARGET_DB_URL='postgresql://...' npm run db:migrate:rds
```

## Monitoring & Logging

- Check server logs: `npm run dev` (development)
- Application logs go to stdout
- Set up CloudWatch for AWS deployment

## Testing

Create a `.env.test` file for testing configuration:

```env
DATABASE_URL="postgresql://...test_db"
JWT_SECRET="<output of: openssl rand -hex 32>"
NODE_ENV="test"
```

## Admin Password

To create the admin account, or set a new password on it, run these from the
project folder in Bash. Use at least 12 characters; nothing shows while you type.

```bash
read -rsp "New password: " NEW_PASSWORD; echo
ADMIN_PASSWORD="$NEW_PASSWORD" node scripts/seed-admin.js; unset NEW_PASSWORD
```

## Common Issues

### Server Stops With a `JWT_SECRET` Error

- `JWT_SECRET` in `.env` is missing, shorter than 32 characters or still the example
- Create one with `openssl rand -hex 32`, set it in `.env` and start the server again

### Database Connection Errors

- Verify `DATABASE_URL` format
- Check PostgreSQL is running (local) or RDS security groups allow your IP
- Ensure database and user exist

### Email Not Sending

- Verify `RESEND_API_KEY` is valid
- Check `ADMIN_EMAIL` format
- Verify sender email is authenticated in Resend

### Port Already in Use

Change `PORT` in `.env` or kill existing process:
```bash
lsof -ti:5000 | xargs kill -9
```

## Documentation

- [Prisma Docs](https://www.prisma.io/docs)
- [Express Docs](https://expressjs.com)
- [Resend Docs](https://resend.com/docs)

## License

MIT
