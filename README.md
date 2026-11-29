# Modern Spanish Federation — Cloudflare edition

Standings, fixtures, results and club profiles for the Modern Spanish Federation, hosted **free on Cloudflare Pages** at **https://modernspanishfederation.org**.

Everything now lives in **one** Cloudflare Pages project on **one** domain:

| Part | Where | What it does |
| --- | --- | --- |
| Website | `public/` | The static site (HTML/CSS/JS, logos, self-hosted fonts) |
| Live API | `functions/api/state.js` | Reads clubs/fixtures from D1 and calculates standings |
| Admin | `public/admin/` + `functions/api/admin/` | Manage clubs, fixtures, results — locked behind Cloudflare Access |
| Human check | `functions/_middleware.js`, `functions/api/verify.js` | Turnstile check once per browsing session |
| Database | `migrations/` | Cloudflare D1 (SQLite), seeded with the 16 clubs |

Read **[SECURITY.md](SECURITY.md)** after this file — it covers the Cloudflare dashboard settings (WAF, rate limiting, bot protection, DNS/email hardening). The code and the dashboard settings work together; you need both.

---

## How the protection works

```
Visitor ──▶ Cloudflare edge ──▶ WAF rules / rate limit / Bot Fight Mode   (dashboard, see SECURITY.md)
                           └──▶ Pages middleware
                                  ├─ wrong host (pages.dev, www)?  → redirect to modernspanishfederation.org
                                  ├─ no valid session cookie?      → Turnstile check page (HTTP 403)
                                  │                                  └─ solved → signed session cookie
                                  └─ valid cookie                  → site + /api/state
                           /admin and /api/admin ──▶ Cloudflare Access login (your email only) first
```

* **Once per browsing session.** The session cookie has no expiry date, so refreshing or clicking around never asks again. Close the browser and come back later and it asks again. There is also a hard server-side cap (12 hours, `SESSION_MAX_HOURS`) for browsers that stay open for days.
* **The API is locked too.** Without the session cookie, `/api/state` returns `401`. A bot can't skip the check page and scrape the data directly.
* **The cookie can't be forged or reused elsewhere.** It is signed with a secret that only exists inside Cloudflare, is `HttpOnly`/`Secure`, and is tied to the browser's user-agent.
* **Fails closed.** If a secret is missing or Turnstile can't be reached, nobody gets in (rather than everybody).
* Static files (logos, fonts, CSS, JS) skip the check on purpose. They are public and Cloudflare serves them from cache, which keeps you well inside the free Functions quota.

---

## Setup (about 30–40 minutes)

You need: a free Cloudflare account, your GitHub account, and [Node.js](https://nodejs.org) installed (for the database commands).

### 1. Put the domain on Cloudflare

* **If you bought the domain through Cloudflare Registrar** — it's already there. Skip to step 2.
* **If you bought it somewhere else** — in Cloudflare choose **Add a domain** → `modernspanishfederation.org` → **Free** plan. Cloudflare shows two nameservers; paste them into your registrar's "nameservers" setting (replacing the old ones). Wait until Cloudflare says the domain is **Active** (minutes to a few hours).

Then turn on two-step login for your Cloudflare account (profile → Authentication), ideally with a passkey or security key.

### 2. Replace the GitHub repo contents with this project

The folder layout changed (the site is now inside `public/`), so the old files must go.

1. In your repo folder on your PC, delete everything **except the hidden `.git` folder**.
2. Copy the contents of this zip into it (so `wrangler.toml`, `public/`, `functions/` sit at the top level).
3. In PowerShell, from the repo folder:

   ```powershell
   git add -A
   git commit -m "Move to Cloudflare Pages with security gate"
   git push
   ```

### 3. Create the Turnstile widget (the "press the check" part)

Cloudflare dashboard → **Turnstile** → **Add widget**

* Name: `msf-gate`
* Hostname: `modernspanishfederation.org`
* Widget mode: **Managed** (Cloudflare decides whether a person only needs to be waved through or must tick the box)

Copy the **Site Key** into `wrangler.toml` (`TURNSTILE_SITE_KEY`). Keep the **Secret Key** for step 6 — never put it in the repo.

### 4. Database (D1)

Your old `wrangler.toml` already had a D1 database ID, and it is kept. Check whether that database exists and is seeded:

```powershell
npm install
npx wrangler login
npx wrangler d1 list
```

* If `modern-spanish-federation` is in the list, apply any missing migrations (safe to re-run):

  ```powershell
  npm run db:migrate
  ```

* If it isn't, create it, paste the new ID into `database_id` in `wrangler.toml`, then migrate:

  ```powershell
  npx wrangler d1 create modern-spanish-federation
  npm run db:migrate
  ```

### 5. Create the Pages project from GitHub

Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → choose your repo.

* Project name: **`modern-spanish-federation`** (must match `name` in `wrangler.toml`)
* Production branch: `main`
* Framework preset: **None**
* Build command: *(leave empty)*
* Build output directory: **`public`**

Save and deploy. Until you finish step 6 the site shows "not configured yet" — that's the fail-closed behaviour working.

> Prefer not to use Git deploys? `npm run deploy` uploads straight from your PC instead. Pick one method per project; Cloudflare doesn't let you switch later without recreating it.

### 6. Add the two secrets

Generate a random session secret (PowerShell):

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Store both secrets (you'll be prompted to paste each value):

```powershell
npx wrangler pages secret put SESSION_SECRET --project-name=modern-spanish-federation
npx wrangler pages secret put TURNSTILE_SECRET_KEY --project-name=modern-spanish-federation
```

(Or in the dashboard: Pages project → **Settings** → **Variables and Secrets** → add as **Secret**.)

Secrets only take effect on the next deployment: Pages project → **Deployments** → **⋯** on the latest → **Retry deployment**.

### 7. Attach your domain

Pages project → **Custom domains** → **Set up a custom domain**:

1. `modernspanishfederation.org`
2. `www.modernspanishfederation.org` (the middleware redirects it to the main domain)

Cloudflare creates the DNS records itself since the domain is on Cloudflare.

### 8. Lock the admin with Cloudflare Access

Cloudflare dashboard → **Zero Trust** (first time: pick a team name, choose the **Free** plan — up to 50 users, $0; it may ask for a card on file but doesn't charge for Free).

**Access → Applications → Add an application → Self-hosted**

* Name: `MSF Admin`
* Destinations (add both):
  * `modernspanishfederation.org` path `admin*`
  * `modernspanishfederation.org` path `api/admin/*`
* Policy: **Allow** → Include → **Emails** → *your email address only*
* Login method: One-time PIN is fine. Make sure that email account has 2-step login on.

After saving, copy two values into `wrangler.toml` and `git push`:

* **Team domain** → `CF_ACCESS_ISSUER` (looks like `https://yourteam.cloudflareaccess.com`)
* **Application Audience (AUD) Tag** → `CF_ACCESS_AUD`

The API verifies Access's signed token itself, so even if Access were misconfigured, admin writes still fail unless the token is genuine.

### 9. Turn off preview deployments

Pages project → **Settings** → **Builds** → **Branch control** → set preview branches to **None**. Preview URLs live on `*.pages.dev`, where your WAF rules don't apply. (The middleware also redirects any `*.pages.dev` address to your real domain.)

### 10. Apply the dashboard security settings

Follow **[SECURITY.md](SECURITY.md)** (≈15 minutes). Rate limiting, bot protection, WAF rules, DNSSEC and email-spoofing protection are configured there.

### 11. Retire GitHub Pages

Once the new site works: repo **Settings** → **Pages** → **Unpublish site**. Otherwise the old copy stays online without any of this protection.

---

## Test it

Use a **private/incognito window**:

1. Open `https://modernspanishfederation.org` → you should see the **Quick security check**.
2. Tick/pass it → the site loads with live standings.
3. **Refresh** several times → no check.
4. Close **all** incognito windows, open a new one → the check appears again (new session).
5. Visit `https://modern-spanish-federation.pages.dev` → redirects to your domain.
6. Visit `/admin/` → Cloudflare Access login first, then the admin.
7. Visit `/api/state` in a fresh incognito window → `{"error":"verification_required"}`.

## Run it locally

```powershell
npm install
copy .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Open the printed `http://localhost:8788` URL. `.dev.vars.example` uses Cloudflare's official always-pass Turnstile test keys. Admin actions can't be fully tested locally because Access only exists on the real domain.

## Day-to-day use

* Edit clubs, fixtures and results at **modernspanishfederation.org/admin/**. Standings recalculate from completed fixtures.
* Change the site: edit files in `public/`, commit, push — Cloudflare redeploys automatically.
* Every admin change is written to the `audit_log` table (who, what, when).
* If you change `public/app.js` or `styles.css`, bump the `?v=` number in `index.html` so browsers fetch the new file.

## Settings reference (`wrangler.toml`)

| Variable | Meaning |
| --- | --- |
| `CANONICAL_HOST` | The only hostname that serves the site; others redirect or get 403 |
| `TURNSTILE_SITE_KEY` | Public Turnstile key from step 3 |
| `SESSION_MAX_HOURS` | Hard cap on one verified session (default 12) |
| `ALLOW_SEARCH_BOTS` | `"true"` lets Google/Bing/DuckDuckGo/Apple crawlers skip the check so the site can appear in search. Default `"false"`. Read SECURITY.md first. |
| `CF_ACCESS_ISSUER`, `CF_ACCESS_AUD` | Cloudflare Access values from step 8 |
| Secrets: `SESSION_SECRET`, `TURNSTILE_SECRET_KEY` | Set with `wrangler pages secret put`, never committed |

## Team logos

Logo images load from `public/Images/` using the filenames stored in the database (e.g. `spain_barcelona_3000x3000.football-logos.cc.png`). Club initials show when an image is missing.
