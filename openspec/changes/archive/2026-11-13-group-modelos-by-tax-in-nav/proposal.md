# Proposal

## Why

The side menu lists Modelo 130, 303, 349 and 390 in one flat "Modelos AEAT" group. They belong to
different taxes (IRPF, IVA, intra-EU operations), and the list will keep growing (a 347 is the
natural next one). Grouping by tax now keeps the menu readable and tells the user which tax a
filing belongs to before they open it. It is the first item of the roadmap's "Next up" list.

## What Changes

- The "Modelos AEAT" group is replaced by three flat groups, each with an `h2` heading like
  "Libros" today: **IRPF** (Modelo 130), **IVA** (Modelo 303, Modelo 390) and **Operaciones
  intracomunitarias** (Modelo 349). There is no umbrella heading above them.
- The Modelo 349 link moves after the 390, so the links read in group order: 130, 303, 390, 349.
- A group with a single link (IRPF, intracomunitarias) keeps its heading.
- Headings are translated: "IRPF" and "IVA" stay as they are in both languages, the third is
  "Operaciones intracomunitarias" in Spanish and "Intra-EU operations" in English. The
  `nav.returns` key is removed.
- Routes, link labels, icons and the active-link behaviour do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-modelo-349-view`: the requirement "Modelo 349 is reachable from the main navigation" puts
  the link in the intracomunitarias group instead of the Modelos AEAT group.

No other Modelo view spec names the navigation group, so they need no delta. The grouping of
130, 303 and 390 is documented in `frontend/DESIGN.md` rather than in their specs.

## Impact

- `frontend/src/app/app.ts`: the `NAV` constant is regrouped; `app.html` already loops over groups
  and is unchanged.
- `frontend/src/app/core/i18n-es.ts` and `i18n-en.ts`: three heading keys added, `nav.returns`
  removed (`i18n-keys.spec.ts` fails on an unused key).
- `frontend/src/app/app.spec.ts`: the link-order assertion and the "groups the Modelo 349 link with
  the other Modelos AEAT" test change, and tests for the IRPF and IVA groups are added.
- `frontend/DESIGN.md`: the Shell section still lists only 130, 303 and 390 under "Modelos AEAT";
  it is updated to the new groups and now includes the 349.
- `ai-docs/roadmap.md`: the "Group modelos by tax" item is removed from "Next up".
- No backend, API, route or dependency change.
