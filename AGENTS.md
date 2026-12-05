# CLMS-FE agent instructions

## Parent-facing UI

The website is for parents. Every page, label, message, accessible name, and document title shows only parent-facing information.

- Leave out developer details: screen codes such as `S04`, the course name or code and assignment wording, the word Arduino, device and Thing IDs, `localhost`, the server, and demo or demo-team wording.
- Call the geofence the allowed area in UI text. Code and API names keep `geofence`.
- Location status reads “Inside allowed area”, “Outside allowed area”, or “Unknown”, and monitoring reads “Monitoring on” or “Monitoring off”. Describe only what CLMS knows; no text calls the child safe.
- `tests/parent-facing.mjs` holds the excluded patterns. The unit suite scans `src/` and `index.html` with it, and `tests/smoke-scrum-18.mjs` scans the rendered pages. Add a pattern there when another kind of developer detail must stay hidden.

## Checks

Before a pull request that changes the UI, run lint, the unit tests, the build, and every smoke suite in the README, including SCRUM-18 and SCRUM-19.

## Design system

Read [`design-system/clms/MASTER.md`](design-system/clms/MASTER.md) before changing any page, component, or style. Build UI from the shared components in `src/components` and the tokens in `src/styles/tokens.css`; add a token there before using a new value. The unit suite rejects raw colours outside the token file and checks token contrast, and `tests/smoke-scrum-19.mjs` checks layout, focus, and shared styles at 390 px and 1280 px. Follow the design system as committed; do not regenerate it with ui-ux-pro-max.
