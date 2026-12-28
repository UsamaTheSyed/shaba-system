# SHABA — Scottish Hair & Beauty Awards

2027 portal prototype. Use fictitious data only. Anyone with demo access can open the admin account. Never expose this build without the preview gate.

## Render preview

The Blueprint uses a free Frankfurt web service. Open its default HTTPS URL with username `shaba` and the generated DEMO_PASSWORD from the Render Environment tab. The health endpoint is intentionally public. All other routes require preview credentials. On the free plan, local SQLite data and uploads can disappear on restart, spin-down or redeploy. Do not use real submissions.

## Run

Use Node.js 24.12 or newer in the extracted folder. No npm install required.

```sh
node server.mjs
```

Open http://127.0.0.1:4173 in a browser. Stop with Ctrl+C. The first run creates shaba.sqlite alongside the source. Restarting keeps changes. For a fresh demo, stop the server and rename the database to keep it as a backup.

Run the isolated in-memory integration suite with `npm test`. The SQLite experimental warning is expected on Node 24.12.

## Demo walkthrough

Sign out to change roles. Every category has an independent stage. Stage changes are one-way. You can try the sample categories immediately or follow one category through the whole flow.

1. Open Contestant. Pay the outstanding Hairdresser entry with the simulation button. You can also add a staff entry and simulate its payment.
2. Open Admin. In Hairdresser of the Year, open voting and confirm. Unpaid entries are excluded.
3. Open Vote now. Cast a vote with a sample email. A second vote using the same trimmed, lowercased address in this category is rejected. Email ownership is not verified.
4. In Admin close voting, then shortlist the paid contestant and assign Anna Scott. The vote totals inform the admin choice. There is no automatic cutoff.
5. Switch back to Contestant. Submit a written description and optional JPEG or PNG up to 5 MB. Repeat for any other shortlisted entries before locking work.
6. In Admin start judging. This excludes incomplete submissions. As Judge, score each assigned submission from 1 to 10 for skill, creativity and finish. Add notes and save.
7. In Admin publish the unique highest total after all submissions have scores. A tie blocks publication pending a decision. Results are public within the demo. Scores then lock.

## Implementation

Node HTTP server, server-rendered HTML, CSS and SQLite. Session cookies and salted scrypt password hashes. Photos are stored in the local database. The sample judge assignment is one judge per entry. The sample fees are GBP and category setup takes integer pence. No third-party services are contacted.

WordPress remains separate. The intended portal links are /enter for account access, /vote for ballots and /results for published winners. No WordPress changes or DNS changes have been made.

## Client decisions to collect later

- Confirm season, actual category names, eligibility, fees, VAT, refund policy and existing form or data migration needs.
- Confirm deadlines and time zone, whether voting is per category, identity requirements, shortlist cutoff, tie process, judge panel sizes, anonymity, conflicts and weighting.
- Confirm required portfolio formats, rights and consent, retention, privacy notices and who can see feedback.
- Supply approved logo, licensed font, copy and sender identity. Confirm hosting region, subdomain and authorised administrators.
- Arrange access through provider invitations for hosting, Stripe, transactional email and private media storage. Keep secrets out of the repository.

## Before production

Remove demo access and seed data. Implement verified accounts, judge invitations, account recovery, admin MFA, abuse controls, audit history and operational monitoring. Replace simulated payments with server-created Stripe Checkout and verified idempotent webhook fulfilment. Add verified voting, scheduled deadlines, notifications and the agreed scoring model. Replace file signature checks with decoded image validation, metadata removal and scanning. Provision managed PostgreSQL and private object storage with tested backups. Configure TLS, secure cookies, production origin checks and WordPress links. Run browser, accessibility, concurrency and security testing before accepting real entries.
