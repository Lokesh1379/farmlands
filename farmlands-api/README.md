# FarmLand API

This repository contains the Fastify backend. Use Node.js 24 and npm with the supplied package-lock.json. Run API commands here. The combined GitHub Actions workflow lives at the project root.

## Verify from a clean checkout

```sh
npm ci
npm run check
node scripts/smoke.mjs
npm audit
```

The check runs TypeScript, builds the server and runs Vitest. The tests provision temporary MongoDB 7.0.24 replica sets on localhost. The first run may download MongoDB. Set MONGOMS_SYSTEM_BINARY to an absolute path to an installed mongod for offline testing. No application credentials are needed. The smoke script starts the compiled API with dummy production settings on a temporary port. Run it in an isolated environment. It creates indexes twice and requests /api/v1/health before sending SIGTERM.

## Configure and run

1. Copy .env.example to .env locally. Inject production credentials from your secrets manager. Replace credentials carried in the old archive before use. Generate a random OTP_HASH_SECRET with at least 32 characters. Changing it invalidates outstanding OTPs.
2. Use MongoDB Atlas or a replica set that supports transactions. Set MONGODB_URI, GOOGLE_CLIENT_ID and SMTP fields. Set FRONTEND_URL to the exact browser origin without a trailing slash.
3. MOCK logs test SMS codes and only works in development. Production requires HTTPS, SMS_PROVIDER=MSG91, MSG91_AUTH_KEY and MSG91_TEMPLATE_ID. The MSG91 Flow template must accept the lowercase variable otp. Verify template approval, timing, delivery and failure handling in staging. Provider acceptance does not confirm handset delivery.
4. Run npm run build, then npm run db:indexes with an authorized database account before serving requests. Production disables automatic indexes. The command creates registered indexes without dropping existing ones. Resolve duplicate records or index conflicts before proceeding.
5. Run npm start. The default port is 4000. The example binds to 127.0.0.1. Set HOST=0.0.0.0 only when external binding is required and allowed. Check GET /api/v1/health for HTTP 200. Terminate TLS at the deployment boundary. Review trusted proxy settings, rate limiting across instances and cookie behavior for the chosen domains.
6. For initial administration, review scripts/bootstrap-super-admin.ts before running npm run bootstrap:super-admin with development tools installed.

## Release checks

Verify real Google sign-in, SMTP verification and password resets, SMS, browser cookies, admin workflows and backups in staging. Run load tests against realistic data before choosing process counts or rate limits. The frontend is in the sibling farmlands-web directory. Hosting and deployment are separate.

Role verification uses one record per user and role with APPROVED status, a nonfuture verifiedAt and no elapsed expiry. The Community verification tab supports review by super admins and gates expert publication. Evidence review remains an operational responsibility.
