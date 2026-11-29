# Modern Spanish Federation

A static rebuild of the public Modern Spanish Federation website, made with HTML, CSS and JavaScript. It includes side-by-side La Liga and La Liga Hypermotion standings, fixtures and results, and club profiles.

The federation contains two eight-club standings: La Liga and La Liga Hypermotion. The Modern Spanish Federation remains the league name.

## Team logos

Team logo images are loaded from the `Images` folder using these filenames:

- `spain_athletic-club_3000x3000.football-logos.cc.png`
- `spain_atletico-madrid_3000x3000.football-logos.cc.png`
- `spain_barcelona_3000x3000.football-logos.cc.png`
- `spain_real-betis_3000x3000.football-logos.cc.png`
- `spain_real-madrid_3000x3000.football-logos.cc.png`
- `spain_sevilla_3000x3000.football-logos.cc.png`
- `spain_valencia_3000x3000.football-logos.cc.png`
- `spain_villarreal_3000x3000.football-logos.cc.png`
- `spain_almeria_3000x3000.football-logos.cc.png`
- `spain_burgos_3000x3000.football-logos.cc.png`
- `spain_castellon_3000x3000.football-logos.cc.png`
- `spain_eibar_3000x3000.football-logos.cc.png`
- `spain_girona_3000x3000.football-logos.cc.png`
- `spain_granada_3000x3000.football-logos.cc.png`
- `spain_mallorca_3000x3000.football-logos.cc.png`
- `spain_sporting-gijon_3000x3000.football-logos.cc.png`

The site uses these local images in the standings, club cards, and club profiles. Club initials appear when an image is not available.

## Publish on GitHub Pages

1. Add these files to the root of a GitHub repository.
2. In **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
3. Open the published URL after GitHub finishes its deployment.

## Cloudflare admin

The public site remains on GitHub Pages. The admin interface and live league API run as a separate Cloudflare Pages project backed by D1. The admin supports club management, fixtures, and result entry; standings are recalculated from completed fixtures.

1. In `cloudflare\wrangler.toml`, replace `REPLACE_WITH_D1_DATABASE_ID`, set `CF_ACCESS_ISSUER` and `CF_ACCESS_AUD`, and replace `YOUR-USERNAME.github.io` in `ALLOWED_ORIGINS` with the public site's exact origin.
2. From the `cloudflare` folder, create the Pages project and D1 database:

   ```powershell
   npx wrangler pages project create modern-spanish-federation-admin
   npx wrangler d1 create modern-spanish-federation
   ```

3. Copy the D1 database ID into `wrangler.toml`, then apply the seeded schema:

   ```powershell
   npx wrangler d1 migrations apply modern-spanish-federation --remote
   ```

4. Create a Cloudflare Access application for `modern-spanish-federation-admin.pages.dev`. Protect `/admin*` and `/api/admin/*`, and allow only your own email address. Put the application's team issuer and audience tag in `wrangler.toml`.
5. Deploy from the `cloudflare` folder:

   ```powershell
   npx wrangler pages deploy public --project-name=modern-spanish-federation-admin
   ```

6. If you choose a different Pages project name, update `site-config.js` and the two Admin links in `index.html`. The public site reads live data from the configured Cloudflare API; until the API is deployed and its origin is allowed, it shows the local baseline with a connection warning.

The migration seeds the current 16 clubs. Cloudflare Access protects every admin mutation, and the API verifies its signed Access JWT before accepting changes.
