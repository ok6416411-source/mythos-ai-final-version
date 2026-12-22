# Architecture rules
- Keep Mythos Code desktop sources as raw files under `src/lib/mythos-code-app`; `mythosCli.ts` packages them into the downloadable build ZIP.
- Keep the browser extension source under `extension`; regenerate `public/mythos-browser.zip` after every extension change.
- Connect the desktop app to the browser extension only through a token-protected loopback bridge bound to `127.0.0.1`.
- Show safe, concrete work activity to users; never expose private model chain-of-thought or raw reasoning tokens.
- Account measured provider usage in a user-scoped MythosAI ledger across clients; check quotas only when admitting a task so continuations can finish.
- Route chat through the shared AI helper with Offload Cloud attempted before existing providers; store its admin-managed key only in service-role-only app_secrets so all clients share routing without receiving credentials.

Themes: colour themes are CSS data-theme overrides on <html> (src/lib/colorTheme.ts); components use semantic tokens so themes apply everywhere.
- Preserve the existing Swift/WKWebView iOS shell under `src/lib/mythos-handy`; both ZIP export and GitHub Actions use these sources, and UIKit's keyboardLayoutGuide alone resizes native content to avoid double keyboard insets.
- The iPhone app under `src/lib/mythos-handy` is native SwiftUI (chat, weather card, Mythos Code relay remote, settings) talking to Supabase directly with the publishable key; `scripts/build-ios.py` and `buildHandyZip` fill `__SITE__`/`__SUPABASE_URL__`/`__SUPABASE_KEY__` in every Swift file. `WebTab` remains only for account, signup and legal pages; native screens keep one keyboard owner (SwiftUI `safeAreaInset`), web sheets keep keyboardLayoutGuide.
- Work steps look the same everywhere: `src/lib/mythos-code-shared/steps.js` is the source for step icons, sentences and the one-colour Mythos logo (`.mlogo`) in Mythos Code and the website (`src/lib/steps.ts`); `mythos-handy/Sources/Steps.swift` mirrors its rules. Between texts, steps collapse into one muted line with a chevron (summary from `summarize`, icons only when opened); images are bordered cards below their description; the bottom line shows logo, time, measured tokens. Show one live status line only, never two thinking indicators.
