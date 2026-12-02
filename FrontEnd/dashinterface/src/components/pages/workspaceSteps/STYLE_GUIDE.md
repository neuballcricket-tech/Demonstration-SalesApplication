# Workspace Step Forms

Extra rules for `InlineStepForms.tsx` and `steps/` (forms in the right-hand panel) and `ModalStepForms.tsx` (forms in a dialog). Everything in `../GENERAL_STYLE_GUIDE.md` applies here too.

## Structure of an inline step

```tsx
<div className="flex flex-col gap-4">
  <StepHeader title="RECORD CUT OFFS" subtitle={bkg.customer_name} />

  <section className="flex flex-col gap-3">
    <SectionHead>Cut offs</SectionHead>
    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
      <Field label="SI Cutoff" required>
        {ids => <DatePicker {...ids} value={siCutoff} onChange={setSiCutoff} />}
      </Field>
      <Field label="Remark">
        {ids => <Input {...ids} value={remark} onChange={e => setRemark(e.target.value)} />}
      </Field>
    </div>
  </section>

  <div className="flex justify-end gap-2">
    <Button variant="primary" onClick={handleModalSubmit}>Save</Button>
  </div>
</div>
```

- 16px between blocks (`gap-4`), 12px between a heading and its fields (`gap-3`), 16px between columns.
- The actions are right-aligned at the end, the primary one last.
- Inline steps do not pass `isPending`: `handleModalSubmit` ignores a second press while a submit runs.

## Shared pieces (in `shared/components.tsx`)

| Piece | Use for |
|---|---|
| `StepHeader` | Navy title bar at the top of a step |
| `SectionHead`, `FormSection` | Heading, and a headed two-column group of fields |
| `CollapsibleHead` | Heading that hides its fields (House BL, Master BL) |
| `SummaryRow` | Label and value row of a read-only table |
| `RegistryValue` | Read-only value from the client registry |
| `SendMethodToggle`, `ToggleGroup` | Email or WhatsApp; one of a few choices |
| `ConfirmCheck` | "I confirm that I have sent..." box |
| `FileAttach` | File picker with the chosen name and a remove button |
| `DraftPanel`, `ContextCard` | Collapsible message draft; notes from the previous step |

`ModalStepForms.tsx` has `ChoiceGroup` (decision buttons), `BookingSummary`, `CutoffDates`, `InfoNote` and `CardHead`.

Use these before writing new markup, and move a piece out of the file only when another file needs it.

## Values

- A read-only control is an `Input` with `readOnly className="bg-canvas"`. Plain facts go in a `SummaryRow`.
- A selected toggle is `SELECTED_TOGGLE` (navy). Decisions use `SELECTED_SUCCESS`, `SELECTED_DANGER` or `SELECTED_WARNING`.
- Show a validation message through the `error` prop of `Field`, or in a box: `rounded-card border border-danger-line bg-danger-bg px-3 py-2 text-control text-danger`.
- In a row of a table of inputs each control has its own `aria-label`, for example `Seal No row 2`.

## Modal steps

- The form is inside `Modal`. Its body already stacks children with a 12px gap; a `<form>` around them needs `flex flex-col gap-3`.
- Pass `isDismissable={!submitting}` and put Cancel and the primary button in `footer`. Disable Cancel while submitting, but not the primary button (no `isPending`): it keeps focus, and `handleModalSubmit` ignores repeat presses.
