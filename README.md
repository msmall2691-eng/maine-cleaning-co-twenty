# The Maine Cleaning Co. — Twenty CRM app

A Twenty CRM extension that turns a general-purpose CRM into a cleaning
business: recurring service plans that fill the calendar on their own, a
dispatch board for the week, and one inbox for texts, Facebook and Instagram
DMs, and website enquiries.

**To get it running, see [DEPLOY.md](DEPLOY.md).**

---

## What it adds

### Scheduling

- **Service Plans** — a standing agreement (weekly, fortnightly, every three
  weeks, monthly, quarterly, one-off) attached to a property.
- **Nightly job generation** — a cron function materialises the next eight
  weeks of visits from every active plan. Safe to run again at any time: each
  visit carries a `<planId>:<date>` key with a unique index behind it, so
  re-running creates nothing twice.
- **Dispatch board** — the week as seven columns, colour-coded by crew, with the
  address, entry method, gate code and pets on each job. Tap a job, tap a day to
  move it. There's a printable run sheet for crew leads.
- **Job Calendar and Jobs by Status** — Twenty's own calendar and kanban views
  over the same data, so nothing depends on the custom board being available.

### Omni-channel inbox

One thread list across four channels, each landing on the client's record:

| Channel | Inbound | Reply from Twenty |
|---|---|---|
| **SMS** (Twilio) | ✅ webhook, signature verified | ✅ |
| **Facebook Messenger** | ✅ webhook, signature verified | ✅ |
| **Instagram DMs** | ✅ same webhook | ✅ |
| **Website form** | ✅ shared secret + honeypot | reply by email or text |
| **Gmail** | Twenty's native sync, on the contact's Emails tab | ✅ |

Texting consent is tracked per client. STOP flips the contact to *Opted out*,
and the send path refuses to text an opted-out number — checked against the
number itself, not just the linked contact record, so an unlinked thread can't
route around it.

---

## Data model

```
Person ──────┬─< ServiceLocation ──< ServicePlan ──< Job >── Crew ──< Cleaner
(client)     │     (property)        (the rule)     (a visit)
             └─< Conversation ──< ChannelMessage
Company ─────┘     (a thread)       (one message)
```

A **Service Plan** is the rule; a **Job** is one visit it produced. Keeping them
apart is what lets a client move this Thursday without rewriting every Thursday
after it.

**Service Locations** are separate from clients because one client can own
several properties, and a property outlives a client when a house changes hands.
Everything a crew needs to get in the door lives on the property, not the person.

**Cleaners** are deliberately not Twenty Workspace Members: most cleaners never
need a CRM login, and a seat each would be an odd thing to pay for.

---

## Layout of the code

```
src/
├── constants/
│   ├── universal-identifiers.ts  Stable IDs — never change one after install
│   └── domain.ts                 Every SELECT option, in one place
├── objects/                      The 7 custom objects
├── fields/                       Fields added to Twenty's Person and Company
├── indexes/                      Unique indexes — the real idempotency guarantee
├── logic-functions/              12 server-side functions (cron, HTTP, tools)
├── front-components/             Dispatch board, inbox, record Messages tab
├── views/ navigation-menu-items/ page-layouts/ page-layout-tabs/
├── lib/                          Pure logic: recurrence, time, phone, providers
└── __tests__/                    109 unit tests, no server required
```

The interesting decision is in `lib/`: the recurrence engine, the timezone
maths, phone normalisation and the provider signature checks are all pure
functions with no API client and no clock. That is what makes the nightly
scheduler — the one part of this that creates records while nobody is watching —
testable without standing up a server.

---

## Working on it

```bash
yarn install
yarn twenty docker:start   # local Twenty on :2020, needs Docker
yarn twenty dev            # watches src/, syncs on save

yarn test:unit             # 109 tests, no server needed
yarn typecheck
yarn lint
yarn twenty plan           # preview a metadata change without applying it
```

To ship a change to your live server:

```bash
# bump "version" in package.json first — the server rejects a re-publish
yarn twenty app:publish --private
yarn twenty app:install
```

### Three rules worth knowing before editing

**Never change a `universalIdentifier` after the app is installed.** They key
every object, field and view across syncs. Changing one doesn't rename
something — it drops it and creates a new empty one.

**Front components can't do everything React can.** They run in a Web Worker
through Remote DOM, so `getBoundingClientRect`, `ResizeObserver`,
`createPortal`, `localStorage` and drag-and-drop payloads are unavailable — and
most of them fail *silently*, with no error and no type warning. That is why the
dispatch board is tap-to-move rather than drag-to-move. Style with the CSS
variables in `lib/ui-tokens.ts`, not with theme constants imported from
`twenty-ui`: the SDK mocks that package at build time, so a module-level import
resolves to `undefined`.

**Secrets go in `serverVariables`, not `applicationVariables`.** Only the former
are withheld from front components.

---

## Documentation

- [DEPLOY.md](DEPLOY.md) — hosting, plus per-channel setup for Twilio, Meta and
  the website form
- [deploy/](deploy/) — `docker-compose.yml` and `.env.example` for a VPS
- [Twenty app docs](https://docs.twenty.com/developers/extend/apps/getting-started/quick-start)
