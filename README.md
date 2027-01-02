# Simple POS

An offline-first point-of-sale web app for small shops: Order register, item
editor, sales history with an hourly performance chart, settings (currency,
styling, HKMA FPS QR payments), and a service worker for full offline use.
Built with React, TypeScript, Vite, and Tailwind CSS.

All data stays in your browser (localStorage) — zero backend, zero accounts.

## Multi-device sync (optional, self-hosted)

Simple POS has no server of its own and needs none. If you *want* your
registers to share journals, the separate
[simple-pos-sync](https://github.com/gala-malus/simple-pos-sync) repo
ships a sync server you deploy to **your own** Cloudflare account
(Worker + Durable Objects, one command, free tier works). Sync stays off
until you enable it in Settings — the app works fully offline without
it, and there is no hosted variant.

## Analytics (hosted demo only)

The hosted demo at https://pos.cideworks.com/ sends a small set of **anonymous**
events to our PostHog (EU Cloud) so we can see whether the demo is used and how:

- `$pageview` — page loads
- `button_tap` — taps on buttons, labelled by the button's text or `aria-label`
  (first 80 characters). No prices, item names, or any other data.
- `sale_completed` — that a demo sale was recorded. No sale data attached.

There is **no personal data**: no profiles are built, autocapture and session
recording are off, and Do Not Track is respected. This only applies to the
hosted demo deployment:

- The analytics loader (`public/analytics.js`) ships with a build placeholder
  (`__POSTHOG_TOKEN__`). Our deploy workflow replaces it from a GitHub secret.
- Forks, local development, and your own deployments build with the placeholder
  unfilled — the loader detects that and does nothing: no script, no network
  calls, no tracking.
- To add analytics to *your* deployment, replace the placeholder with your own
  PostHog project token at build time (or edit the file) — it then reports to
  your project, not ours.

## Development

npm install
npm run dev      # local dev server
npm test         # unit tests (pos logic, FPS QR, chart, styling)
npm run build    # production bundle -> dist/

## Deploy

GitHub Actions deploys automatically on every push to main (see
.github/workflows/deploy.yml). Enable Settings -> Pages -> Source: GitHub
Actions once; the site goes live at https://<user>.github.io/<repo>/.

Open the site once online so the service worker caches it — after that it
works fully offline.

## CSV schema

Exports use a UTF-8 BOM + CRLF and are compatible with the reference POS:

- Sales: `Order #, Date, Time, Cashier, Items, Item Count, Total`
  -> `pos-sales-YYYY-MM-DD.csv`
- Menu: `Name, Price, Category[, Options]` — options are
  `Description (#rrggbb) | ...` -> `pos-menu-YYYY-MM-DD.csv`

Imports accept the same headers (case-insensitive).
