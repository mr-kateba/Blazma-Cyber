import { describe, expect, it, vi } from 'vitest';
import { NetworkGate, type NetworkActivityEntry } from '../src/core/network-gate';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareSemver, newestRelease, parseSemver, pickInstaller, sha256FromSums } from '../src/core/version';
import { checkForUpdates, installVerified, lastReleaseUrl, pendingInstaller } from '../src/main/services/updates';

const v = (s: string) => parseSemver(s)!;
const RELEASES = [
  { tag_name: 'v0.2.0-beta.1', name: 'Beta 2', draft: false, prerelease: true, published_at: '2026-10-01T00:00:00Z', html_url: 'https://evil.example/' },
  { tag_name: 'v0.1.0-beta.1', name: 'Beta 1', draft: false, prerelease: true, published_at: '2026-09-27T08:12:00Z' },
  { tag_name: 'v9.9.9', draft: true },
  { tag_name: 'nightly-2026', draft: false },
];

describe('Version comparison', () => {
  it('follows SemVer precedence', () => {
    const order = ['0.1.0-alpha', '0.1.0-alpha.1', '0.1.0-beta', '0.1.0-beta.2', '0.1.0-beta.11', '0.1.0-rc.1', '0.1.0', '0.1.1', '0.2.0', '1.0.0'];
    for (let i = 1; i < order.length; i++) expect(compareSemver(v(order[i]!), v(order[i - 1]!)), order[i]).toBeGreaterThan(0);
    expect(compareSemver(v('v1.2.3'), v('1.2.3'))).toBe(0);
    expect(parseSemver('1.2')).toBeNull();
    expect(parseSemver('1.2.3; rm -rf')).toBeNull();
  });

  it('picks the newest real release; drafts and non-version tags are ignored; the URL is built, never taken from the answer', () => {
    expect(newestRelease(RELEASES, 'mr-kateba/Blazma-Cyber')).toEqual({
      tag: 'v0.2.0-beta.1', name: 'Beta 2', url: 'https://github.com/mr-kateba/Blazma-Cyber/releases/tag/v0.2.0-beta.1', publishedAt: '2026-10-01T00:00:00Z', prerelease: true,
    });
    expect(newestRelease({ message: 'Not Found' }, 'x/y')).toBeNull();
  });
});

describe('Manual update check', () => {
  const gate = (fetchImpl: (u: string) => Promise<Response>, offline = false) => {
    const log: NetworkActivityEntry[] = [];
    return { g: new NetworkGate(() => offline, (e) => log.push(e), fetchImpl), log };
  };

  it('compares the running version with the newest release through NetworkGate', async () => {
    const f = vi.fn(async (_u: string) => new Response(JSON.stringify(RELEASES), { status: 200 }));
    const { g, log } = gate(f);
    const r = await checkForUpdates(g, '0.1.0');
    expect(f.mock.calls[0]![0]).toBe('https://api.github.com/repos/mr-kateba/Blazma-Cyber/releases?per_page=20');
    expect(r).toMatchObject({ current: '0.1.0', newer: true, latest: { tag: 'v0.2.0-beta.1' } });
    expect(lastReleaseUrl()).toBe('https://github.com/mr-kateba/Blazma-Cyber/releases/tag/v0.2.0-beta.1');
    expect(log[0]).toMatchObject({ host: 'api.github.com', dataKind: 'privacy.data.none', outcome: 'allowed' });
    expect((await checkForUpdates(gate(f).g, '0.2.0')).newer).toBe(false); // the final 0.2.0 is newer than its beta
  });

  it('Offline Mode blocks it; errors are honest', async () => {
    const f = vi.fn(async () => new Response('[]'));
    await expect(checkForUpdates(gate(f, true).g, '0.1.0')).rejects.toMatchObject({ code: 'offline_mode' });
    expect(f).not.toHaveBeenCalled();
    await expect(checkForUpdates(gate(async () => new Response('', { status: 403 })).g, '0.1.0')).rejects.toMatchObject({ code: 'rate_limited' });
    await expect(checkForUpdates(gate(async () => new Response('<html>', { status: 200 })).g, '0.1.0')).rejects.toMatchObject({ code: 'invalid_response' });
    expect(await checkForUpdates(gate(async () => new Response('[]')).g, '0.1.0')).toMatchObject({ latest: null, newer: false });
  });
});

const H = (s: string) => createHash('sha256').update(s).digest('hex');
const DL = 'https://github.com/mr-kateba/Blazma-Cyber/releases/download/v2.0.1/';
const asset = (name: string, extra: Record<string, unknown> = {}) => ({ name, browser_download_url: DL + name, size: 10, ...extra });

describe('Verified update', () => {
  it('picks the Nakhla installer, falls back to the old Blazma name, refuses foreign URLs', () => {
    const nakhla = pickInstaller([asset('Nakhla-Cyber-2.0.1-x64-setup.exe', { digest: 'sha256:' + 'A'.repeat(64) }), asset('SHA256SUMS.txt'), asset('Nakhla-Cyber-2.0.1-x64-setup.exe.blockmap')], 'v2.0.1', 'mr-kateba');
    expect(nakhla).toMatchObject({ name: 'Nakhla-Cyber-2.0.1-x64-setup.exe', sha256: 'a'.repeat(64), sumsUrl: DL + 'SHA256SUMS.txt' });
    expect(pickInstaller([asset('Blazma-Cyber-2.0.1-x64-setup.exe')], '2.0.1', 'mr-kateba')).toMatchObject({ name: 'Blazma-Cyber-2.0.1-x64-setup.exe', sha256: null, sumsUrl: null });
    expect(pickInstaller([asset('Nakhla-Cyber-2.0.0-x64-setup.exe')], '2.0.1', 'mr-kateba')).toBeNull(); // other version
    expect(pickInstaller([{ name: 'Nakhla-Cyber-2.0.1-x64-setup.exe', browser_download_url: 'https://evil.example/x.exe' }], '2.0.1', 'mr-kateba')).toBeNull();
    expect(pickInstaller([{ name: 'Nakhla-Cyber-2.0.1-x64-setup.exe', browser_download_url: 'https://github.com/someone/x/releases/download/v2.0.1/a.exe' }], '2.0.1', 'mr-kateba')).toBeNull();
  });

  it('reads SHA256SUMS lines (text and binary mode), exact names only', () => {
    const sums = `${'b'.repeat(64)}  Nakhla-Cyber-2.0.1-x64-setup.exe.blockmap\r\n${'C'.repeat(64)} *Nakhla-Cyber-2.0.1-x64-setup.exe\n`;
    expect(sha256FromSums(sums, 'Nakhla-Cyber-2.0.1-x64-setup.exe')).toBe('c'.repeat(64));
    expect(sha256FromSums(sums, 'Other.exe')).toBeNull();
    expect(sha256FromSums('garbage', 'Nakhla-Cyber-2.0.1-x64-setup.exe')).toBeNull();
  });

  const gate = (fetchImpl: (u: string) => Promise<Response>, offline = false) => new NetworkGate(() => offline, () => {}, fetchImpl);
  const deps = (body: string) => {
    const tempDir = mkdtempSync(join(tmpdir(), 'nc-upd-'));
    const launch = vi.fn();
    return { tempDir, launch, download: vi.fn(async (_u: string, dest: string) => (writeFileSync(dest, body), H(body))) };
  };

  it('runs the installer only when its hash matches; a mismatch deletes it and never runs it', async () => {
    const inst = pickInstaller([asset('Nakhla-Cyber-2.0.1-x64-setup.exe', { digest: 'sha256:' + H('good') })], '2.0.1', 'mr-kateba')!;
    const ok = deps('good');
    await installVerified(gate(async () => new Response('')), inst, ok, () => {});
    expect(ok.launch).toHaveBeenCalledWith(join(ok.tempDir, inst.name));
    const bad = deps('tampered');
    await expect(installVerified(gate(async () => new Response('')), inst, bad, () => {})).rejects.toMatchObject({ code: 'update_hash_mismatch' });
    expect(bad.launch).not.toHaveBeenCalled();
    expect(existsSync(join(bad.tempDir, inst.name))).toBe(false);
  });

  it('falls back to SHA256SUMS.txt, refuses without any hash, and Offline Mode blocks the download', async () => {
    const inst = pickInstaller([asset('Nakhla-Cyber-2.0.1-x64-setup.exe'), asset('SHA256SUMS.txt')], '2.0.1', 'mr-kateba')!;
    const d = deps('good');
    const f = vi.fn(async () => new Response(`${H('good')}  Nakhla-Cyber-2.0.1-x64-setup.exe\n`));
    await installVerified(gate(f), inst, d, () => {});
    expect(d.launch).toHaveBeenCalled();
    const none = deps('good');
    await expect(installVerified(gate(f), { ...inst, sumsUrl: null }, none, () => {})).rejects.toMatchObject({ code: 'update_unverified' });
    expect(none.download).not.toHaveBeenCalled();
    const off = deps('good');
    await expect(installVerified(gate(f, true), { ...inst, sha256: H('good') }, off, () => {})).rejects.toMatchObject({ code: 'offline_mode' });
    expect(off.download).not.toHaveBeenCalled();
  });

  it('a redirect to a non-GitHub host is refused', async () => {
    const inst = pickInstaller([asset('Nakhla-Cyber-2.0.1-x64-setup.exe'), asset('SHA256SUMS.txt')], '2.0.1', 'mr-kateba')!;
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/sums' } }));
    await expect(installVerified(gate(f), inst, deps('x'), () => {})).rejects.toMatchObject({ code: 'update_unverified' });
  });

  it('the check exposes the installer only when the release is newer', async () => {
    const rel = [{ tag_name: 'v2.0.1', draft: false, prerelease: false, assets: [asset('Nakhla-Cyber-2.0.1-x64-setup.exe', { digest: 'sha256:' + H('x') })] }];
    const g = gate(async () => new Response(JSON.stringify(rel)));
    expect(await checkForUpdates(g, '2.0.0')).toMatchObject({ newer: true, installable: true });
    expect(pendingInstaller()?.name).toBe('Nakhla-Cyber-2.0.1-x64-setup.exe');
    expect(await checkForUpdates(g, '2.0.1')).toMatchObject({ newer: false, installable: false });
    expect(pendingInstaller()).toBeNull();
  });
});
