# Nakhla Cyber engineering guide

Persistent guide for anyone working in this repository. Read it before changing code.
Update it whenever an architectural decision changes.

## Licensing notices

Upstream copyright and license notices (the bundled engines, rules and data listed in
THIRD-PARTY-NOTICES.md) stay exactly as they are.

## Product vision

Nakhla Cyber (formerly Blazma Cyber) is a **private, local-first, bilingual (Arabic/English)
home-defence app for Windows 10/11**: a one-click checkup of the PC, file and link checks, and the
Windows security settings that matter, explained plainly. It drives mature engines (Microsoft
Defender, YARA-X, capa, DIE) through adapters instead of re-implementing them. No account, no
activation, no telemetry.

## Non-negotiable rules

1. **Never fabricate results.** Every value shown comes from a real function. When something can't
   be determined, show *unavailable* with the reason. Never show placeholder numbers.
2. **No fake buttons.** A control must work, or be visibly disabled/labeled as planned.
   Planned modules use `PlannedModule` (no action buttons).
3. **No hard-coded UI strings.** All text lives in `locales/en.json` + `locales/ar.json`.
   `npm run check:locales` and `tests/i18n.test.ts` enforce key and placeholder parity.
4. **RTL correctness.** Use CSS logical properties (`margin-inline-start`, `inset-inline-end`,
   `padding-inline`, `border-inline-start`…). Technical values (IP, hash, path, URL, command output)
   are wrapped in `<Ltr>` so they stay left-to-right inside Arabic text.
5. **No shell strings from input.** Subprocesses use `execFile` with argument arrays. PowerShell
   scripts are constants; user data reaches them only via `BLAZMA_ARG_*` environment variables
   (`runPowerShellJson(script, { args })`). Scripts must not contain `"` (tested).
6. **All external network access goes through `NetworkGate`** (`src/core/network-gate.ts`):
   blocked in Offline Mode, HTTPS only, no redirects, timeout, and logged to Network Activity
   (host + data category only). The renderer has no network access (CSP `connect-src 'self'`).
7. **Never log secrets.** Use `logger.*` (auto-redacts keys/tokens/passwords). Never log recovered
   passwords, API keys or file contents.
8. **Never execute analyzed files.** Static analysis reads bytes only.
9. **Least privilege.** The app runs unelevated. Elevation must be requested per-function with an
   explanation (only user today: Hayabusa live event-log scan via Start-Process -Verb RunAs after an in-app confirmation).
10. **Never weaken Windows security.** No disabling Defender, no firewall changes, no silent installs.
11. **The renderer is untrusted.** Every IPC argument is re-validated in `src/main/ipc.ts`.

## Architecture (summary — see docs/ARCHITECTURE.md)

```
Renderer (React, sandboxed, CSP)  ──window.blazma──▶  Preload (contextBridge, typed)
        ▲                                                   │ ipcRenderer.invoke
        │ progress events                                   ▼
Main process (Node) ── src/main/ipc.ts (validation, trusted-sender check, Result<T>)
   ├── services/file-analysis.ts   streaming hashes + static analysis (src/core/*)
   ├── services/system-info.ts     OS/CPU/RAM/disk/adapters (Node APIs)
   ├── services/windows-security.ts Defender/firewall/signature via fixed PowerShell scripts
   ├── services/powershell.ts      safe PowerShell runner (absolute path, -NoProfile, timeout)
   ├── services/settings|secrets|history|logger  local JSON state, DPAPI secrets, JSONL logs
   └── core/network-gate.ts         the only way out to the internet
```

`src/core/` is pure, platform-neutral TypeScript (validation, hashing ID, PE parser, entropy,
IOC extraction, detection model, i18n, redaction). It is the most heavily tested layer.

## Directory structure

```
locales/                 en.json, ar.json — ALL user-visible text
src/core/                pure logic (no Electron), unit-tested
src/shared/api.ts        typed IPC contract (BlazmaApi, Settings, result types)
src/main/                Electron main process + services
src/preload/             sandboxed bridge (bundled to a single CJS file)
src/renderer/            React UI: components/ (design system), pages/, nav.ts, styles/theme.css
tests/                   vitest unit tests
scripts/                 build-main, dev, check-locales, ui-smoke (E2E on real Electron)
docs/                    ARCHITECTURE, DEVELOPMENT, screenshots/
```

## Coding conventions

- TypeScript strict (`noUncheckedIndexedAccess` on). No `any` in core; minimal in UI glue.
- IPC handlers return `Result<T>` (`{ ok, data } | { ok:false, error }`). `error` is an i18n code
  under `errors.*` — add it to both locale files.
- Long operations: stream data, accept an `AbortSignal`, emit progress (`files:progress`), and
  expose cancel. Never read whole large files into memory (analysis window is 32 MB; hashing streams).
- Components: reuse `src/renderer/components/ui.tsx` (Card, Badge, Gauge, DataTable, FileDrop,
  Notice, EmptyState, ErrorState, Skeleton, Toggle, Tabs, Ltr). Don't invent one-off styles.
- Every module must degrade gracefully: missing engine / non-Windows / access denied → clear state.

## Localization

- Arabic is first-class, not a translation afterthought. Write both strings when adding a key.
- Arabic uses Latin digits (`ar-u-nu-latn`) for readability of technical values.
- Direction is set on `<html dir>` by `I18nProvider`; never set `dir` ad hoc except via `<Ltr>`.

## Security / privacy

See SECURITY.md and PRIVACY.md. Defaults: **online lookups allowed** (still only when the user starts one; Offline Mode is one switch away); history on;
API keys only via Electron `safeStorage` (DPAPI) — refuse to store if encryption is unavailable.

## Testing rules

- `npm run check` = typecheck + unit tests + locale parity. Must pass before committing.
- `node scripts/ui-smoke.mjs` runs the real app end-to-end off-screen (window never shown) with a
  temporary data folder and writes screenshots to the ignored `screenshots-tmp/`;
  `node scripts/ui-smoke.mjs --docs` refreshes the README images in `docs/screenshots/`.
- CI (`.github/workflows/ci.yml`) runs the checks on real Windows, including
  `tests/windows-integration.test.ts` (real PowerShell/Defender/Authenticode), the UI E2E and the installer build.
- Never commit the EICAR test string contiguously: assemble it at runtime from two halves
  (antivirus would otherwise flag the repository/app itself).
- Network tests use mocks/localhost only. Never test against random public targets.

## Dependency rules

- Check license, maintenance and security before adding anything; record it in
  THIRD-PARTY-NOTICES.md. Prefer the standard library for small functions.
- External engines are **separate executables**. YARA-X (BSD-3), capa (Apache-2.0) and Detect It Easy
  (MIT) are bundled in the Windows installer: fetched at BUILD time only by scripts/fetch-engines.mjs
  and verified against SHA-256 pinned in engines.lock.json (update the lock via the "Engines inventory"
  workflow). John/hashcat remain user-installed. The app never auto-downloads or auto-executes binaries.
- ReversingLabs YARA rules (MIT) are vendored in engines/rules/ (pinned commit, compiled and
  false-positive-checked with YARA-X); they install as a read-only "pack" (can be disabled, not deleted).

## What the app covers (2.0)

Checkup (with weekly schedule and report), Device Security Score + signs of tampering, Security
Center (Defender scans and quarantine), File Analyzer (static analysis, hash lookup and checksum
verification), YARA rules, browser extensions audit, startup apps, file integrity, Downloads watch,
link/domain and IP checks, email and QR checks, password leak check (k-anonymity), Wi-Fi, open
ports, network toolkit, read-only Windows forensics, reports, Privacy Center with Offline Mode,
verified in-app update. Tools outside home defence (password recovery, OSINT, traffic capture,
Nmap, event-log hunting, memory scan, cases, threat hunting, hash lab) were removed in 2.0.

- PowerShell children never inherit PSModulePath (pwsh's value breaks Windows PowerShell 5.1 modules).

## Important decisions

| Date | Decision | Why |
|------|----------|-----|
| 2026-09 | License: GPL-3.0-or-later | Sensitive security tool: modified redistributions must stay open source; no-warranty clause; compatible with the engines we bundle; qualifies for free OSS code signing |
| 2026-09 | Bundle YARA-X, capa, DIE + ReversingLabs rules; pin by GitHub asset SHA-256 | Everyday users shouldn't install engines; pinned hashes keep the supply chain verifiable |
| 2026-09 | capa/DIE findings are weak evidence (capa ≥4 risky groups = strong); RL family rules are definitive, RL PUA is strong | Capabilities and packers also appear in legitimate software |
| 2026-09 | Electron + React + TypeScript | Best RTL/Arabic rendering, rich UI, testable on any OS; hardened (sandbox, contextIsolation, CSP). Alternatives in docs/ARCHITECTURE.md |
| 2026-09 | Custom tiny i18n instead of i18next | ~60 lines, fully tested, no dependency |
| 2026-10 | Offline Mode default OFF (was ON until 1.1.6); settings saved by ≤1.1.6 move to online once (`schema` 2 in settings.json) | Owner decision: many checks need the Internet. Lookups still start only on a user action, go through NetworkGate and are logged |
| 2026-09 | PowerShell via `-Command` + env-var args | No `-EncodedCommand`/`-ExecutionPolicy Bypass` (both are classic attacker IOCs our own threat hunting should flag) |
| 2026-09 | Windows facts: single in-flight PowerShell, failures cached 5 min, dashboard never waits on PowerShell | Audit found a PowerShell process storm on slow/failed queries |
| 2026-09 | YARA-X via official `yr` CLI (user-installed) | Maintained successor by VirusTotal, BSD-3; CLI keeps a process boundary and needs no native Node addon |
| 2026-09 | YARA runs from the rules dir with relative `ns:file.yar` args | YARA-X uses `:` as namespace separator, which clashes with Windows drive letters |
| 2026-09 | Quarantine stores XOR-0xFF neutralized blobs, restore verifies SHA-256 | Prevents accidental execution/AV re-detection; guarantees byte-exact restore |
| 2026-09 | NetworkGate.run() also covers DNS and TLS | DNS queries and TLS handshakes disclose the queried indicator too; Offline Mode must block them |
| 2026-09 | Private/reserved IPs never go to external sources | Privacy; geolocating RFC1918 space is meaningless |
| 2026-09 | 401/403 = "invalid key" only when a key was sent | Avoids blaming the user's key for network/policy blocks |
| 2026-09 | Forensics scripts are query-only (tested against a deny-list of state-changing cmdlets) | Forensics must never alter the evidence |
| 2026-09 | Locale-independent sources: CIM/Get-* objects, SIDs (S-1-5-32-544), Test-Connection | ping.exe/tracert/group names are localized on Arabic Windows |
| 2026-09 | Port check / discovery need an explicit authorization checkbox; discovery limited to attached private /24 | Authorized-use only; prevents accidental scanning of others |
| 2026-09 | Recovery extracts the file's hash with John's own `*2john` tools (rar2john/zip2john next to john.exe) into a temp hash file, then runs the chosen engine on that — never the archive; hashcat gets `-m` from the hash prefix, else defer to John | John/hashcat can't read an archive directly; the earlier build passed the archive itself and always found nothing in 0.0s |
| 2026-09 | Recovered secrets reach the UI once, never logs/history | Secrets must not persist on disk |
| 2026-09 | Reports: every value HTML-escaped, no scripts, `default-src 'none'` CSP; PDF rendered in a hidden sandboxed window with JavaScript disabled | Evidence strings come from malware/untrusted sources; a report must never become an attack vector |
| 2026-09 | OSINT pivot links are re-derived in main from (type, value, id); the renderer never passes a URL to open | A compromised renderer must not be able to open arbitrary URLs/protocols via shell.openExternal |
| 2026-09 | Email OSINT queries only the domain's DNS; no mailbox probing (SMTP VRFY/RCPT) | Probing mail servers is intrusive and unreliable; privacy-first |
| 2026-09 | No in-app terminal: "Terminal" opens Windows Terminal / PowerShell in its own window (absolute path, clean env, unelevated) | A hosted terminal would need a native pty addon and would break the rule that the GUI never runs commands from user input |
| 2026-09 | Password leak check = HIBP k-anonymity range API only (5-char SHA-1 prefix, Add-Padding); no local strength "score", only concrete observations | The password must never leave the machine; a made-up score would be a fabricated result |
| 2026-09 | abuse.ch: one `abusech` key for 3 services (`REPUTATION_KEY` map); exact-hash listings weigh MalwareBazaar=malicious, ThreatFox ≥75 confidence=malicious else strong, URLhaus payload=strong; domains: active listing = red, historical = amber | Community-curated exact matches are strong evidence; historical abuse of a host is not proof it is dangerous now |
| 2026-09 | NetworkGate HTTP transport = Chromium net stack (in-memory session, credentials omitted); `redirect:'manual'` goes through `net.request` | Honours Windows proxy/PAC and certificate store like a browser; Electron's fetch cancels manual redirects |
| 2026-09 | Tamper checks are separate from the Device Security Score and never say "infected" | Ad-blockers, corporate proxies and debugging tools make similar changes; each finding shows its evidence and why it matters |
| 2026-09 | Extension "needs attention" = provenance (sideloaded/external/unsigned) or debugger; broad permissions alone = "broad access" | Ad-blockers and password managers legitimately need all-sites access; how an extension was installed is the stronger malware signal |
| 2026-09 | Portable mode = `portable.txt` marker next to the exe (added by scripts/make-portable.mjs to the zip), data in `Nakhla-data` (an upgraded copy keeps reading `Blazma-data`); userData redirected before the single-instance lock | One build for installer and zip; a portable copy never touches %APPDATA%; DPAPI-encrypted keys stay bound to the Windows account (stated in UI) |
| 2026-12 | Updates: the user presses Check, then Download and install; the setup .exe comes only from this repository's GitHub release (redirects only to GitHub hosts), its SHA-256 must equal the asset `digest` or SHA256SUMS.txt before it runs (NSIS `/S`); a mismatch deletes the file | No silent background updates; a file that cannot be verified never runs |
| 2026-09 | File/folder Defender scans use -DisableRemediation | The app reports; the user decides (quick/full follow Defender policy, stated in UI) |
| 2026-12 | Renamed to Nakhla Cyber 2.0: appId `com.blazmacyber.workbench`, the old data folder, quarantine files and scheduled task are kept/migrated so the update installs in place; env vars accept `NAKHLA_*` and the old `BLAZMA_*`. Look = Nakhla family ink and yellow (`#0B0B0C` / `#F5C518`, ink text on yellow), flat 1px lines, 2px/4px radii, no gradients, glows or motion; Readex Pro headings, IBM Plex Sans Arabic body | One family look; existing users keep their settings and data |
| 2026-09 | Developer credit = `APP_AUTHOR` ('mr-kateba', src/shared/api.ts): About, language picker, sidebar footer, installer copyright, package author, README. Commits are authored as `mr-kateba <132195893+mr-kateba@users.noreply.github.com>` | Owner's decision: the project is published under the owner's name |
| 2026-09 | No drive-encryption (BitLocker) check in the Device Security Score | Owner decision: prompting people to turn on BitLocker risks data loss when the recovery key isn't saved |
| 2026-09 | Wi-Fi reads numbers from the WLAN API (C# via Add-Type, source in BLAZMA_ARG_SRC) and saved profiles via `netsh wlan export profile` without `key=clear`; `<sharedKey>` is removed before parsing | Locale-independent; Wi-Fi passwords must never be read |
| 2026-09 | File integrity: "modified" = SHA-256 differs; same content + new time = "touched" (not a change); new content + old time = hiding pattern (red) | Timestamps are forgeable, hashes are not |
| 2026-09 | Smart search only pre-fills a tool; the user still starts every lookup | Pasting an indicator must never send it anywhere by itself |
| 2026-09 | Outlook .msg = own read-only CFB parser (src/core/cfb.ts) → MIME (src/core/msg.ts) → the unchanged email analysis; no transport headers = honest "can't verify" notice | No dependency for a small, well-specified format; one analysis path for .eml and .msg |
| 2026-09 | Encryption detection reads the container's own structures (RAR blocks, 7z index, OLE streams); when the file can't confirm either way it is `undetermined` (never a guessed yes/no) and the user may still continue | A signature alone says nothing about a password; the owner of a protected RAR must not be told it isn't protected |
| 2026-09 | QR decoding runs in the sandboxed renderer (jsQR, Apache-2.0, bundled); main only reads bytes with size/signature/pixel limits; Wi-Fi passwords and 2FA secrets are never returned; links are never opened | Untrusted image parsing stays out of the main process; a QR code must never act by itself |
| 2026-10 | Scheduled checkup = per-user Task Scheduler task (least privilege, interactive token) created via ScheduledTasks from XML passed in BLAZMA_ARG_XML; it only starts the app with `--scheduled-checkup`, which runs the normal read-only checkup (hidden window or the open instance) and notifies; installed/portable builds only | No background service or elevated helper; the user sees and removes the task in the app; our own persistence review recognises it exactly instead of flagging it |
