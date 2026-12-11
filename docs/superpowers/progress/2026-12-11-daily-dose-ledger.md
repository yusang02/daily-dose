# SDD ledger — plan: docs/superpowers/plans/2026-12-11-daily-dose.md
Spec: docs/superpowers/specs/2026-12-11-daily-dose-design.md (reachable)
Execution: per plan's 실행 묶음 table — one implementer + one reviewer per bundle; user asked to report after each bundle.

## Preflight (bundle A)
| Pair/Task | Shared | Finding |
|---|---|---|
| T1→T3 | cardKey(deckId, front) | consistent |
| T2→T3 | StoredCard, Session shape | consistent (pruneSession uses quiz.order/index/results) |
| T1→T4 | config BACKUP_SCHEMA, BACKUP_REMIND_DAYS | consistent |
| T1 self | 9 csv + 1 html tests vs interface | consistent |
| T2 self | tests vs interface | consistent |
| T3 self | mergeSummary update=only changed; test expects 0 for identical | consistent |
| T4 self | makeBackup format = spec ch.9 | brief must point implementer to spec ch.9 |
Ruling: bundle per plan table (user-approved) rather than per-task reviewer — plan explicitly mandates it — cost: coarser review.

## Progress
BASE bundle A: 96ad62f
Bundle A impl: eeba3f3 2fb6200 b5718b5 702b783 (23 tests pass). Review: Needs fixes (I1 test script portability, I2 pruneSession studyIndex).
Fix round 1 dispatched to implementer a31c2c628d50678de: I1 -> "cd tests && node --test" (bare node --test would pick up .claude skill tests), I2, + minor M5 wrongAt null.
Ruling: Minors 3,4,6,7 parked — validateBackup depth/unterminated quote/coverage are polish; revisit in final review — cost: hand-edited backup could pass validation.
Fix round 1: ecfefbd — controller scoped re-check of 3-hunk diff, 25/25 pass. Bundle A: complete (commits 96ad62f..ecfefbd, review clean after fix; minors parked)
BASE bundle B: ecfefbd. Impl a69b18b530113844f: ab7fd7a, da27a68 (33 pass, Playwright db check ok).
Ruling: grade() without quiz grades card and leaves session unchanged — brief tests require it, quiz is the only grading UI — cost: silent no-op if a screen grades outside a quiz.
Bundle B review (a093f123ff5dc6af9): Needs fixes — I1 sync throw, I2 coverage, I3 weak updatedAt assert. Fix round 1 sent incl. minors restoreAll keeps updatedAt, renameDeck unknown id.
Ruling: listDecks getAll kept — progress needs every card anyway — cost: memory with very large libraries. Parked: onversionchange, fake-db no rollback model.
Fix round 1: 5feeffd — controller scoped re-check, 40/40 pass. Bundle B: complete (commits ecfefbd..5feeffd, review clean after fix; minors parked)
User: "물어보지말고 모든 번들 진행하고 결과 보고해" — run C..F continuously, report at end.
BASE bundle C: 5feeffd
Preflight C..F:
| T7→T12 | restoreFromFile export in settings.js | T7 needs it before T12 exists. Ruling: T7 creates settings.js with real restoreFromFile + placeholder render; T12 completes screen. cost: none |
| T7→T9/T10 | sessionHome in common.js | T7 stubs, T9 implements, T10 reuses — consistent |
| T9→T10,T11 | cardHtml/bindSwipe | consistent |
| T12→T13 | getVersion() in app.js | T12 consumes T13's getVersion. Ruling: bundle E does T13's getVersion first or T12 shows "-" until T13; implementer orders within bundle E. |
| T13 self | assets.test lists every file under css/js/icons + index + manifest | consistent |
| T14 | real-device steps + merge-to-main deploy | Ruling: merge/deploy and iPhone checks are user actions; F does DEPLOY.md + HIG review via screenshots only |
| Browser checks | plan uses npx serve + DevTools | Ruling: Playwright headless in container |
Bundle C impl: 8adb7c5 6d4b150. Ruling: missing icons/manifest are Task 13 scope.
Bundle C review (a5cebd3a2d198636a): Needs fixes — I1 loadRepo fetch-all/no res.ok, I2 restore no catch, I3 import errors silent; minors 1-5,7,8 sent too; sha256Hex location parked.
Ruling (user Q): reviews on opus from C-fix re-review onward; implementers stay sonnet.
Bundle C fix 990806b, opus re-review a7a7b7b9554636d3c: 8/9 fixed; #4 residual 70vw/4.5em.
Ruling: relative units (vw, em, %, opacity) allowed — rule bans hex and px — cost: none. Regressions (tab gap 4px, star icon 20px) accepted; check in HIG screenshot pass.
Bundle C: complete (commits 5feeffd..990806b)
BASE bundle D: 990806b
Bundle D impl a9223e383fa50e1af: 57a6449 b13d952 65737a7
Bundle D opus review STOPPED by user request (out of tokens) before verdict. Session paused.

## Resume here
1. Re-run opus review of bundle D: diff 990806b..65737a7 (Tasks 9-11). Fix findings via sonnet, opus re-review.
2. Bundle E (Task 12 settings+backup, Task 13 SW/manifest/icons/assets.test) — sonnet impl, opus review. T12 needs getVersion from T13: do T13's getVersion first or show "-".
3. Bundle F (Task 14): docs/DEPLOY.md + HIG review via screenshots. Merge to main / iPhone checks = user.
4. Final whole-branch review on opus. Parked minors: validateBackup shallow, unterminated CSV quote silent, fake-db has no rollback, restoreFromFile pending on picker cancel, swipe locked 300ms mid-flight.
Rules: implementers sonnet, reviewers opus; commit trailers per session; report to user in Korean.
Resumed. User: if sonnet codes poorly, use opus. Bundle D opus review re-dispatched (a5fb10d2900088453).
Bundle D opus review: Needs fixes — I1 list snapshot taken on home render (spec 5.4). Minors 1-5 + nits sent to sonnet a9223e383fa50e1af (fix round 1).
Bundle D fixes ad5698f, 193afb0; opus re-review a7b041d9ff9867280: Approved. Parked nits: focus after study "처음부터 다시 보기"; skip navigate when startListSession returns null.
Bundle D: complete (commits 990806b..193afb0)
BASE bundle E: 193afb0
Bundle E impl a9e59602fe005a342: 4014ab0 0f69922 (43 pass)
Bundle E opus review ac71e01193161cabb: Needs fixes — I1 controllerchange only when had controller. Minors 2-7 sent (7 = iOS share activation, prebuild File). Minor 8 toast slot accepted.
Bundle E fix ce77d03; opus re-review ae95469101406d148: 6/7, #7 prepareBackup rejection breaks render. Follow-up sent. Nits parked: stale prebuilt file during rebuild, bindStepper ignores onChange promise.
Bundle E fix 2: 22f398e — controller checked diff = reviewer's exact fix; 43 pass per implementer.
Bundle E: complete (commits 193afb0..22f398e)
BASE bundle F: 22f398e
Ruling: F (DEPLOY.md + HIG screenshot review + fix Criticals) on opus — design judgment.
Bundle F (opus a0fb796a6d042206c): 9d76371 7f8f2a0. Ruling: -apple-system-body Dynamic Type supersedes spec line 406 note — update spec line in final wave. Bundle F complete.
Final review (opus a55e4d353cfecb99f): Merge after fixes — I1 backup restore HTML injection via settings + shape. Minors 1-5. Parked triage: only validateBackup shallow must-fix. FIX_BASE: 7f8f2a0
Final fix wave 35ae635 (opus a1eb7178e77254e22), opus re-review a79b2c8503e46606e: Approved, 46 pass.
Ruling: parked residual nits — refreshHeader seq race (ms window), back button over empty run route, crafted backup with quiz.order ids outside cardIds throws (no script) — cost: rare cosmetic/crash only from hand-made files.
All bundles complete. Awaiting user: merge to main + iPhone checks (docs/DEPLOY.md).
