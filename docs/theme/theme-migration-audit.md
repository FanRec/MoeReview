# Theme migration audit

Date: 2026-07-11
Scope: WP-0 and WP-1
Baseline: repository `HEAD` before the `--mr-*` migration

## Inventory

The previous styles contained 196 custom-property declarations across 91 unique names and 1,574 references across 92 unique names. The declarations were split between `index.css` and three successive root blocks in `design-system.css`; because `design-system.css` loaded last, its unlayered v3 block was the effective source for the workspace UI.

The migration now has 88 unique public `--mr-*` properties and 1,568 references. Every public reference has a definition. Component-private runtime properties such as `--context-width`, `--html-preview-height`, and `--i` remain intentionally private.

Before migration, five referenced properties had no declaration in either stylesheet:

- `--shadow-2`
- `--shadow-soft`
- `--surface-2`
- `--html-preview-height` (runtime-provided)
- `--i` (component-provided)

The first three are now mapped to defined semantic tokens. The last two remain component-private values with local fallbacks or runtime owners.

## Token mapping

| Previous family | Public token family | Decision |
| --- | --- | --- |
| `--paper`, `--canvas`, `--color-bg` | `--mr-color-page` | Merge by page-background semantics |
| `--paper-solid`, `--color-bg-2` | `--mr-color-page-secondary` | Merge by secondary page semantics |
| `--surface-solid`, `--color-surface` | `--mr-color-surface` | Merge as opaque surface |
| `--surface`, `--color-surface-glass` | `--mr-color-surface-translucent` | Preserve translucent surface semantics |
| `--ink`, `--color-text` | `--mr-color-text` | Merge |
| `--ink-2`, `--ink-3` | `--mr-color-text-secondary`, `--mr-color-text-tertiary` | Preserve hierarchy |
| `--line`, `--line-strong`, `--color-border*` | `--mr-color-border`, `--mr-color-border-strong` | Normalize border hierarchy |
| `--accent*`, `--color-accent*` | `--mr-color-accent*` | Merge accent states |
| `--green*`, `--color-success*` | `--mr-color-success*` | Rename by state semantics |
| `--amber*`, `--color-warning*` | `--mr-color-warning*` | Rename by state semantics |
| `--red`, `--color-error*` | `--mr-color-danger*` | Normalize error/danger naming |
| `--purple*`, `--color-purple*` | `--mr-color-info*` | Retain existing visual role without color-based API naming |
| `--rail*` | `--mr-color-navigation*` | Rename by stable region semantics |
| `--font-sans`, `--font-display`, `--font-mono` | `--mr-font-ui`, `--mr-font-heading`, `--mr-font-code` | Split typography roles |
| `--radius*` | `--mr-radius-*` | Map to control/card/panel/overlay roles |
| `--spacing*` | `--mr-space-*` | Normalize spacing scale |
| `--shadow*` | `--mr-effect-shadow-*` | Map by card/floating/overlay/composer role |
| `--dur*`, `--ease*` | `--mr-motion-*` | Normalize duration and easing roles |
| layout width/height variables | `--mr-size-*` | Rename by semantic region/content role |

No compatibility aliases remain. Business CSS consumes only the new semantic names.

## Hard-coded style audit

The baseline contained 268 color literals or color functions, 184 `border-radius` declarations, 81 `box-shadow` declarations, and 54 `font-family` declarations. They were reviewed using these rules:

- Theme-bearing page, surface, text, border, accent, status, typography, radius, shadow, motion, and primary layout values moved to public tokens.
- Structural values remain local when they express a component invariant: icon geometry, one-pixel separators, minimum touch targets, breakpoint-specific layout, chart/diagram internals, and animation keyframe geometry.
- Literal white remains only where text is explicitly rendered on a colored/inverse control or in third-party content compatibility styling.
- `color-mix()` expressions remain local when their inputs are semantic tokens, because they derive transient component states rather than establish a new theme source.
- Third-party code rendering colors remain isolated from the application surface palette.

## Stable theme API

The following regions are now exposed:

- `app`
- `navigation`
- `header`
- `learning-content`
- `context-panel`
- `composer`

The first component selectors are `markdown`, `quiz-card`, `quiz-option`, `code-block`, `session-list`, `input-bar`, `progress`, and `modal`. Internal DOM structure is deliberately not public API.

## Visual baseline

- [Desktop light](../baselines/theme-migration/welcome-desktop-light.png)
- [Desktop dark](../baselines/theme-migration/welcome-desktop-dark.png)
- [Mobile light, 390x844](../baselines/theme-migration/welcome-mobile-light.png)

Browser verification confirmed both theme modes, a 1440x900 desktop viewport, a 390x844 mobile viewport, no horizontal mobile overflow, and no browser console warnings or errors.

## Migration checklist

- [x] Establish the central Token Schema.
- [x] Establish a single `--mr-*` token source.
- [x] Remove old variable declarations and references.
- [x] Resolve previously undefined theme variables.
- [x] Add stable region and component selectors.
- [x] Verify light/dark switching and responsive layout.
- [x] Pass TypeScript/Vite build and lint.
- [x] WP-2: validate persisted theme state and migrations.
- [x] WP-2: apply saved mode before the first React render.
- [x] WP-2: add runtime token application and error logging.
- [x] WP-3: deliver the persisted, keyboard-accessible quick settings drawer.
- [x] WP-4: deliver six independent light/dark theme families and real preview images.
- [x] WP-5 through WP-7: deliver structured editing, JSONC/CSS editing, history, import/export, and safe recovery.
- [x] WP-8: add automated schema, resolution, CSS safety, store, and component tests.
- [x] WP-8: confirm final visual quality by product-owner review; no additional visual baseline expansion requested.
