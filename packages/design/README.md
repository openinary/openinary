# @openinary/design

Openinary's design system: tokens, styled React components on [Base UI](https://base-ui.com), and the check that keeps screens on them. It is the source of truth for every new screen of Openinary. It is internal: not on npm, not supported in other projects for now, and it changes without notice. The documentation, with live examples, is at [openinary.dev/docs/design](https://openinary.dev/docs/design).

This file is for who changes the package. To use it, read the docs.

## Layout

| Path | What it holds |
| --- | --- |
| `src/tokens.css` | Every color, radius, shadow, size and duration, for both themes |
| `src/<name>.tsx`, `src/<name>.css` | One component: its parts and its styles |
| `src/popup.css`, `sheet.css`, `input.css` | What menus, panels and fields share |
| `src/choice.tsx`, `option.tsx`, `copy.tsx`, `panel.tsx`, `calendar.tsx` | Internals several components share, without a page |
| `src/styles.css` | All the CSS, in `@layer components` |
| `src/tailwind.css` | The tokens as Tailwind classes |
| `props.json` | Generated from the types: `node scripts/props.mjs` |
| `check/` | `openinary-design-check` |

The pages are in `apps/docs/src/content/docs/design`, the examples they run in `apps/docs/src/examples`.

## Rules for a component

1. **On Base UI when it has the part.** Behavior, focus and ARIA come from it. Native HTML when that is enough (`<hr>`, `<figure>`, `<details>`). No other dependency.
2. **Named exports, flat**: `Dialog`, `DialogTrigger`, `DialogContent`. No `Dialog.Content`: it does not cross a server component boundary. `"use client"` only where there is state, an effect, a handler or Base UI.
3. **Few parts.** Wrap the portal, positioner, backdrop and icons. A screen writes content, not plumbing. A part that only forwards a Base UI part is a re-export: `export const Menu: typeof Base.Root = Base.Root`.
4. **`className` is for width, margin and position.** Looks are a `variant`, a `size` or a `data-*` attribute. `className` lands on the visible box.
5. **The class of a root is `oi-<name> oi-root`**, plus `oi-focus` if the keyboard reaches it. Parts are `oi-<name>-<part>`. State is styled on Base UI's `data-*` attributes, never on a class toggled by hand.
6. **Only tokens in the CSS.** No raw color, radius, shadow, duration. Radius nests: the inner one is the outer one minus the padding.
7. **It survives its content**: one letter, 200 letters without a space, no image, zero, a million, right to left (logical properties only), a 320px screen, 200% zoom.
8. **It answers every input**: keyboard, hover only under `@media (hover: hover)`, a bigger target under `(pointer: coarse)`, `prefers-reduced-motion`, `forced-colors`.
9. **A TSDoc line on every component and every prop.** It becomes the docs table. Say what it is for and what to pass, not its type.
10. **Nothing jumps**: a control keeps its size when it loads, is checked, or gets an error.

Writing: sentence case, plain words, no em or en dashes.

## Adding one

1. `src/<name>.tsx` and `src/<name>.css`, then its `@import` in `src/styles.css`, in alphabetical order.
2. `apps/docs/src/examples/<name>/*.tsx`: one default export per file, real Openinary content.
3. `apps/docs/src/content/docs/design/components/<name>.mdx`, with the sections of `button.mdx`. List it in its group, in `DESIGN_COMPONENTS` of `apps/docs/astro.config.ts`.
4. `node scripts/props.mjs`, then `pnpm --filter @openinary/design test type-check`.
