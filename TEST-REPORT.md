# Persistent connection verification

The Fastify build and 63 API tests passed. A separate Chromium run used a local MongoDB replica set kept running across application restarts. The configured launcher read its URI from the backend .env. Fastify and the Next.js proxy both returned a connected status and the expected empty marketplace. A browser signed in with a pre-existing test identity, added a farm and verified the database write. Both servers restarted. A fresh tab in the same browser context retrieved the saved farm without signing in again.

This check used an isolated test database. The user's Atlas cluster, actual accounts, Windows environment, external provider credentials and live data were not accessed. The earlier eight-scenario browser report applies to the isolated demo only.
