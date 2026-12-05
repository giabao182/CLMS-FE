# CLMS-FE agent instructions

## Parent-facing UI

The website is for parents. Every page, label, message, accessible name, and document title shows only parent-facing information.

- Leave out developer details: screen codes such as `S04`, the course name or code and assignment wording, the word Arduino, device and Thing IDs, `localhost`, the server, and demo or demo-team wording.
- Call the geofence the allowed area in UI text. Code and API names keep `geofence`.
- Location status reads “Inside allowed area”, “Outside allowed area”, or “Unknown”, and monitoring reads “Monitoring on” or “Monitoring off”. Describe only what CLMS knows; no text calls the child safe.
- `tests/parent-facing.mjs` holds the excluded patterns. The unit suite scans `src/` and `index.html` with it, and `tests/smoke-scrum-18.mjs` scans the rendered pages. Add a pattern there when another kind of developer detail must stay hidden.

## Checks

Before a pull request that changes the UI, run lint, the unit tests, the build, and every smoke suite in the README, including SCRUM-18.
