## Decisions

- **Por diferencias, not por sustitución** (RFACT art. 15.5 allows both): the reports sum incomes, so differences net with
  no report change; substitution would need every report to skip the replaced invoice.
- **A rectificativa is an income**, not a new table: numbering, PDF, issuing and tenancy are reused.
- **Drafts stay deletable and their number reusable**: they were never issued, and reusing avoids a gap.
- **No backfill**: nothing records whether an existing or imported income was issued, so the migration invents no `issued_at`.

## Not covered / open

A gestor should confirm the choice above and the R1-R4 use. 303/390 modification casillas, the 349 rectifications section,
importing `R` rows, a snapshot of the issuer's details at issue time, and VeriFactu are not modelled. The migration was
checked as generated SQL, not applied to Postgres. The export of `R` rows is not verified against AEAT.
