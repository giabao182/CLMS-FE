# CLMS website

The parent website of the [Child Location Monitoring System](https://github.com/DuyTuong101/clms-child-location-monitoring-system). Parents use it to pair a child's phone, follow its position on a street map, draw an allowed area, and see alerts. It is built with React 19, Vite 8, TypeScript, CSS Modules, and Leaflet.

The main repository includes this one as its `frontend/` folder. Its [README](https://github.com/DuyTuong101/clms-child-location-monitoring-system#readme) starts the whole system and shows how to try it without a phone.

## Run it

Use Node.js 22.23 or a later 22 release. Start the API from the main repository first, then run:

```powershell
npm ci
npm run dev
```

Open `http://localhost:5173`. Use `localhost`, not `127.0.0.1`, so that the session cookie and browser notifications work. Vite forwards `/auth`, `/children`, and `/notifications` to the API.

| Variable | Default | Meaning |
| --- | --- | --- |
| `CLMS_API_TARGET` | `http://127.0.0.1:3000` | API address for the development server. |
| `VITE_CLMS_TILE_URL` | OpenStreetMap | Leaflet URL template of another map tile provider. |

## Pages

| Page | Route |
| --- | --- |
| Sign in | `/login` |
| Sign up | `/register` |
| Children overview | `/dashboard` |
| Add child | `/dashboard/add-child` |
| Child profile | `/dashboard/children/:childId` |
| Security (two-step verification) | `/account/security` |

## Source layout

```text
src/
  app/            router, page titles, session guard
  layouts/        account pages and signed-in pages
  components/     shared UI components
  features/       one folder per feature: auth, security, dashboard, children,
                  geofences, alerts, notifications, not-found
  serviceWorker/  shows browser notifications, served as /sw.js
  shared/         API client, session, geometry, time format
  styles/         design tokens and base styles
tests/            unit tests and browser smoke suites
docs/             design system
```

## Behavior worth knowing

- **The backend decides.** The website checks field formats only. Ownership, area geometry, and the `INSIDE`, `OUTSIDE`, or `UNKNOWN` result come from the API.
- **Results expire in the page.** Every position and result carries the time it stays current. The page counts that down itself, so an unreachable API or a stalled refresh shows **Unknown** instead of an old result.
- **An open page refreshes every two seconds.** The alert bar appears on every signed-in page.
- **Times are in Vietnam time**, for example `01 Jan 2026, 14:03:22`.
- **Map tiles come from OpenStreetMap.** Tile requests reveal the viewed area to that server, so a production deployment needs its own or a contracted tile provider.

The [design system](docs/design-system.md) covers visual rules and parent-facing wording.

## Checks

```powershell
npm run lint
npm test
npm run build
```

The browser smoke suites need Google Chrome and a compiled backend. From this folder inside the main repository:

```powershell
$env:CLMS_TEST_BACKEND_DIR = (Resolve-Path '..\backend').Path
npm run test:smoke
```

Each suite starts its own API and website on free ports with a temporary database, and never contacts the map tile servers. Set `CLMS_TEST_CHROME` if Chrome is installed elsewhere. Run one suite with `node tests/smoke-<name>.mjs`.

| Suite | Covers |
| --- | --- |
| `parent-access` | Sign-up, sign-in, sign-out, sessions, profile editing |
| `two-step-verification` | Authenticator codes, recovery codes, turning it on and off |
| `add-child` | Creating a child profile |
| `pairing-and-location` | Pairing codes and the GPS map |
| `unpairing` | Unpairing and replacing a phone |
| `street-map` | Tiles, markers, panning, point picking |
| `geofence-and-monitoring` | Drawing both area shapes, turning monitoring on and off |
| `circle-dragging` | Moving and resizing a circle on the map |
| `out-of-area-alert` | The alert for a child outside the area |
| `browser-notifications` | Push notifications and the alert bar |
| `gps-loss-warning` | The warning when location updates stop |
| `fallback-email` | Fallback email and delivery status |
| `local-expiry` | Results that expire while the API is unreachable |
| `parent-facing-text` | No developer details on any page |
| `design-system` | Layout, focus, and shared styles at 390 px and 1280 px |
