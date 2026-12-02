<p align="center">
  <img src="branding/logo.svg" width="96" alt="Nakhla Cyber">
</p>

<h1 align="center">Nakhla Cyber</h1>

<p align="center">
  Private home security for Windows 10/11 — Arabic and English.<br>
  Formerly <b>Blazma Cyber</b>. · <a href="README.ar.md">العربية</a>
</p>

<p align="center">
  <a href="https://github.com/mr-kateba/Blazma-Cyber/releases/latest"><b>Download</b></a> ·
  <a href="https://github.com/mr-kateba/blazma-launcher-releases/releases/latest">Nakhla launcher</a> ·
  <a href="PRIVACY.md">Privacy</a> · <a href="SECURITY.md">Security</a>
</p>

![Checkup](docs/screenshots/checkup-ar.png)

## What it does
- **Full checkup** in one click: device security, signs of tampering, startup programs, browser
  extensions, Wi-Fi, open ports and watched folders — with a printable report and an optional weekly run.
- **Device Security Score**: Defender, firewall, updates, SmartScreen and more, each explained with how to fix it.
- **File Analyzer**: static analysis that never runs the file (type, signature, PE details, YARA,
  capa, DIE), hash lookup and checksum verification. **Downloads watch** checks new downloads.
- **Security Center**: Microsoft Defender scans, threat history and quarantine.
- **Check a link, an email, a QR code or an IP**, and **was my password leaked?** (only 5 characters of its hash leave the PC).
- **Wi-Fi, open ports, network toolkit, read-only Windows forensics, file integrity, reports.**
- **Privacy Center**: Offline Mode blocks every outside request; every request is listed.
- **Updates** from Settings: the installer runs only after its SHA-256 matches the one published on GitHub.

No account, no activation, no telemetry. Simple mode by default; expert mode shows every tool.

| | |
|---|---|
| ![Language](docs/screenshots/language-picker.png) | ![File Analyzer](docs/screenshots/file-analyzer-ar.png) |
| ![Link check](docs/screenshots/link-check-en.png) | ![Light theme](docs/screenshots/password-check-light-en.png) |

## Install
Download `Nakhla-Cyber-<version>-x64-setup.exe` from the
[latest release](https://github.com/mr-kateba/Blazma-Cyber/releases/latest), or install it from the
[Nakhla launcher](https://github.com/mr-kateba/blazma-launcher-releases/releases/latest). Per-user
install, no administrator rights. An existing Blazma Cyber install is upgraded in place and keeps
its settings, keys, quarantine and scheduled checkup.

## Build from source
```bash
npm ci
npm run check      # typecheck + unit tests + locale parity
npm run dist:win   # NSIS installer in release/
```
More in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Privacy
Everything runs on your PC. Online lookups happen only when you start one, and Offline Mode blocks
them all. Details in [PRIVACY.md](PRIVACY.md).

## License
GPL-3.0-or-later © mr-kateba. Bundled engines and fonts keep their own licenses
([THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).
