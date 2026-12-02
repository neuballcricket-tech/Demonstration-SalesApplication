# Style Guide

How to build and change screens in this app. Step forms have a few extra rules in `workspaceSteps/STYLE_GUIDE.md`.

- Tokens and global rules: `src/styles/app.css` (Tailwind v4, no `tailwind.config.js`)
- Shared components: `src/components/ui/`, imported from `../ui`
- Class helpers: `cn()` and `tv()` from `src/lib/cn.ts`
- Colours for JS (charts, runtime styles): `COLOR` and `CHART_SERIES` from `src/components/ui/tokens.ts`

Read a page close to yours before starting: `TrackAndTrace.tsx` (search form and results), `BookingList.tsx` (filters, table, dialog), `KYCForm.tsx` (long form, print).

## Rules

1. **Use the shared components.** ESLint rejects native `<select>`, `<datalist>`, date, time, checkbox, radio and file inputs, and `alert`, `confirm` and `prompt`.
2. **Style with Tailwind utilities that use the theme tokens.** The default palette does not exist: `bg-blue-500` is a lint error. Need a new colour, size, radius or shadow? Add a token to `app.css`.
3. **No arbitrary values for colour, font size, radius, shadow or z-index.** They are fine for one-off layout sizes: `w-[220px]`, `grid-cols-[1fr_120px]`.
4. **Inline `style` only for values known at runtime**: a role colour, a category colour, a bar width.
5. **Merge classes with `cn()`**, so a later class overrides an earlier one. Use `tv` from `src/lib/cn`, not from `tailwind-variants`.
6. **Nothing under 11px.** `text-label` is the smallest size.
7. **Do not remove the focus ring** and do not set `cursor-*`. Both are global rules in `app.css`.
8. **Use a plain hyphen** `-` in text and for an empty value.

Repeated class strings go in an UPPER_CASE constant at the top of the file (`CARD`, `TH`, `TD`, `SECTION_TITLE`). Keep one of the name endings listed in `CLASS_SELECTORS` in `eslint.config.js`, so that the Tailwind lint checks the string.

## Components

| Component | Use for | Notes |
|---|---|---|
| `Field` | Label, required mark, hint and error around one control | Children is a function: spread its `ids` on the control |
| `Input`, `Textarea` | Text | Same props and `onChange(e)` as the native elements |
| `NumberInput` | Numbers | Native change events, so `number \| ''` state works |
| `Select` | One choice from a list | `onChange(value)`. An empty value shows `- Select -`: pass a `placeholder` only for other wording. Add an option with value `''` when users may clear the choice |
| `ComboBox` | Type to search, with or without free text | `value` is the text in the input. Build `items` with `uniqueItems()` |
| `PortCombobox`, `SearchCombobox`, `TagInput` (`../shared`) | Ports, searchable records, several values | |
| `DatePicker`, `TimeField` | Dates and times | `'YYYY-MM-DD'` and `'HH:mm'` strings. Shows dd/mm/yyyy. Default "today" is `todayISO()` |
| `Checkbox`, `RadioGroup` + `Radio` | Yes/no, one of a few | `onChange(boolean)`, `onChange(value)` |
| `FileButton` | Choosing files | `onSelect(files)` |
| `Button` | Actions | `variant`: `primary`, `secondary` (default), `ghost`, `danger`. `isPending` shows a spinner and disables the button, so a focused button loses focus: use it on page buttons only. An icon-only button needs `aria-label` and a `Tooltip` |
| `Modal` | Dialogs | `size`: `sm`, `md`, `lg`. Pass `isDismissable={!saving}` while saving. Do not give the save button `isPending`: keep it enabled with `aria-busy` and a spinner icon, and ignore repeat presses with an in-flight ref (Edit Rate in `RateList.tsx`) |
| `Tooltip` | Short help on a focusable element | |
| `Badge` | Status | `tone`: `neutral`, `info`, `success`, `warning`, `danger`, `orange` |
| `EmptyState`, `LoadingState`, `ErrorState` | Nothing to show, loading, failed | `ErrorState` takes `onRetry` |

Messages go through the page's `onFlash` prop.

## Tokens

| Kind | Utilities |
|---|---|
| Brand | `primary`, `primary-hover`, `primary-strong`, `primary-subtle`, `accent`, `accent-on-dark` |
| Text | `text-fg`, `text-fg-label`, `text-fg-muted` |
| Lines | `border-line` (controls), `border-line-soft` (cards, rows), `border-line-popover` |
| Backgrounds | `bg-surface`, `bg-surface-hover`, `bg-canvas`, `bg-disabled` |
| Meaning | `danger`, `success`, `warning`, and `*-bg`, `*-fg`, `*-line` for tinted boxes (`info`, `success`, `warning`, `orange`; `danger` has `-bg` and `-line`) |
| Font size | `text-label` 11px, `text-control` 13px, `text-body` 14px, `text-title` 18px |
| Radius | `rounded-control` 4px, `rounded-card` 6px, `rounded-option`, `rounded-day` |
| Shadow | `shadow-popover`, `shadow-focus` |
| Layers | `z-(--z-modal)`, `z-(--z-toast)` |

Use of colour:

- Selected and active things (toggles, tabs, menu items) are navy: `border-primary bg-primary text-white`. Teal `accent` is only for small information accents.
- Decisions use their meaning when selected: accept is `success`, reject is `danger`.
- Category colours shared with a badge or chart (rate source, event type) may stay runtime values.

## Layout and alignment

- Spacing is on the 4px grid: `gap-3` between stacked fields, `gap-x-4` between columns. A two-column form is `grid grid-cols-2 gap-x-4 gap-y-3`.
- Controls are 32px high. `sm` (28px) is for dense table rows and chips, `lg` (40px) only for Login.
- All controls in one row have the same height and the same top. Use `items-end` when one of them has no label.
- A card is `rounded-card border border-line-soft bg-surface p-4`. A field label is 11px, 600, uppercase (`labelClass` in `ui/controlStyles.ts`, which `Field` applies).
- A `DatePicker` needs 141px, or 177px next to a clear button. A filter row goes to fewer columns before its date column gets narrower than that: `grid-cols-3 xl:grid-cols-6` without a clear button (`InquiryList.tsx`), `grid-cols-3 min-[1440px]:grid-cols-6` with one (`BookingList.tsx`).
- A header and its rows that are separate grids need tracks that ignore their content: `minmax(0,1fr)` or a fixed width, not a bare `1fr`. Otherwise the labels drift from the controls.
- Put a wide table in `overflow-x-auto`.
- Check every change in the browser at 1440 and 1024 wide: nothing cut off, overlapping or outside its card.

Page heading:

```tsx
<div className="mb-4 flex items-center gap-2">
  <Radar size={18} aria-hidden="true" className="text-primary" />
  <h2 className="m-0 text-title font-bold text-fg">Track &amp; Trace</h2>
</div>
```

Form card:

```tsx
const CARD = 'rounded-card border border-line-soft bg-surface'

<div className={cn(CARD, 'mb-5 p-4')}>
  <div className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3">
    <Field label="Carrier" required error={errors.carrier}>
      {ids => <Select {...ids} value={carrier} onChange={setCarrier} options={carrierOptions} placeholder="Select carrier" />}
    </Field>
    <Field label="ETD">
      {ids => <DatePicker {...ids} value={etd} onChange={setEtd} />}
    </Field>
  </div>
  <div className="flex justify-end">
    <Button variant="primary" icon={<Search size={14} aria-hidden="true" />} isPending={loading} onClick={search}>
      Search
    </Button>
  </div>
</div>
```

## Icons and accessibility

- Icons are from lucide-react only, `aria-hidden="true"` next to text. One icon per meaning. Sizes: 14px in buttons, icon-only ones included; 16px for the dialog close button, the back arrows of page headers and the Workspace + buttons; 18px in page headings; 12px in dense rows and small buttons.
- Anything clickable is a `<button>`. A table row may have a mouse shortcut (`is-clickable`) if a button in the row does the same.
- A toggle has `aria-pressed`, a group of toggles `role="group"` and a label.
- Every control has a name: `Field`, or `aria-label` in table rows.

## Pages

Each page is a route at `/<page id>` (React Router, declarative mode: `BrowserRouter` in `main.tsx`, `<Routes>` in `App.tsx`), so Back, Forward, a reload and a deep link keep the page. `/` opens `/workspace`; any other address shows a not-found state. To add a page: add its id to `PageId` and `PAGE_LABELS` in `src/types/pages.ts` (that adds the route), a case in `renderPage` in `App.tsx`, and load the file with `lazyPage(() => import('./components/pages/MyPage'))`, not with a plain import, so it loads on first visit. A page unmounts when the user leaves it, so anything to keep belongs in `App.tsx`; what must survive a reload goes in the address (Workspace's step is `?step=`, Rate Check's inquiry is `?inq=&variant=`).

Go to another page with a link: `ButtonLink` (looks like a `Button`) or `Link` from `react-router`, with `pagePath(id)` as `to`. A page that navigates after an action calls `navigate` (or App's `navigateTo`, which also checks the role). Tests render a component that uses either inside a router with `renderWithRouter` from `src/test/router.tsx`.

A large page keeps its effects and handlers in the page file and puts its panels in a folder next to it: `workspace/` for `Workspace.tsx`, `rateCheck/` for `RateCheck.tsx`, `workspaceSteps/` for the step forms. Rate Check's state is in `rateCheck/useRateCheckState.ts`; the other pages keep their state in the page file. A panel is a `renderX(ctx)` function called as a plain function, with no hooks inside; the page builds one `ctx` object before its `return` (the type is in the folder's `context.ts`). Small components shared by the panels sit next to them in the same folder.

Types are in `src/types/` and backend calls in `src/api/`, one file per area. Import them from the `types` and `api` folders (their `index.ts`), not from the area files. Shared request helpers are in `src/api/client.ts`.

## Not covered by this guide

The quotation document and the emails built in `workspaceSteps/utils.ts` leave the app, so they carry their own inline styles. Do not convert them.

## Before committing

`npm run lint` (0 errors), `npx tsc -b`, `npx vitest run`, `npm run build`.
