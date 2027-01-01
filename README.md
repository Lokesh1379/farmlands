# FarmLand with a persistent local API

This edition starts the included Fastify server on 127.0.0.1:4000 and the Next.js app at http://localhost:3000. Both use the existing /api/v1 contract. The API reads the MongoDB connection from farmlands-api/.env. The browser sends same-origin requests to Next.js, which forwards them to Fastify along with the session cookie. Only the API receives the database credentials.

## Windows setup

Use Node 24 and npm. Extract the archive to a new folder and open FarmLand in VS Code. Stop older servers on ports 3000 and 4000. In a terminal beside live.mjs and package.json, run

    npm run setup

This installs both apps and creates farmlands-api/.env if missing. It generates an OTP secret once. It never copies passwords from the previous download. The .env.example file is a template and is ignored at runtime.

1. Open farmlands-api/.env. Replace the empty MONGODB_URI line with your current Atlas driver URI. For example, MONGODB_URI=mongodb+srv://USER:ENCODED_PASSWORD@CLUSTER/farmland?retryWrites=true&w=majority
2. Use the actual database name already holding your accounts and listings. Replace all placeholders. Rotate any password exposed in a screenshot first. Keep real credentials in the private .env file only. Do not put them in the web app.
3. Ensure your current IP is allowed in Atlas, and your database user has the required access to the chosen database. The local launcher disables automatic collection and index setup. For a new database, review the schema and use the API index creation script only when ready. Existing credentials and documents must match the FarmLand API schema.
4. To enable email registration, verification, invitations or password recovery, fill in all SMTP settings and a verified sender. To enable Google sign-in, set GOOGLE_CLIENT_ID on the API and authorize http://localhost:3000. SMS is disabled until configured. Real SMS requires SMS_PROVIDER=MSG91, MSG91_AUTH_KEY and MSG91_TEMPLATE_ID. Do not enable mock OTP delivery against real accounts.
5. Run the command below from the same project root. It does not load sample accounts or seed the database.

    npm run dev

Open http://localhost:3000 and sign in using an existing verified account. Restart after editing .env. App actions now read and write the configured database. Use a staging database for experimentation. Production deployment and live provider verification remain separate.

## Confirm the connection

In a second terminal at the project root run

    npm run doctor

This checks the database health response and marketplace listing count directly on port 4000 and again through port 3000. It does not create records. A zero count can mean an empty collection, the wrong database name or no active, available, unexpired listings. Compare the database name printed by the API with the one in Atlas. If the API fails, check the first error in the terminal. If the proxy fails, check port 3000 and ensure the browser uses the same hostname throughout the session.

You can also inspect http://localhost:3000/api/v1/health and http://localhost:3000/api/v1/marketplace/products in the browser. The mode should be configured. An unauthorized response to auth/me before sign-in is expected.

## Testing

The tests run with separate local databases. They do not target your Atlas database. Stop local servers before browser testing. Run npm run build, npm run browser and npm test. The project tracker under farmlands-web/docs describes feature coverage. Screenshots in farmlands-web/proof are historical demo screenshots. The current marketplace uses your own records. Review live email, SMS, OAuth, indexes and deployment settings separately.

### API rate limits and deployment

Ordinary endpoints have independent 100-request/minute IP budgets. An
additional 600-request/minute per-IP ceiling limits aggregate traffic across
routes. Authentication endpoints retain their stricter existing limits and
OTP destination counters. A 429 response includes Retry-After.

By default, the API ignores forwarded IP headers. The local Next.js rewrite is
not a trusted header-sanitizing proxy; do not enable trust for it merely to
avoid rate limits. In a controlled production deployment, set
`TRUSTED_PROXY_IP` only if the API is privately reachable from a single known
immediate reverse proxy that overwrites incoming X-Forwarded-For headers with
the verified client address. Do not expose the API directly or trust a
client-controlled header. The in-memory counters are per API process; use a
shared rate-limit store or trusted gateway when scaling to multiple instances.

For releases, configure GitHub branch protection on master to require pull
requests and a successful FarmLand local integration check. Run staging
against a separate MongoDB database and use the index creation script only
after reviewing the target database and indexes. Never use demo OTP delivery
against real users.
