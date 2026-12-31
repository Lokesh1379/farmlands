# Local verification · 30 December 2026

| Check | Observed result |
| --- | --- |
| Backend | 63 Vitest tests passed across six files |
| Frontend | 8 Playwright scenarios passed in Chromium |
| Static checks | Both TypeScript checks passed |
| Builds | Next.js 16.5.3 and compiled Fastify API succeeded |
| Database | MongoDB 7.0.24 temporary one-member replica sets |
| Startup | Index creation for 20 registered models ran twice. Compiled API health returned 200 and shutdown completed |
| Dependency checks | Both npm audits returned zero known vulnerabilities at check time |
| Local launcher | Next.js proxy returned eight seeded products from the API |

## Browser scenarios

- marketplace, search, save, mobile layout and basket (12.7s)
- buyer checkout and account tools (20.1s)
- farmer workspace, field creation and supply management (20.0s)
- administrator, audit and verification (9.1s)
- factory community (7.2s)
- organization community (5.0s)
- expert community (6.9s)
- new crop through harvest, inventory movement and published listing (26.9s)

The tests ran on Linux with Node 24.24.0, a compiled Next.js frontend and a local Fastify process. The browser exercised HTTP, cookies and database writes. The marketplace was checked at 1440 × 1000 and 390 × 844. The standard Playwright download was unavailable in this environment, so the run used a local Chromium headless executable via BROWSER_PATH. These results do not establish support for Safari, Firefox or physical handsets.

## Defects addressed and boundaries

- A duplicated local result variable caused a committed inventory transaction to be reported as failed. The service now returns the transaction callback value. The regression test reads back the balance and checks that the movement history contains one sale.
- Public produce details omit farm coordinates, village and postal details. Ownership checks still apply to private farm records.
- The Next.js starter dependency was updated after the initial build flagged an advisory.
- Community tests cover publication, concurrent reservation, participant-only messaging, cancellation, confirmation and completion in four categories. A separate test checks super-admin approval for expert publication.
- API tests for email verification, password reset and phone access use isolated delivery doubles. SMS adapter tests supply simulated provider replies. The tests do not deliver real messages, authorize Google accounts, take payments or contact AI services.
- Playwright reported a connection-refused warning from MongoMemoryServer.stop after all eight scenarios passed. The temporary database had already disconnected during process-group cleanup. The separate compiled startup and shutdown smoke test succeeded.
- This report covers the tested paths. See farmlands-web/docs/frontend-implementation-progress.md for partial and unavailable features. The package excludes secrets, dependency trees, generated builds and temporary databases.
