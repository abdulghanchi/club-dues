# Club Dues

A web app that helps student clubs track who has paid their dues, who has paid part, and who still owes money.

> **Status:** in progress. Payments work through Stripe Checkout in test mode, confirmed by a signed webhook. Organizer login and a live demo are next.

## Features

- Add members and charge them for dues, merch or events
- See the total collected, the total owed and each charge's status
- Accept partial payments
- Ignore duplicate payment events, so nobody is credited twice
- Search and filter charges

## Built with

JavaScript, Node.js, Express, SQLite, HTML and CSS

## Run it

You need Node.js 22.13 or newer.

```
bash
npm install
npm run dev
```

Then open http://localhost:3000.

To run the tests:

```
bash
npm test
```

## Design decisions

**A payment is only counted once.** Stripe can deliver the same event more than once. Each payment is saved with its event ID, and the database requires that ID to be unique, so a repeat is skipped.

**Money is stored in whole cents.** Decimals can cause small rounding errors, so $40.00 is stored as `4000`.

**Balances are calculated, not stored.** The amount owed is always worked out from the payments, so the two can't get out of sync.

## Project structure

| File | What it does |
|---|---|
| `src/ledger.js` | Records payments and works out balances |
| `src/app.js` | API routes |
| `src/db.js` | Database tables and rules |
| `public/index.html` | Dashboard |
| `test/ledger.test.js` | Tests for partial, duplicate and over-payments |

## Roadmap

- [x] Payment ledger with tests
- [x] Dashboard
- [x] Stripe Checkout in test mode
- [x] Stripe webhook with signature verification
- [ ] Organizer login
- [ ] Live demo
