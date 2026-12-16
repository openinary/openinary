---
name: openinary-design
description: Build or change an Openinary interface (dashboards, admin, docs, new products) with the design system @openinary/design. Use before writing, editing or reviewing any screen, component or CSS in the Openinary repository. Not for other projects: the package is internal and not on npm.
---

# Openinary design system

`@openinary/design` (packages/design) is the source of truth for how Openinary
looks and behaves: tokens, React components on Base UI, and a check. Its
documentation is at https://openinary.dev/docs/design. You do not need to
remember the API: read the page of each component before you use it.

## Where to read

In the Openinary repository, read the files, which match the code you have:

| You need | Read |
|---|---|
| The list of components | `ls apps/docs/src/content/docs/design/components` |
| When to use one, its rules, its gotchas | `apps/docs/src/content/docs/design/components/<name>.mdx` |
| Its props | its entry in `packages/design/props.json` |
| Code that works | `apps/docs/src/examples/<name>/*.tsx` |
| Colors, type, spacing, motion | `apps/docs/src/content/docs/design/foundations/<name>.mdx` |

In another Openinary project, fetch `https://openinary.dev/docs/design/components/<name>/index.md`:
the same page, with its examples and its props. The index is
`https://openinary.dev/docs/design/llms.txt`.

## Rules

1. Use the component when there is one. Never write a bare `<button>`,
   `<input>`, `<select>`, `<table>` or a `div` that opens a menu.
2. `className` on a component is for width, margin and position. For another
   look, use its props; failing that, a wrapper of your own.
3. Colors, radii and shadows are tokens: `bg-oi-card`, `text-oi-ink-weak`,
   `rounded-oi-lg`, `var(--oi-line)`. No hex, no Tailwind palette, no `dark:`
   for colors, since tokens switch on their own.
4. Type is one class: `text-oi-h1`, `h2`, `h3`, `body`, `label`, `meta`, `micro`.
5. One `primary` button per view. A destructive action confirms in an
   AlertDialog that names what is lost.
   The button that opens it is `danger-secondary`; the red fill, `danger`, is
   only for the last step.
6. Every screen has its empty, loading and error states, with EmptyState,
   Skeleton and Alert.
7. Give each icon-only button an `aria-label`, each field a `Field` with a
   label, each section title the right heading level.
8. Parents space their children with `gap`. Logical classes: `ms-2`, not `ml-2`.
9. Sentence case, plain words. An error says what to do next.

## Which component

| To | Use |
|---|---|
| Do something, or link with the look of a button | Button |
| Choose one of 2 to 4, always visible | SegmentedControl, or Radio in a form |
| Choose one of 5 or more | Select; Combobox when the list is long enough to search |
| Turn a setting on, at once | Switch |
| Agree, or pick several | Checkbox |
| Offer actions | Menu; ContextMenu only doubles a visible Menu |
| Show a few controls next to their button | Popover |
| Ask for a short input | Dialog |
| Confirm something that cannot be undone | AlertDialog |
| Show the details of a row, keep the list | Drawer |
| Say that something worked | Toast |
| Say something that must stay | Alert |
| Name an icon button | Tooltip, plus its `aria-label` |
| List things with columns | Table; DocsTable for text |
| List the properties of one thing | DetailList |
| Show a number | Stat; Meter against a limit; Chart over time |
| Wait | Skeleton (Skullet, around the real markup) for a shape, `loading` for a button, Spinner for the rest |

## When you are done

1. Run the check on what you wrote and fix each line. Do not silence it:
   `pnpm exec openinary-design-check <folder>`
2. Look at the screen in light, in dark and at 390px wide. Use it with the
   keyboard only. Try a name of 80 characters, and an empty list.
3. If a component lacks something, say so. Add it to `packages/design`
   (its README has the steps), never as a copy in the screen.
