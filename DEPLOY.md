# Getting this running — The Maine Cleaning Co.

Written to be followed in order. Steps 1–4 get you a working CRM with the
scheduling and dispatch board. Step 5 onward adds the message channels, and each
channel is independent — do the ones you want and skip the rest.

Set aside about an hour for steps 1–4. Facebook and Instagram (step 8) are a
different story: Meta has to review the app before it will deliver a single
message, and that review is measured in days, not minutes.

---

## What you're deploying

Four containers, and it's worth knowing what each is for, because if one is
missing the failure is confusing rather than loud:

| Container | What it does | What breaks without it |
|---|---|---|
| **server** | The web app and API | Everything |
| **worker** | Background jobs and cron | The nightly job generation silently stops |
| **db** | Postgres — all your data | Everything |
| **redis** | Job queue | Background work stops |

The **worker** is the one people forget. Twenty runs fine without it right up
until you notice next month's cleans never appeared.

---

## Step 1 — Put the code on GitHub

From this folder:

```bash
git remote add origin git@github.com:YOUR_USERNAME/maine-cleaning-co.git
git branch -M main
git push -u origin main
```

The repo already has a `.gitignore` that keeps `node_modules`, `.env` and build
output out. Before you push, check nothing sensitive slipped in:

```bash
git status --short
```

If you ever see a `.env` in that list, stop and add it to `.gitignore` first.
A secret pushed to GitHub has to be treated as burned even if you delete the
commit afterwards.

---

## Step 2 — Deploy Twenty

You picked Railway or Render. Both work; the difference is how much you manage.

### Railway

Railway thinks in services, not compose files, so you create four:

1. **New Project → Deploy PostgreSQL.** Railway provisions it and gives you a
   `DATABASE_URL`.
2. **New → Database → Redis.** Note its `REDIS_URL`.
3. **New → Docker Image →** `twentycrm/twenty:latest`. This is the web server.
   Under **Settings → Networking**, generate a domain, then set the variables in
   the table below. Port `3000`.
4. **New → Docker Image →** `twentycrm/twenty:latest` again — this one is the
   worker. Same variables, plus **Settings → Deploy → Custom Start Command**:
   `yarn worker:prod`. No public domain; it doesn't serve traffic.

Variables for both the server and the worker:

| Variable | Value |
|---|---|
| `PG_DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `PORT` | `3000` — see the note below |
| `REDIS_URL` | `${{Redis.REDIS_URL}}` |
| `SERVER_URL` | Your public URL, e.g. `https://crm.themainecleaningco.com` — no trailing slash |
| `ENCRYPTION_KEY` | `openssl rand -base64 32` |
| `LOGIC_FUNCTION_TYPE` | `LOCAL` |
| `STORAGE_TYPE` | `local` |
| `NODE_PORT` | `3000` (server only) |

And on the **worker only**, add:

| Variable | Value |
|---|---|
| `DISABLE_DB_MIGRATIONS` | `true` |
| `DISABLE_CRON_JOBS_REGISTRATION` | `true` |

Those two stop the worker racing the server to run the same database migrations
at boot.

> **You need `PORT` *and* `NODE_PORT`, both `3000`.** Twenty listens on
> `NODE_PORT`, but Railway's proxy routes to whatever `PORT` says. Set only
> `NODE_PORT` and the deploy goes green, the logs look perfectly healthy — you
> can watch it map every route — and the domain still answers
> `502 Application failed to respond`. Nothing in the logs tells you why,
> because from the app's point of view nothing is wrong.
>
> **`LOGIC_FUNCTION_TYPE` is not optional.** In production Twenty defaults it to
> `DISABLED`. Leave it unset and this app installs cleanly, appears in the
> sidebar, and then does nothing at all — no nightly scheduling, no inbound
> texts, no dispatch board. If something seems mysteriously dead later, check
> this first.
>
> `LOCAL` runs logic-function code in a Node process with no sandbox. For code
> you wrote and deployed yourself that's a reasonable trade. It stops being
> reasonable the day you install someone else's app from the Twenty
> marketplace — at that point move to `LAMBDA`.

### A VPS instead

If you'd rather run it on a single box (a $12/mo Hetzner or DigitalOcean
instance is plenty), everything is in `deploy/`:

```bash
cd deploy
cp .env.example .env
# edit .env — SERVER_URL, PG_DATABASE_PASSWORD, ENCRYPTION_KEY
docker compose up -d
```

Put Caddy or nginx in front for TLS. **HTTPS is required, not advisory:** Twilio
and Meta both refuse to deliver webhooks over plain HTTP.

---

## Step 3 — Create your workspace

Open your `SERVER_URL` in a browser. The first account created becomes the
workspace owner — make it yours, not a shared login.

Then **Settings → Workspace** and name it *The Maine Cleaning Co.*

---

## Step 4 — Install the app

Point the CLI at your server and push the app to it:

```bash
yarn install
yarn twenty remote:add --url https://crm.themainecleaningco.com
# a browser opens — sign in and click Authorize

yarn twenty app:publish --private
yarn twenty app:install
```

Reload the CRM. The sidebar should now have a **Cleaning Ops** folder holding
Dispatch, Inbox, Needs Reply, Job Calendar, Jobs, Service Plans, Properties,
Crews and Cleaners.

To preview what a change would do before applying it:

```bash
yarn twenty plan    # shows the diff, changes nothing
yarn twenty apply   # applies it
```

While you're actively editing, `yarn twenty dev` watches the files and syncs on
save.

### Before adding real data

Two settings that are annoying to change later:

1. **Settings → Applications → The Maine Cleaning Co. → Settings** — set
   `BUSINESS_TIMEZONE` to `America/New_York` if it isn't already. Job times are
   stored as real instants and displayed against this zone, which is what keeps
   a 9am clean at 9am through both daylight-saving changeovers.
2. Create your **Crews** before your **Service Plans**, so plans can be assigned
   a default crew as you enter them.

---

## Step 5 — Twilio, for texting

Roughly $1/month for a number plus about a cent per message.

1. Sign up at [twilio.com](https://www.twilio.com/try-twilio) and buy a local
   Maine number (**Phone Numbers → Buy a number**, area code 207).
2. **This part is not skippable.** US carriers require A2P 10DLC registration
   before a business can text from a normal number. Register your brand and a
   campaign under **Messaging → Regulatory Compliance**. Approval usually takes
   a few days. Texts sent before it completes are filtered by the carriers —
   they look sent from your end and never arrive, which is a genuinely horrible
   thing to debug. Do this first and wait.
3. In the CRM, **Settings → Applications → The Maine Cleaning Co. → Settings**:

   | Setting | Where to find it |
   |---|---|
   | `TWILIO_ACCOUNT_SID` | Twilio Console dashboard |
   | `TWILIO_AUTH_TOKEN` | Twilio Console dashboard |
   | `TWILIO_FROM_NUMBER` | Your number, E.164: `+12075550143` |
   | `TWILIO_WEBHOOK_URL` | `https://YOUR_DOMAIN/s/channels/twilio/inbound` |
   | `TWILIO_STATUS_CALLBACK_URL` | `https://YOUR_DOMAIN/s/channels/twilio/status` |

4. Back in Twilio, on your number: set **"A message comes in"** to
   `https://YOUR_DOMAIN/s/channels/twilio/inbound`, method **POST**.

   > The URL in Twilio and the one in `TWILIO_WEBHOOK_URL` must match **exactly**
   > — same scheme, same host, no trailing slash on one and not the other.
   > Twilio signs the URL it called, so a mismatch of one character makes every
   > inbound text fail signature verification and get rejected. If texts aren't
   > arriving, this is almost always why.

5. Test: text your Twilio number from your phone. It should appear in the Inbox
   within a few seconds.

### About STOP

The app tracks texting consent on each client record and refuses to send to
anyone who has opted out. When someone texts STOP, their `SMS Consent` field
flips to *Opted out* and the composer disables itself for that thread.

That's on top of what Twilio does at the carrier level, not instead of it —
having it in the CRM too means nobody on your team looks at a client record and
assumes they can still text them.

---

## Step 6 — The website form

The fastest channel to get working, and no third-party approval.

1. Generate a secret: `openssl rand -base64 32`
2. Put it in the app settings as `WEB_FORM_SECRET`.
3. Have your website's **server-side** form handler POST to:

```
POST https://YOUR_DOMAIN/s/channels/web-form
Content-Type: application/json
X-Form-Secret: <the secret from step 1>

{
  "name": "Sarah Whitfield",
  "email": "sarah@example.com",
  "phone": "(207) 555-0143",
  "message": "Looking for biweekly cleaning for a 3 bed in Falmouth.",
  "serviceType": "Standard Clean",
  "address": "12 Ocean Ave, Falmouth ME",
  "preferredDate": "2026-08-20",
  "source": "google",
  "website": ""
}
```

Only `email` **or** `phone` is required; everything else is optional.

Two things worth knowing:

- **The secret goes in your server-side handler, never in client-side
  JavaScript.** If it ends up in the page source, anyone can read it and post
  fake leads into your CRM.
- `website` is a honeypot. Render it hidden with CSS and leave it empty. Bots
  fill in every field they find; a submission with anything in `website` is
  accepted with a `200` and silently dropped, so the spammer never learns the
  trap exists.

Every submission creates the contact, opens a conversation in the inbox, and
sets Lead Source from the `source` field.

---

## Step 7 — Gmail

Twenty syncs Gmail natively, and this app deliberately doesn't duplicate that.
Email lives on the **Emails** tab of each contact, where Twenty already threads
it properly.

1. In [Google Cloud Console](https://console.cloud.google.com), create a project
   and enable the **Gmail API** and **Google Calendar API**.
2. Create an **OAuth 2.0 Client ID** (Web application) with these redirect URIs:
   - `https://YOUR_DOMAIN/auth/google/redirect`
   - `https://YOUR_DOMAIN/auth/google-apis/get-access-token`
3. Set on both the server and worker:
   `MESSAGING_PROVIDER_GMAIL_ENABLED=true`,
   `CALENDAR_PROVIDER_GOOGLE_ENABLED=true`,
   `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET`,
   and the two callback URLs.
4. Restart, then connect your mailbox in the CRM under **Settings → Accounts**.

---

## Step 8 — Facebook and Instagram

The slow one. Meta requires app review for the `pages_messaging` permission
before it will deliver a single message to you. Budget days, and expect to
resubmit at least once — reviewers reject vague use-case descriptions, so
describe what you actually do: *"Customers message our cleaning company's page
to request quotes and reschedule appointments; we reply from our CRM."*

You need a Facebook **Page**, a **Business Manager** account, and the Instagram
account linked to the Page as a professional account.

1. At [developers.facebook.com](https://developers.facebook.com), create an app
   of type **Business** and add the **Messenger** product (and **Instagram**, if
   you want DMs).
2. Generate a **Page Access Token** for your Page.
3. Invent a random `META_VERIFY_TOKEN` — it's only used for the subscription
   handshake, but it should still be random.
4. Put these into the CRM app settings first, *before* step 5 — Meta verifies
   the webhook the moment you save it, and it will fail if the app doesn't
   already know the token:

   | Setting | Value |
   |---|---|
   | `META_APP_SECRET` | App Dashboard → Settings → Basic |
   | `META_VERIFY_TOKEN` | The random string from step 3 |
   | `META_PAGE_ACCESS_TOKEN` | From step 2 |
   | `META_INSTAGRAM_ACCESS_TOKEN` | Only if Instagram uses a different token |

5. In **Messenger → Settings → Webhooks**, add a callback:
   - Callback URL: `https://YOUR_DOMAIN/s/channels/meta/webhook`
   - Verify Token: your `META_VERIFY_TOKEN`
   - Subscribe to: `messages`, `messaging_postbacks`
6. Subscribe the webhook to your Page. For Instagram, repeat under the
   **Instagram** product.

Social DMs only give us a page-scoped user id — no phone, no email, often not a
real name. The app deliberately does **not** invent a contact record from that;
the thread sits in the inbox unlinked until you attach it to a client yourself,
or the person gives you a way to reach them. A CRM full of contacts called
`178432905` helps nobody.

---

## Once it's live

**Check the scheduler is running.** The morning after your first Service Plan,
open **Service Plans → Active Plans** and look at *Generated Through*. It should
be about eight weeks out. If it's empty or stale, the worker isn't running or
`LOGIC_FUNCTION_TYPE` isn't set.

**You don't have to wait for 1:15am.** Run it by hand from the AI chat
("generate recurring jobs"), from a workflow, or from the CLI:

```bash
yarn twenty dev:function:exec -n generate-recurring-jobs
```

It's safe to run as often as you like — every visit carries a de-duplication key
of `<planId>:<date>`, backed by a unique index, and the function checks for
existing keys before writing. Running it twice creates nothing twice.

**Cancel visits, don't delete them.** To call off a clean, set its Status to
*Cancelled* or *Skipped*. Deleting the record removes the row the scheduler
matches against, so it will helpfully recreate that visit — possibly on the day
the client asked you to skip. Cancelling also keeps the history, which is what
you want when the client asks in March what happened in January.

**Watch what the functions are doing:**

```bash
yarn twenty dev:function:logs
```

**Back up.** Two things, in this order of importance:

1. `ENCRYPTION_KEY`. Lose it and every secret in the database — your Twilio
   token, Meta credentials, OAuth tokens — becomes permanently unreadable.
   Keep it somewhere that is not the server it runs on.
2. The Postgres volume. On Railway, enable database backups. On a VPS,
   `pg_dump` on a cron.

---

## When something isn't working

| What you see | Almost always |
|---|---|
| 502, but the deploy is green and logs look fine | `PORT` not set to `3000` on Railway |
| App installs, nothing happens | `LOGIC_FUNCTION_TYPE` unset or `DISABLED` |
| Recurring jobs never appear | Worker container not running |
| Inbound texts never arrive | `TWILIO_WEBHOOK_URL` doesn't exactly match the URL set in Twilio |
| Texts "send" but never arrive | A2P 10DLC registration not approved yet |
| Meta webhook won't verify | `META_VERIFY_TOKEN` saved in the CRM *after* Meta tried to verify |
| A cancelled visit keeps coming back | It was deleted rather than set to Cancelled |
| `CANNOT_DOWNGRADE_APPLICATION` | Bump `version` in `package.json` before republishing |
| Dispatch board is empty | No jobs in that week, or a crew filter is still active |

For anything else, the execution logs (`yarn twenty dev:function:logs`) name the
function and the error, which is usually enough to find it.
