# Simple POS

An offline-first point-of-sale web app for small shops: Order register, item
editor, sales history with an hourly performance chart, settings (currency,
styling, HKMA FPS QR payments), and a service worker for full offline use.
Built with React, TypeScript, Vite, and Tailwind CSS.

All data stays in your browser (localStorage) — zero backend, zero accounts.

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
