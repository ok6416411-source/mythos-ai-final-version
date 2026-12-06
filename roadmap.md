# Upgrade roadmap
- [ ] Current iPhone request: shared web experience, compact keyboard input and existing logo; GitHub Actions IPA packaging. Native compilation/install verification requires the GitHub macOS runner and an iPhone.
- [ ] 1. Stability: immediate send, auth refresh without chat reset, partial response recovery, controlled scrolling; test core flow.
- [ ] 2. Mobile: remove expensive effects, input sizing, light/dark tokens and switch; inspect mobile.
- [ ] 3. AI: consistent model names (done), complete HTML continuation (tested), inline interactive UI and quiz (exists, tested); tests.
- [ ] 4. CLI/desktop: audit tools and continuation, repair concrete errors; packaged builds require external release runner.
- [ ] 5. Builders: preserve files, downloadable HTML/ZIP and honest publishing results; verify.
- [ ] 6. Integrations: audit existing integrations, speech and media, identify credential/hosting blockers; no fake connections.
- [ ] 7. Verification: selective tests, live browser checks, usage guide and explicit remaining blockers.
- [ ] External backend/data migration: blocked until database export, storage files, destination deployment access and provider configuration are available; do not cut over prematurely.
- [x] Speed/streaming: immediate stream + pings, parallel Google fallback, larger output limits (tab-leave recovery still open).
- [ ] MythosAI token usage per USER (not per API key) visible in web, app and CLI; hourly/weekly/monthly token limits; never stop an admitted running task at the limit.
- [ ] Continue all seven phases in order, including remaining stability, builders, integrations and practical verification; report blockers honestly.
- [x] AI routing: Offload first when configured; existing providers remain fallback (source implemented).

- [x] Offload Cloud: secure admin key entry, shared routing and four fallback/identity tests.
- [ ] Offload live verification: deployed; waits on admin-provided Offload key.

- [x] Current request (code done, deployed; live signed-in test open): execute real web tools independently of model support; repair shared coding verification and context loss in app/CLI; run regression tests and package checks.

- [x] Wake Cloud backend first (done, healthy).
- [ ] Full backend migration and Lovable removal: verify destination access, data export/import and cutover before removing anything.

- [done] Default olive green, theme picker on website, app and CLI colours
