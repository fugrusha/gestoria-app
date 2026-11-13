# Tasks

## 1. Regroup the navigation

- [x] 1.1 Add `nav.irpf` ("IRPF" in both languages), `nav.iva` ("IVA" in both) and `nav.intraEu` ("Operaciones intracomunitarias" / "Intra-EU operations") to `core/i18n-es.ts` and `core/i18n-en.ts` and remove `nav.returns`; verify `core/i18n-keys.spec.ts` passes once the new keys are used (no key unused, none missing)
- [x] 1.2 Replace the `nav.returns` group in the `NAV` constant of `app.ts` with three groups in this order after Libros: `nav.irpf` (Modelo 130), `nav.iva` (Modelo 303, Modelo 390), `nav.intraEu` (Modelo 349); keep paths, labels and icons, leave `app.html` untouched, and update the constant's doc comment, which still says "two groups"; verify with `npm run build` and by reading the nav in `make web`
- [x] 1.3 Update `app.spec.ts`: the link-order assertion now ends 130, 303, 390, 349, and the test "groups the Modelo 349 link with the other Modelos AEAT" is replaced by a Spanish-language test that the headings read Libros, IRPF, IVA, Operaciones intracomunitarias with the links `/modelo-130`; `/modelo-303` and `/modelo-390`; and `/modelo-349` under IRPF, IVA and intracomunitarias respectively, no "Modelos AEAT" heading remains, and an English test that the third heading reads "Intra-EU operations"; verify the scenarios under "Grouped by tax" and "Navigate to Modelo 349" are covered and `make test-frontend` passes

## 2. Documentation

- [x] 2.1 Update the Shell section of `frontend/DESIGN.md` to the groups Libros (Gastos, Ingresos, Bienes de inversión, Contactos), IRPF (130), IVA (303, 390) and Operaciones intracomunitarias (349), noting that a group keeps its heading when it has one link; verify the section matches `app.ts` and no "Modelos AEAT" remains in it
- [x] 2.2 Remove the "Group modelos by tax in the left side menu" item from "Next up" in `ai-docs/roadmap.md`, leaving the casilla tooltips item; verify the file still reads cleanly and `grep -rn "nav.returns\|Modelos AEAT" frontend/src frontend/DESIGN.md ai-docs` finds no stale reference

## 3. Final checks

- [x] 3.1 Run `make test` and `openspec validate group-modelos-by-tax-in-nav`; verify both pass
- [x] 3.2 With `make db api web` running, check the menu with the Playwright recipe in `frontend/DESIGN.md` at a width of 1024px or more and below it (drawer), in both colour schemes and both languages; verify headings and links fit the 272px panel, each link target is still 44px high, the active link is highlighted in every group, and following a link in the drawer closes it

## Workflow follow-up

- Archive the change after review; the 349 delta updates `openspec/specs/web-modelo-349-view`.
