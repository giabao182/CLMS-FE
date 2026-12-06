# CLMS design system

This is the master design document for the parent website. It was generated once with ui-ux-pro-max v2.15.0 (Minimalism and Swiss style, React with CSS Modules) and edited to the SCRUM-19 decisions. UI tickets follow it as it is; extend it here when a new pattern is needed, and do not regenerate it.

Token values live only in [`src/styles/tokens.css`](../../src/styles/tokens.css). This document names tokens by role and states the rules.

## Principles

- **Status first.** A parent sees an alert, the child's status, and the map before any setup task.
- **State only what CLMS knows.** Status text never calls the child safe, and stale data is labelled as last known.
- **Calm and plain.** Minimalism and Swiss style: white surfaces on a light slate page, one blue accent, clear type hierarchy, generous spacing, no decoration.
- **Light mode only.**

## Tokens

| Group | Tokens | Rules |
| --- | --- | --- |
| Brand | `--color-primary`, `--color-primary-hover`, `--color-on-primary`, `--color-link` | Trust blue marks the one primary action in a region, links, the current marker, and the saved allowed area. |
| Neutrals | `--color-background`, `--color-surface`, `--color-surface-muted`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-control-border` | `--color-border` is decorative. Inputs, secondary buttons, and map controls use `--color-control-border`. |
| Status | `--color-inside`, `--color-outside`, `--color-unknown`, `--color-off`, `--color-info`, each with a `-soft` background | Use only for the matching state. Pair every status colour with its icon and text. |
| Disabled | `--color-disabled`, `--color-disabled-text` | Disabled controls keep readable text. |
| Map | `--color-map-canvas`, `--color-map-marker-stale`, `--area-fill-opacity`, `--crosshair-size`, `--map-handle-size` | The canvas shows behind loading tiles. The stale marker marks a last known location. Allowed areas are filled at `--area-fill-opacity`. Circle handles draw a `--map-handle-size` dot inside a 44 px hit area. |
| Type | `--font-sans`, `--font-mono`, `--text-xs` to `--text-3xl`, `--leading-*`, `--tracking-*`, `--weight-*`, `--underline-offset` | Inter Variable, self-hosted from `@fontsource-variable/inter`. Body text is 16 px at line height 1.5. Page titles use `--text-3xl` (`--text-2xl` below 640 px), region titles and overview card names `--text-xl`, notice titles `--text-lg`, and Set up card titles `--text-base`. |
| Space | `--space-1` to `--space-16` | 4 px scale. Cards pad `--space-6` (`--space-4` below 640 px); stacked regions are `--space-4` apart. |
| Shape | `--radius-sm`, `--radius-md`, `--radius-lg`, `--shadow-sm`, `--border-width`, `--border-width-strong`, `--accent-width` | Badges use the small radius, controls the medium one, cards the large one. Cards, map controls, and map labels carry the one shadow, `--shadow-sm`. Invalid fields and the active tab use the strong border; notices use the accent border. |
| Focus | `--focus-ring`, `--focus-offset` | Every focusable element shows the ring on `:focus-visible`, including the map and its controls. |
| Motion | `--duration-fast`, `--ease-out` | Transition colour and border only. Under `prefers-reduced-motion` the duration drops to 0 and the map turns off Leaflet's zoom, fade, and pan animations. |
| Layout | `--control-height`, `--checkbox-size`, `--brand-mark-size`, `--content-width`, `--form-width`, `--measure`, `--header-text-min`, `--card-min-width`, `--account-width`, `--map-height`, `--map-height-compact`, `--topbar-height`, `--qr-size`, `--recovery-code-width` | Controls, including map zoom buttons, are at least 44 px tall. Descriptions stay within `--measure`. |
| Layers | `--z-map-overlay`, `--z-alert-bar`, `--z-skip-link` | The crosshair sits above map tiles; the alert bar sits above page content and the map; the skip link sits above everything. |

Breakpoints: below 640 px padding and type tighten and coordinate fields stack, and from 1024 px the child profile uses two columns. The overview grid fills as many columns of at least `--card-min-width` as fit. CSS custom properties cannot hold media queries, so these two widths are written in the stylesheets.

## Components

Shared components live in `src/components` and own their CSS modules. Feature code composes them and adds layout and token-based text styles. Join class names with `classNames` from `src/components/ui`.

| Component | Use |
| --- | --- |
| `Button`, `ButtonLink` | `Button` performs an action, `ButtonLink` navigates. `primary` for the main action of a region, `secondary` for the rest. A busy action disables its button and changes the label, for example “Saving…”. |
| `Card` | The surface for every region and setup task. The page supplies its heading. |
| `Input`, `Select`, `Checkbox` | `Input` and `Select` share the `Field` wrapper. Every field has a visible label. Hints and errors are linked through `aria-describedby`. Errors carry an icon and the outside colour. |
| `StatusBadge` | Location: Inside (check icon), Outside (warning triangle), Unknown (question icon, dashed border). Monitoring: on (play icon), off (pause icon, dashed border). |
| `Notice` | Page and form messages: `info`, `success`, `warning`, and `danger`, each with its own icon and a left accent border. An out-of-area alert is a `danger` notice with a title; the alert bar stacks one per child. A monitoring interruption warning is a `warning` notice with a title in the profile's Status region. |
| `PageHeader` | The page title, a one-line description, and an optional action. |
| `Brand` | The CLMS mark and name, linking to the overview. |

## Layouts

- **Account pages** (sign in, sign up, page not found): the brand above one centred card holding the Sign in and Sign up tabs and the page, at every width.
- **App pages**: a top bar with the brand and Sign out, then the alert bar while any child is outside the allowed area, then the content, up to `--content-width` wide. The alert bar sticks to the top of the viewport above the map (`--z-alert-bar`).
- **Overview**: a responsive grid of child profile cards, then the Browser notifications card.
- **Child profile**: the alert bar, then the status, the map, and Set up (allowed area, paired device, profile name). Below 1024 px these stack in that order. From 1024 px the map takes a left column that stays in view while the page scrolls, and the status card and Set up fill the right column.

## Map

Leaflet keeps its behaviour. The canvas, the zoom and attribution controls, the saved and draft areas, the markers, the draft point labels, the circle handles, and the keyboard crosshair take their colours, radii, and focus ring from tokens. The center handle is a surface dot with a primary ring and the edge handle a filled primary dot. Handles serve pointer and touch only; keyboard users shape the circle through its fields. The center handle shows the `move` cursor and the edge handle `grab`, in place of the pointer cursor, and both show `not-allowed` while the map is disabled. The edge handle sits above the center handle, so a radius dragged down to the center can be dragged out again, and a tap on either handle never sets a map point.

## Rules

- Colours come only from `src/styles/tokens.css`. Other stylesheets and TypeScript reference tokens; the unit suite rejects raw hex, `rgb()`, `hsl()`, `white`, and `black` elsewhere.
- Add a token to the token file before using a new value. When it is a text, border, or focus colour, add its pair to `tests/design-tokens.mjs`, which the unit suite checks against WCAG AA (4.5:1 for text, 3:1 for borders and focus).
- Use Lucide icons. Do not use emoji as icons.
- Pointer cursor on every clickable control; `not-allowed` on disabled ones.
- Keep the parent-facing wording rules in [`AGENTS.md`](../../AGENTS.md).

## Pre-delivery checklist

- Pages use shared components and tokens only.
- No horizontal scroll at 390 px; the child profile shows the alert bar, status, and map in the first viewport at 390 px and 1280 px.
- Tabbing shows the focus ring on every control.
- Each status is readable without colour.
- `node --test tests/demo-1.test.mjs` and `node tests/smoke-scrum-19.mjs` pass.
