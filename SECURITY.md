# Security setup — Cloudflare dashboard

The code in this repo already does the heavy lifting (human check, signed sessions, locked API, Access-protected admin, strict headers). This checklist covers the parts that can only be set in the Cloudflare dashboard. Everything here is **free**.

Menu names in the dashboard shift occasionally; if a path below doesn't match exactly, search the dashboard for the setting name in bold.

Work through it top to bottom. Tick things off as you go.

---

## 1. Rate limiting (edge)

**Security → WAF → Rate limiting rules → Create rule**

The free plan allows **one** rate-limiting rule, a **10-second** window and a **10-second** block, so we make it count.

* Name: `MSF burst limit`
* Expression (use *Edit expression*):

  ```
  (http.host eq "modernspanishfederation.org" and (starts_with(http.request.uri.path, "/api/") or http.request.uri.path eq "/" or starts_with(http.request.uri.path, "/admin")))
  ```

* Same characteristics: **IP**
* Requests: **20** per **10 seconds**
* Action: **Block**, duration **10 seconds**

A real visitor makes about 3 requests per page load, so 20 per 10 s is generous while still stopping hammering. This works together with the human check: even a bot that gets past the edge can't use the API without a verified session.

## 2. Custom WAF rules (free plan allows 5)

**Security → WAF → Custom rules → Create rule**

**Rule 1 — `MSF block scanner paths`** → Action: **Block**

```
(http.request.uri.path contains "/.env") or (http.request.uri.path contains "/.git") or (http.request.uri.path contains "wp-admin") or (http.request.uri.path contains "wp-login") or (http.request.uri.path contains "xmlrpc") or (http.request.uri.path contains "phpmyadmin") or (http.request.uri.path contains "/cgi-bin") or (ends_with(http.request.uri.path, ".php")) or (ends_with(http.request.uri.path, ".asp")) or (ends_with(http.request.uri.path, ".aspx"))
```

Nothing on this site uses those paths, so only vulnerability scanners match. Blocking here stops them before they use any of your free Functions quota.

**Rule 2 — `MSF block lazy bots`** → Action: **Block**

```
(http.user_agent eq "") or (lower(http.user_agent) contains "python-requests") or (lower(http.user_agent) contains "scrapy") or (lower(http.user_agent) contains "curl/") or (lower(http.user_agent) contains "wget/") or (lower(http.user_agent) contains "go-http-client") or (lower(http.user_agent) contains "libwww") or (lower(http.user_agent) contains "headlesschrome") or (lower(http.user_agent) contains "okhttp") or (lower(http.user_agent) contains "java/")
```

This removes the cheapest scrapers. Determined bots change their user-agent, which is what the Turnstile check and Bot Fight Mode are for. Note it also blocks **your own `curl`** — test with a browser, or temporarily disable the rule.

**Rule 3 (optional) — `MSF challenge Tor`** → Action: **Managed Challenge**

```
(ip.src.country eq "T1")
```

**Rule 4 (only if you set `ALLOW_SEARCH_BOTS = "true"`) — `MSF fake search bots`** → Action: **Block**

```
((http.user_agent contains "Googlebot") or (http.user_agent contains "bingbot") or (http.user_agent contains "DuckDuckBot") or (http.user_agent contains "Applebot")) and not cf.client.bot
```

`cf.client.bot` is true only for crawlers Cloudflare has verified by their real IP ranges. Without this rule anyone could type "Googlebot" as their user-agent and skip the human check, so **never enable `ALLOW_SEARCH_BOTS` without it**. If your dashboard doesn't offer the `cf.client.bot` field, leave `ALLOW_SEARCH_BOTS` at `"false"`.

## 3. Bot protection

**Security → Bots**

* **Bot Fight Mode** → **On**
* **Block AI bots / AI scrapers and crawlers** → turn on if offered (stops AI training crawlers; doesn't affect normal visitors)

**Security → Settings**

* **Security level** → **High**
* **Browser Integrity Check** → **On**

> Note: Bot Fight Mode can't be bypassed by WAF rules. If a legitimate visitor on a VPN complains about extra challenges, lowering Security level to *Medium* is the first thing to try.

## 4. HTTPS and TLS

**SSL/TLS → Overview** → encryption mode **Full (strict)**

**SSL/TLS → Edge Certificates**

* **Always Use HTTPS** → On
* **Minimum TLS Version** → **TLS 1.2**
* **TLS 1.3** → On
* **Automatic HTTPS Rewrites** → On
* **Opportunistic Encryption** → On

The site already sends an HSTS header (`max-age` one year, `includeSubDomains`, `preload`). That header only *allows* preloading; it does **not** submit you. Don't submit the domain to hstspreload.org unless you're sure every subdomain you'll ever use is HTTPS — it's very hard to undo.

## 5. DNS and email-spoofing protection

**DNS → Settings → DNSSEC → Enable DNSSEC.** If the domain is registered at Cloudflare it's one click. Otherwise copy the DS record Cloudflare shows into your registrar's DNSSEC page.

**DNS → Records.** This domain doesn't send email, so publish records that tell the world nobody may send mail "from" it (stops criminals impersonating the federation):

| Type | Name | Content |
| --- | --- | --- |
| TXT | `@` | `v=spf1 -all` |
| TXT | `_dmarc` | `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s;` |
| MX | `@` | `.` priority `0` *(a "null MX"; skip this one if the dashboard rejects it)* |

If you later want email for the domain, use Cloudflare **Email Routing** (free) and replace these records with what it tells you.

## 6. Protect the accounts that protect the site

* Cloudflare account: **2-step login with a passkey or security key** (Profile → Authentication). Save the recovery codes offline.
* **Registrar lock** on the domain (and 2-step login at the registrar). Turn on auto-renew.
* GitHub: **2-step login**, and consider making the repo **private**. (Secrets are not in the repo, but there's no reason to publish your setup.)
* The email you allow in Cloudflare Access is effectively your admin password. Protect that mailbox with 2-step login.
* Don't create Cloudflare API tokens unless you need them; if you do, scope them to this one project/zone.

## 7. Alerts and monitoring

* **Notifications → Add** → enable **HTTP DDoS Attack Alert**, **Pages deployment** failures, and **Advanced Security Events / Access login** alerts if available.
* Look at **Security → Events** after the first day. You'll see what's being blocked. If something legitimate is blocked, the event shows exactly which rule did it.
* Emergency button: **Security → Settings → Security level → I'm Under Attack**. Turn it back to *High* when the attack ends.

## 8. Pages settings

* **Settings → Builds → Branch control**: preview deployments **None** (done in README step 9).
* Don't turn on "Always Online" or aggressive caching rules for HTML — pages depend on each visitor's session cookie.

---

## What the free plan can't do (honest limits)

* **One** rate-limit rule with 10-second windows (more rules and longer windows need a paid plan). The human check and per-session API lock make up for it, but a very large distributed attack could still reach your Functions.
* **Free Pages Functions quota: 100,000 requests/day** (shared with any Workers, resets at midnight UTC). Normal visits use about 2–3 per page view; static files (logos, fonts, CSS, JS) don't count. If a flood ever uses it all up, what happens depends on **Pages project → Settings → Functions → Fail open / Fail closed**:
  * **Fail open** (recommended): the static pages still load, but anything that needs a Function — live data, verification, admin changes — stops until the reset. No private data is exposed because it only ever flows through Functions.
  * **Fail closed**: every request errors (Cloudflare "Error 1027") until the reset.

  Cloudflare absorbs network-level (layer 3/4) DDoS for free regardless.
* No Super Bot Fight Mode / Bot Management scores (paid). Turnstile + Bot Fight Mode is the best free combination.
* No CAPTCHA is unbeatable: human-powered solving farms exist. They make abuse slow and costly, not impossible.
* A user-agent-bound cookie means that if someone's browser updates mid-session they may see the check again. That's intentional.

## Deliberately not done

* **CAA records:** a wrong CAA record can stop Cloudflare renewing your certificate and take the site down. Cloudflare manages certificate issuance safely already.
* **IP-pinning the session cookie:** it would re-prompt people every time their phone switches between Wi-Fi and mobile data.
* **Geo-blocking:** you didn't ask for it and it would lock out travellers. Easy to add as a custom rule if you want it.
* **Image optimisation:** not security, but the logos are 3000×3000 PNGs (~7 MB total). Shrinking them to ~256 px would make the site load far faster. Keep the same filenames so the database still matches.
