# Development

## Requirements
- Node.js 20+ (22 LTS recommended) and npm
- Windows 10/11 x64

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install locked dependencies |
| `npm run dev` | Vite dev server (hot reload) + Electron |
| `npm run build` | Build main, preload and renderer into `dist/` |
| `npm start` | Build and launch |
| `npm run typecheck` | TypeScript strict check |
| `npm test` | Unit tests (vitest) |
| `npm run check:locales` | Arabic/English key + placeholder parity |
| `npm run check` | All of the above checks |
| `node scripts/ui-smoke.mjs [--docs]` | End-to-end test on the real app, off-screen; screenshots to `screenshots-tmp/` (`--docs`: README images to `docs/screenshots/`) |
| `npm run dist:win` | Build + Windows NSIS installer into `release/` (run on Windows) |
| `npm run dist:dir` | Build + unpacked app (`release/win-unpacked`) |
| `node scripts/package-smoke.mjs [exe]` | Smoke-test a packaged build |

## Tests
- `npm test` — unit tests. Real-engine YARA tests are skipped unless `NAKHLA_TEST_YR=/path/to/yr`
  (or the old `BLAZMA_TEST_YR`) is set; real-system Windows tests run with `NAKHLA_WIN_INTEGRATION=1`.
- `node scripts/ui-smoke.mjs` — drives the real Electron app in Arabic and English with the window
  kept off-screen and a temporary data folder.
- Network tests use mocks/localhost only.

## Continuous integration
`.github/workflows/ci.yml` runs on pushes to `main`, pull requests and manual dispatch:
- **check** on `windows-latest` — `npm run check`. On Windows this includes
  `tests/windows-integration.test.ts`, which runs the real PowerShell scripts (system facts,
  Defender/firewall status, forensics collectors, network), Authenticode (a signed system binary
  and an unsigned script with a hostile file name), and a report-only Defender scan of the EICAR
  test file (assembled at runtime). It only touches localhost, system files and temp files.
- **e2e** on Windows — the full UI smoke test on the real app; screenshots uploaded as an artifact.
- **package** on Windows — `npm run dist:win` + `scripts/package-smoke.mjs`; the unsigned installer
  is uploaded as an artifact (14 days). Nothing is published and no secrets are used.

## Releases
`.github/workflows/release.yml` is started manually (**Actions → Release → Run workflow**, tag such
as `v1.0.0`). On a clean Windows runner it runs `npm run check`, builds the installer, runs
the packaged-app smoke test, writes `SHA256SUMS.txt`, creates a GitHub build-provenance attestation
(verify with `gh attestation verify <file> -R mr-kateba/Blazma-Cyber`) and publishes a GitHub
Release (pre-release by default) with notes from `.github/release-notes.md`.
Code signing is optional: repository secrets `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD`; without them
the installer is unsigned. Never use a self-signed certificate for public releases — Windows does
not trust it and users would have to install an untrusted root.

## Packaging
Configuration: `electron-builder.yml`.
- Only `dist/` and `package.json` are packaged (everything is bundled by esbuild/Vite, so all npm
  packages are devDependencies). Source maps are excluded.
- Windows: per-user NSIS installer, `requestedExecutionLevel: asInvoker`, no elevation, Arabic +
  English installer UI, app data kept on uninstall (clear it from the Privacy Center).
- Electron fuses: RunAsNode off, `NODE_OPTIONS` off, Node inspector arguments off, embedded asar
  integrity validation on, only load the app from `app.asar`. Because the inspector is disabled,
  Playwright's `electron.launch()` can't attach to a packaged build — `scripts/package-smoke.mjs`
  uses the Chromium DevTools protocol instead.
- No `publish` target. Updates: Settings → Check for updates → Download and install (SHA-256 verified).
- `npm run dist:win` runs on Windows.
- Code signing: set `CSC_LINK` / `CSC_KEY_PASSWORD` (or `WIN_CSC_*`) in the environment. Never
  commit certificates or passwords.

## Adding a module
1. Add backend logic in `src/core` (pure) and/or `src/main/services` (OS access).
2. Add typed methods to `BlazmaApi` in `src/shared/api.ts`, expose them in `src/preload/index.ts`,
   and register validated handlers in `src/main/ipc.ts`.
3. Add the page in `src/renderer/pages`, remove `planned` from its `nav.ts` entry.
4. Add every string to **both** `locales/en.json` and `locales/ar.json`.
5. Add tests. Update ENGINEERING.md when a decision changes.

## Environment variables (development only)
- `NAKHLA_DATA_DIR` — use an isolated data directory (`BLAZMA_DATA_DIR` still works)
- `NAKHLA_OFFSCREEN=1` — keep the window off-screen and never show it (tests, screenshots)
- `BLAZMA_FORCE_OFFLINE=1` — force Offline Mode on
