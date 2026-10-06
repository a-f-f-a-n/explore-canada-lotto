# SDD ledger — plan: docs/superpowers/plans/2026-10-06-lotto-loading.md

Execution: inline, all six tasks together, approved October 6, 2026.
Ruling: Use the existing project and a persistent documentation ledger, not Git-based workspace scripts or commits — user prohibited Git changes — cost: no commit-based rollback; tests and retained exports provide verification.
Pre-flight: Task 1 manifest/payload contracts match Task 2 validation and fetch keys.
Pre-flight: Tasks 2–3 immutable records and summaries support per-pool caches and period service.
Pre-flight: Tasks 3–5 separate request generations protect UI; Task 4 latest-state controllers consume selected draws, not snapshots captured at observer creation.
Pre-flight: Tasks 1/5/6 retain compatibility exports but remove the full browser script from startup.
Baseline: node --test --test-reporter=dot tests/*.test.mjs → 42 passing.
Task 1: complete — new tests RED (missing export functionality) → GREEN 3/3; full suite 45 passing; workbook build counts 1275/6119/1490, workbookUnchanged true.
Tasks 2–3: complete — new tests RED → GREEN 5/5, full suite 50 passing; transport caching/retries, summary parity/fallback, per-pool all-threshold parity and request invalidation verified.
Task 4: complete — lifecycle/independent advanced computation tests RED → GREEN 3/3; full suite 53 passing. Charts and disclosures use current state; observer fallback and disposal tested.
Task 5: integration request test RED → GREEN; full suite 54 passing. Browser initial DOM: 0 SVGs, 0 combination cards, 0 closed table rows, 963 total elements. Startup transport integration requests exactly manifest/main/current.
Browser regression: open odd/even table closed after period change (RED); preserved open keys while regenerating patterns. Live jackpot table refresh verified: zoom → 10 rows with Maxmillions column; period change → 50 rows.
Measurement limitation: browser sandbox exposes DOM but not Performance resource entries. Use real-loader transport integration request logs and generated payload sizes, not a claimed browser network trace.
Browser regression: cold #history stayed at page top because content was hidden during native fragment scrolling (RED); restore known section anchor after initial statistics load.
Anchor verification exposed smooth scrolling through intermediate lazy sections, shifting the final target (RED). Startup restoration uses instant scrolling; cold narrow #checker then landed at 23.58px (section scroll margin), with closed rows 0.
Task 5: complete — browser exact main-only query 1 match; all pools 3+ query 428 matches; none selected disables search; pin52 remains first after frequency sorting; bell sum162 highlights/hides/removes and open table refreshes. Custom one-draw period refreshes pattern/open jackpot/bell tables. Drag May12–Aug11 → 27 rows; reset and Oct2 tooltip verified, only main winning numbers. Closing jackpot disclosure removes all rows. Desktop light/dark and narrow light/dark tested, no horizontal page overflow at 390px viewport.
Task 6: complete — rebuild workbookUnchanged true with same counts; 54/54 tests pass; changed module syntax checks pass; benchmark asserts parity and startup size reductions. Data bytes: archive raw1163104/gzip134195/brotli95217; startup raw251644/gzip31452/brotli22639. Compressed response sizes exclude assets/headers and are not enabled hosting behavior.
DOM measurement: top startup963 elements/0SVG/0combination cards/0closed table rows; after visiting deferred sections3836 elements/5SVG/9cards/0closed table rows. Observer initialization follows viewport, so lower anchors can initialize a nearby chart immediately.
Final review: fresh-context senior reviewer independently verified54 tests; no Critical/Important issues.
Final: minor (deferred): typing in history search while a period is loading or dates are unapplied replaces its loading/apply message with zero-results wording; eventual data and results are correct.
Final: Ruling: retain ledger and project files instead of deleting a Git-ignored workspace — no Git commits were authorized, so this is the persistent record — cost if wrong: extra documentation file, not data loss.
Review boundaries: browser layout/interactions verified by author; mobile load timing, deployed compression/cache behavior and external historical-source accuracy are not claimed. Source archive remained unchanged; no external data retrieval, deployment or Git mutation.
