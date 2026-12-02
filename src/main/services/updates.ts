// Updates, only when the user asks (Settings → Check for updates), always through NetworkGate
// (blocked in Offline Mode, logged). Reads the public release list of this project's repository.
// "Download and install" fetches the release's setup .exe, checks its SHA-256 against the digest
// GitHub publishes for the asset (or the release's SHA256SUMS.txt) and only then runs it silently.
// A file whose hash cannot be confirmed is deleted and never run.

import { rmSync } from 'node:fs';
import { join } from 'node:path';
import type { NetworkGate } from '../../core/network-gate';
import { compareSemver, newestRelease, parseSemver, sha256FromSums, type InstallerAsset } from '../../core/version';
import type { UpdateCheck, UpdateProgress } from '../../shared/api';

/** The repository keeps its old name; a redirect from a renamed one is followed (GitHub hosts only). */
export const UPDATE_REPO = 'mr-kateba/Blazma-Cyber';
const UA = { 'user-agent': 'Nakhla-Cyber' };

export class UpdateError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

let lastUrl: string | null = null;
let lastInstaller: InstallerAsset | null = null;

export function isGithubHost(host: string): boolean {
  return host === 'github.com' || host === 'api.github.com' || host === 'objects.githubusercontent.com' || host === 'release-assets.githubusercontent.com';
}

/** GET through the gate, following up to 3 redirects to GitHub hosts (each hop gated and logged). */
async function gatedGet(gate: NetworkGate, url: string, service: string, headers: Record<string, string>): Promise<Response> {
  let next = url;
  for (let hop = 0; hop < 4; hop++) {
    let res: Response;
    try {
      res = await gate.request({ module: 'settings', service, url: next, dataKind: 'privacy.data.none', init: { headers: { ...UA, ...headers } }, timeoutMs: 15_000, redirect: 'manual' });
    } catch (e) {
      if ((e as { code?: string }).code === 'offline_mode') throw e;
      throw new UpdateError((e as Error).name === 'AbortError' ? 'timeout' : 'network_error');
    }
    if (res.status < 300 || res.status >= 400) return res;
    const loc = res.headers.get('location');
    if (!loc) throw new UpdateError('api_error');
    const target = new URL(loc, next);
    if (target.protocol !== 'https:' || !isGithubHost(target.host)) throw new UpdateError('api_error');
    next = target.toString();
  }
  throw new UpdateError('api_error');
}

export async function checkForUpdates(gate: NetworkGate, current: string): Promise<UpdateCheck> {
  const res = await gatedGet(gate, `https://api.github.com/repos/${UPDATE_REPO}/releases?per_page=20`, 'github-releases', { accept: 'application/vnd.github+json' });
  if (res.status === 403 || res.status === 429) throw new UpdateError('rate_limited');
  if (!res.ok) throw new UpdateError('api_error');
  let json: unknown;
  try {
    json = JSON.parse((await res.text()).slice(0, 4 * 1024 * 1024));
  } catch {
    throw new UpdateError('invalid_response');
  }
  const latest = newestRelease(json, UPDATE_REPO);
  const cur = parseSemver(current);
  const lat = latest ? parseSemver(latest.tag) : null;
  const newer = !!(cur && lat && compareSemver(lat, cur) > 0);
  lastUrl = latest?.url ?? null;
  lastInstaller = newer ? (latest?.installer ?? null) : null;
  return { current, latest, newer, installable: !!lastInstaller, checkedAt: new Date().toISOString() };
}

/** The release page found by the last check (never a URL from the renderer). */
export function lastReleaseUrl(): string | null {
  return lastUrl;
}

/** The installer found by the last check, when it is newer than this version. */
export function pendingInstaller(): InstallerAsset | null {
  return lastInstaller;
}

/** The SHA-256 the downloaded installer must have: the asset digest, else SHA256SUMS.txt. */
export async function expectedSha256(gate: NetworkGate, inst: InstallerAsset): Promise<string> {
  if (inst.sha256) return inst.sha256;
  if (!inst.sumsUrl) throw new UpdateError('update_unverified');
  let res: Response;
  try {
    res = await gatedGet(gate, inst.sumsUrl, 'github-release-sums', {});
  } catch (e) {
    if ((e as { code?: string }).code === 'offline_mode') throw e;
    throw new UpdateError('update_unverified');
  }
  if (!res.ok) throw new UpdateError('update_unverified');
  const hash = sha256FromSums((await res.text()).slice(0, 64 * 1024), inst.name);
  if (!hash) throw new UpdateError('update_unverified');
  return hash;
}

export interface InstallDeps {
  tempDir: string;
  /** Streams `url` to `dest` (GitHub hosts only) and resolves with the file's SHA-256 (hex). */
  download(url: string, dest: string, onProgress: (done: number, total: number) => void): Promise<string>;
  /** Starts the verified installer; never called for a file whose hash did not match. */
  launch(path: string): void;
}

/** Download → verify → launch. The installer is deleted, never run, when its hash differs. */
export async function installVerified(gate: NetworkGate, inst: InstallerAsset, deps: InstallDeps, onProgress: (p: UpdateProgress) => void): Promise<void> {
  const expected = await expectedSha256(gate, inst);
  if (!/^[A-Za-z0-9._-]+\.exe$/.test(inst.name)) throw new UpdateError('update_unverified');
  const dest = join(deps.tempDir, inst.name);
  rmSync(dest, { force: true });
  let actual: string;
  try {
    actual = await gate.run({ module: 'settings', service: 'github-release-download', host: new URL(inst.url).host, dataKind: 'privacy.data.none' }, () =>
      deps.download(inst.url, dest, (done, total) => onProgress({ phase: 'download', done, total: total || inst.size })),
    );
  } catch (e) {
    rmSync(dest, { force: true });
    if ((e as { code?: string }).code === 'offline_mode' || e instanceof UpdateError) throw e;
    throw new UpdateError('update_download_failed');
  }
  onProgress({ phase: 'verify', done: 1, total: 1 });
  if (actual.toLowerCase() !== expected) {
    rmSync(dest, { force: true });
    throw new UpdateError('update_hash_mismatch');
  }
  onProgress({ phase: 'launch', done: 1, total: 1 });
  deps.launch(dest);
}
