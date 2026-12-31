# FarmLand implementation tracker

## Starting point and scope

The supplied web archive contained a Next.js starter, a Google sign-in test and a shadcn button. The application is new. It retains the button, React and TypeScript setup. Next.js 16.5.3, React, Tailwind, Radix Dialog, Lucide, Manrope, Fraunces and Sonner supply the shared interface. React Hook Form and Zod handle form input. TanStack Query manages server data. Zustand keeps short-lived interface state. The API owns the database, authentication, price and reservation decisions.

The supplied API contained 12 module directories. Auth identities are internal data models used by authentication. Verification was a helper. These do not each have a standalone original page or REST router. The community routes and verification review operations are new Fastify work in this bundle. Review these proposed business rules with the product owner before launch.

## Checklist

Each status covers only the scope named. API paths are relative to /api/v1. Local validation combines browser constraints, Zod and API checks. Desktop coverage means Chromium. Mobile coverage means the 390px viewport, without physical device tests.

| Feature and screens | Components | API | Interaction and validation | Responsive review | Test evidence | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Public market, categories, saved items, details and basket | Market, Details, Basket | marketplace/products and /:id | Search, filters, quantities, buyer type and offers | Desktop and mobile market | Playwright plus search and expiry API tests | COMPLETED for local browsing |
| Email access, sign-in and reset | Auth, Form | auth/register, verify-email, resend-email-verification, login, forgot-password, reset-password, change-password | Email, password and confirmation checks | Desktop sign-in | Browser login and local mail service tests | IN_PROGRESS for provider staging |
| Phone and Google | Auth | auth/otp/*, register/complete, phone/verification/*, forgot-password/phone, google, link-google | Challenge and registration token transitions, conditional Google client | Responsive drawer, limited review | API phone registration and login with simulated SMS. Google requires configured origin | IN_PROGRESS |
| Sessions and authentication identities | Workspace, Actions | auth/me, sessions, logout, logout-all | List and revoke, cookie authentication | Desktop | Browser session list and logout, API revocation and unique identity tests | COMPLETED for session controls |
| Profile and address | Editor, RecordView | users/me/profile and /location, me/farmer-profile | Contact details, language preference, location and farming experience | Desktop | Profile edit and privacy tests | IN_PROGRESS for full onboarding |
| Role workspaces | Overview, Workspace | Farms, orders, requests, summaries, audit and sessions | Role-specific navigation and live counts | Desktop, narrow scroll menu | Farmer dashboard and role logins | IN_PROGRESS for advanced reporting |
| Farm and crop management | Workspace, Editor | me/farms, me/crops, /status, /deactivate | Ownership, dates, area and lifecycle | Desktop | Browser creation and harvest, API isolation | COMPLETED for local farm-to-harvest flow |
| Inventory | Editor, Actions | me/inventory, movements, transactions, archive, alerts/low-stock, dashboard-summary | Stock quantities and transaction history | Desktop | API balances and reservations, browser stock movement | COMPLETED for tested movements |
| Listings | Workspace, Editor | me/product-listings and activate, pause, archive | Pricing, quantity and stock reservation | Desktop | API and browser listing publication | IN_PROGRESS for image uploads and comprehensive tier editing |
| Orders | Basket, Actions | me/orders and accept, reject, negotiate | Separate checkout per listing, delivery details and seller response | Desktop checkout | Browser checkout, API rejection and concurrent reservation | IN_PROGRESS for fulfilment and payment |
| Factory procurement | Community | community/posts and requests | Demand publication, applications and capacity | Desktop | Factory browser publication and API transitions | IN_PROGRESS for matching, contracting and delivery |
| Donations | Community | community/posts and requests | Free allocation, organization reservation, confirmation and cancellation | Desktop | Organization access, API lifecycle | IN_PROGRESS for pickup logistics |
| Farm visits and experts | Community | community/posts and requests | Capacity, closing date, price and confirmation | Desktop | API lifecycle including expert verification, expert browser access | IN_PROGRESS for calendar, time slots and payment |
| Verification and messages | Community | community/verification and requests/:id/messages | Super admin approval, participant-only messages | Desktop | API access controls, privacy and lifecycle | IN_PROGRESS for evidence upload, audit history and notifications |
| Administration and audit | Workspace, Auth, RecordPanel | admin/administrators, invitations, audit-logs | Role controls, invitations, log drilldown | Desktop | Browser audit details, API permission and redaction tests | IN_PROGRESS for moderation, evidence review and live invitation delivery |
| AI and image assistance | None | No existing provider contract | No simulated advice | None | None | BLOCKED |
| Payments, refunds, payouts and disputes | Amounts shown in checkout only | No payment gateway contract | No money movement or payment status claims | None | None | BLOCKED |
| Full translations, support, push notifications, storefronts and editorial pages | Language preference and request messages only | Partial or absent | No claim of localization or real-time delivery | None | None | NOT_STARTED for remaining screens |

## Release decisions

- Community prices are indicative amounts. Requests hold whole units immediately. Owners can confirm or decline. Applicants can cancel pending requests. Declines and cancellations release capacity. Owners can mark confirmed requests complete. There is no automatic expiry job for outstanding reservations.
- Community discovery is available after sign-in. It shows up to 100 current entries. Requests are also capped at the latest 100, with up to 200 messages per request. Long-term moderation, retention, verification evidence, abuse reporting and expiry policies still need product decisions.
- Marketplace saved items and basket are browser-session scoped. Saved results filter the first 100 search matches. Orders remain server-side. The sample farm and produce descriptions are illustrative.
- API integration tests run locally with a temporary replica set. The tests do not establish exhaustive branch coverage, accessibility certification, load capacity, external delivery or compliance. Validate the full staging environment separately.
