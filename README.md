# ClashLabs: Who Would Win?

**ClashLabs is the fastest, funniest way to settle a "who would win" argument. Pick two sides, pick a strength test, hit FIGHT, and real physics decides.** Every result comes with the numbers behind it.

> The brand is a placeholder. See [Rebrand](#rebrand) to rename it in about 15 minutes.

## Positioning

| | |
|---|---|
| **Audience** | Teens and young adults who argue about "100 men vs 1 gorilla" on TikTok, Reddit (r/whowouldwin, r/NoStupidQuestions) and group chats. Also teachers who want a fun physics example. |
| **Twist** | Not a death match and not a coin flip. Eight measurable tests, each labelled with its law and formula: six of strength (tug of war `F ≤ μmg`, sumo push, arm wrestling `τ = F·r`, lift-off, truck pull `P = F·v`, head-on charge `p = m·v`) and two of pure physics (100 m sprint `v = d/t`, giant seesaw `τ = m·g·d`). All use real animal and human data. Arm wrestling and the sprint are **duels** (one champion per side, as in the real sport); the other six take crowds. A test a side can't enter (an ostrich arm-wrestling) is greyed out rather than won by forfeit. Tap the formula chip to see what every symbol means, worked through with the numbers on screen. |
| **Hook in 3 seconds** | A live arena on first paint: 50 chickens squaring off against a wolf. One tap on FIGHT and it plays. |
| **Core loop** | Land → FIGHT → funny animation → winner + "why" in plain numbers → "it takes 64 chickens" tipping point → try another test or matchup → share. |
| **Share artifacts** | Deep link to the exact matchup, a 1080×1350 result card (PNG), and a **vertical 1080×1920 video clip** for TikTok/Reels/Shorts, all made on the user's device. Plus two dares: a **challenge link** (`?bet=A`: "I say the gorilla wins, can you beat my call?" with a banner for the friend and a verdict after the fight) and **Guess how many** (`?guess=1`: slide to guess the tipping point, get 1–5 stars, send the same puzzle on). |
| **Return reason** | **Daily Clash**: one matchup, every test both sides can enter, call every winner, and get a Wordle-style score to paste in the group chat. Plus a streak for calling fights right. |
| **SEO surface** | Home, `tests.html` (every formula explained), `faq.html` (FAQPage JSON-LD), methodology, rankings and 1,081 static `/vs/<a>-vs-<b>/` pages (every pair of the 47 fighters) with a results table, tale of the tape and FAQ, plus a rankings page and a methodology page. |
| **Money path** | AdSense (in-feed and footer slots, lazy-loaded, no layout shift). Later: sponsored matchups, a merch-style "certified result" print, or an affiliate link for fitness gear on the athletes' pages. |

## How the physics works

Every result is deterministic: the same inputs always give the same winner. The full write-up is on [/methodology.html](src/pages/methodology.html).

- **Grip-limited force**: a side can't push or pull harder than its feet can grip. `F = min(muscle × m × g, μ × m × g)`.
- **Teamwork tax (Ringelmann effect)**: each extra member gives a little less. Ants coordinate well; cats don't.
- **Space limits**: only so many chickens fit in half a sumo ring (4.55 m), around a lifting platform or on one arm.
- **Fatigue**: force decays over time toward each species' stamina level, so long contests can flip.
- **Truck pull**: rolling resistance plus breakaway force, then `F = min(Fmax, P/v)`: force gets the truck moving, power decides the speed.
- **Charge**: momentum `m × v` with a run-up limit, an inelastic collision, and the slide distance after impact.
- **Brawl**: every hit delivers `E = F·d` (a throw `m·g·h`), a body goes down after ~25 J/kg (more for thicker bodies), only so many attackers fit around a target. 8 men beat a gorilla; ~550 chickens beat a man.
- **Sprint**: `v = vmax(1 − e^(−t/τ))` with a grip-limited launch and a stamina fade over 100 m. A crowd runs no faster than its fastest member.
- **Seesaw**: torque `m·g·d` on a 4 m arm; only so many bodies fit on the board, and the ones further in have less leverage.
- **Tipping point**: binary search for the smallest crowd that wins ("It takes 290 million ants to out-pull an elephant").

## Project structure

```
public/                     deployed as-is (plus generated pages)
  index.html                app shell; build.mjs fills <!--META--> <!--HERO--> <!--CONTENT--> <!--JSONLD-->
  assets/js/data.js         the roster: 47 fighters with mass, size, grip, strength ratios, stamina, facts, 3D look
  assets/js/physics.js      the 10 tests (brawl + 9 strength tests; arm, sprint and wall run are duels), simulation, tipping points, who can't enter (no DOM)
  assets/js/explain.js      verdicts, reasons, commentary, worked formulas (loaded with the first fight)
  assets/js/gl.js           tiny WebGL2 engine: instanced toy-vinyl shading, soft shadows, sky, fog, ACES
  assets/js/avatars.js      procedural rigged 3D toy avatars and their poses (no model files)
  assets/js/stage.js        the 3D arena: sets per test, face-off intro, winner close-up, slow-mo, confetti, UI insets
  assets/js/stage-fight.js  the brawl: boxing ring, punches, kicks, pounces, throws, knock-downs (loaded with the first brawl)
  assets/js/unlock.js       fighter unlocks: the clicker (20 taps = 1 spin) and the wheel (loaded on demand)
  assets/js/thumbs.js       renders picker portraits on the device (blob: URLs, no image downloads)
  assets/js/share.js        deep links, result card PNG, 1080×1920 video, BRAND strings
  assets/js/audio.js        synthesized sound effects (WebAudio, no audio files)
  assets/js/app.js          UI: picker panel, arena HUD, bets, results, sharing, Daily Clash dialog
  assets/js/config.js       GA4/GTM, AdSense, consent: the only file to edit to turn on money
  assets/js/monetize.js     consent mode v2 + analytics + lazy ad slots
  _dev/                     dev-only pages (avatars.html gallery, stage.html frames via ?at=, brand.html OG + icons); not deployed
src/pages/                  about, methodology, privacy, terms, 404 (templates for build.mjs)
scripts/build.mjs           generates /vs/ pages, rankings, info pages, sitemap.xml, robots.txt
scripts/serve.mjs           zero-dependency local server
```

## Develop

```bash
node scripts/build.mjs        # generate pages (about 7 s)
node scripts/serve.mjs 8080   # http://localhost:8080
```

No npm install: there are no dependencies. Generated pages are gitignored; the deploy workflow builds them.

**Regenerating the OG image and icons**: open `http://localhost:8080/_dev/brand.html`. It draws `og` (1200×630, save as JPEG) and the 180/192/512/maskable icons on canvases, which you save to `public/assets/img/`.

## Go-live checklist (owner steps)

1. **GitHub repo** (danielc576/clashlabs): before the first push, set Settings → Pages → Source = **GitHub Actions**.
2. **Domain**: clashlabs.io (Porkbun). It is already wired in: `config.js` `siteUrl` and the workflow's `SITE_URL` default, so canonical tags, absolute OG images, `sitemap.xml` and `robots.txt` (with its `Sitemap:` line) are generated on every deploy.
3. **DNS at Porkbun** (Domain Management → DNS): first delete the parking records (the `ALIAS` to `pixie.porkbun.com`, the `CNAME www → pixie.porkbun.com` and any `*` wildcard), or the site shows Porkbun's "Coming Soon" page and HTTPS never provisions. Then add `A` ×4 `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, `AAAA` ×4 `2606:50c0:8000::153` to `2606:50c0:8003::153`, and `CNAME www → danielc576.github.io`.
4. **Verify the domain** at account level (your GitHub Settings → Pages → Add a verified domain → TXT record at Porkbun), so nobody else can claim it.
5. Repo Settings → Pages → Custom domain = `clashlabs.io`, save, wait for the DNS check, then tick **Enforce HTTPS**. If `www` has no certificate after ~15 min, remove the domain and save it again (GitHub only covers `www` when its CNAME already resolved at save time). No `CNAME` file is needed with Actions deploys.
6. Re-run the workflow (Actions → Build & deploy → Run workflow) once HTTPS is on.
7. **Analytics**: the GTM container `GTM-KGB6ZS26` is set in `config.js` (not loaded on localhost). GTM only collects what its tags define: in tagmanager.google.com add a **Google tag** with the GA4 measurement ID (`G-…`) on All Pages, and a **GA4 Event** tag (event name `{{Event}}`) on a Custom Event trigger matching `.*` as a regex, excluding events that match `^gtm\.`; then **Submit** (publish) the container. Custom HTML tags won't run: the CSP blocks inline scripts.
8. **AdSense**, once there is traffic: put `ca-pub-…` in `config.js`, in `<meta name="google-adsense-account">` on every page, and in `public/ads.txt`; create ad units for the `inFeed`, `footer` and `result` slots. For EEA/UK traffic, publish Google's certified CMP message and set `consent.mode = 'google-cmp'`.
9. **Contact**: the site has no email address. AdSense reviewers look for a way to reach the owner, so before applying add one to `src/pages/about.html` (domain email forwarding is free at most registrars, or link the repo's GitHub Issues).
10. Google Search Console: add the domain property `clashlabs.io` (TXT record at Porkbun) and submit `https://clashlabs.io/sitemap.xml`.

Check live with curl: the apex returns 200, `http://` and `www` redirect with 301, `/sitemap.xml` returns 200, and the homepage has `<link rel="canonical">`.

## Capacity (GitHub Pages: about 100 GB/month soft limit)

| What | Transfer (gzip) |
|---|---|
| First visit (HTML, CSS, JS needed for the first paint, icon) | about 110 KB |
| Each extra matchup page (assets cached) | about 5 KB |
| Result card and video | 0: made on the user's device |
| OG image (social crawlers only) | 110 KB |

100 GB ÷ 110 KB ≈ **900,000 first visits a month (about 30,000 a day)**, more with return visits. Ads are served by Google and don't count. If you get close, put Cloudflare's free plan in front of the domain.

## Launch plan (low budget)

1. Record 5–10 vertical clips with **Export video** (100 men vs gorilla, 1M ants vs elephant lift, 50 chickens vs wolf) and post one a day on TikTok, Reels and Shorts. The hook goes in the first second: "How many chickens does it take to beat a wolf?"
2. Post the most surprising results on r/whowouldwin and r/theydidthemath, with the methodology link. Value first, not "check out my site".
3. Share the Daily Clash in a few Discord servers and group chats; the Wordle-style score does the rest.
4. Watch `fight`, `share` (its `content` is link, image, video or daily), `video_export_done`, `daily_lock` and `call_result` in GA4, and double down on the matchups people share most.

## Rebrand

1. Find and replace `ClashLabs` / `clashlabs` (about 50 places: `index.html`, `src/pages/`, `scripts/build.mjs`, `site.webmanifest`, `config.js`).
2. Redraw the mark in `public/favicon.svg` and in `public/_dev/brand.js` (same paths), then re-render the OG image and icons.
3. Colours live in CSS variables at the top of `styles.css` and in `RED`/`BLUE`/`GOLD` in `share.js` (canvas) and `C` in `stage.js` (3D).

Not affiliated with the UFC or any league, promotion or athlete. Fighters are generic archetypes, not real people.
