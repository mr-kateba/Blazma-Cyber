// Downloads the verified update installer and runs it. Electron-only (net + app), so it lives apart
// from services/updates.ts. The download streams to the app's temp folder while its SHA-256 is
// computed; redirects are followed only to GitHub's release hosts. The installer runs only when the
// hash equals the one GitHub published; otherwise the file is deleted.

import { app, net } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import type { NetworkGate } from '../../core/network-gate';
import type { InstallerAsset } from '../../core/version';
import type { UpdateProgress } from '../../shared/api';
import { subDir } from './paths';
import { installVerified, isGithubHost, UpdateError } from './updates';

const MAX_INSTALLER = 600 * 1024 * 1024;

function download(url: string, dest: string, onProgress: (done: number, total: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const out = createWriteStream(dest, { mode: 0o600 });
    let settled = false;
    const fail = (code: string) => {
      if (settled) return;
      settled = true;
      out.destroy();
      reject(new UpdateError(code));
    };
    const req = net.request({ url, redirect: 'manual', useSessionCookies: false, cache: 'no-store' });
    req.setHeader('user-agent', 'Nakhla-Cyber');
    // A disk error (full disk, file locked by antivirus) must fail the update, not crash the app.
    out.on('error', () => {
      req.abort();
      fail('update_download_failed');
    });
    req.on('redirect', (_status, _method, location) => {
      try {
        const u = new URL(location);
        if (u.protocol === 'https:' && isGithubHost(u.host)) return req.followRedirect();
      } catch {
        /* fall through */
      }
      req.abort();
      fail('update_download_failed');
    });
    req.on('response', (res) => {
      if (res.statusCode !== 200) return fail('update_download_failed');
      const total = Number(res.headers['content-length'] ?? 0) || 0;
      let done = 0;
      res.on('data', (c: Buffer) => {
        done += c.length;
        if (done > MAX_INSTALLER) {
          req.abort();
          return fail('update_download_failed');
        }
        hash.update(c);
        out.write(c);
        onProgress(done, total);
      });
      res.on('end', () => {
        // A connection cut mid-file must not look like a finished download.
        if (total && done !== total) return fail('update_download_failed');
        out.end(() => {
          if (settled) return;
          settled = true;
          resolve(hash.digest('hex'));
        });
      });
      res.on('aborted', () => fail('update_download_failed'));
      res.on('error', () => fail('update_download_failed'));
    });
    req.on('error', () => fail('update_download_failed'));
    req.end();
  });
}

/** Downloads `inst`, verifies it, starts the silent installer (NSIS /S) and quits the app. */
export async function downloadAndInstall(gate: NetworkGate, inst: InstallerAsset, onProgress: (p: UpdateProgress) => void): Promise<void> {
  if (process.platform !== 'win32') throw new UpdateError('unsupported_platform');
  await installVerified(gate, inst, {
    tempDir: subDir('temp'),
    download,
    launch: (path) => {
      const child = spawn(path, ['/S', '--force-run'], { detached: true, stdio: 'ignore', windowsHide: true });
      child.unref();
      setTimeout(() => app.quit(), 800);
    },
  }, onProgress);
}
