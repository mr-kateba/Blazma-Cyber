import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { legacyUserDataDir, PORTABLE_MARKER, portableDirFor } from '../src/main/services/paths';

describe('Portable mode', () => {
  it('is on only for a packaged copy with portable.txt next to the executable', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nakhla-portable-'));
    const exe = join(dir, 'Nakhla Cyber.exe');
    expect(portableDirFor(exe, true)).toBeNull();
    writeFileSync(join(dir, PORTABLE_MARKER), 'x');
    expect(portableDirFor(exe, true)).toBe(join(dir, 'Nakhla-data'));
    expect(portableDirFor(exe, false)).toBeNull(); // development runs never switch
  });
  it('a portable copy upgraded from Blazma Cyber keeps its Blazma-data folder', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nakhla-portable-'));
    writeFileSync(join(dir, PORTABLE_MARKER), 'x');
    mkdirSync(join(dir, 'Blazma-data'));
    expect(portableDirFor(join(dir, 'Nakhla Cyber.exe'), true)).toBe(join(dir, 'Blazma-data'));
  });
});

describe('Data folder after the rename', () => {
  const appData = 'C:\\Users\\u\\AppData\\Roaming';
  const current = join(appData, 'Nakhla Cyber');
  const legacy = join(appData, 'Blazma Cyber');
  it('keeps using %APPDATA%\\Blazma Cyber when it exists (settings, keys and Local State together)', () => {
    expect(legacyUserDataDir(appData, current, (p) => p === legacy)).toBe(legacy);
  });
  it('uses the new folder on a fresh install, or once it already holds settings', () => {
    expect(legacyUserDataDir(appData, current, () => false)).toBeNull();
    expect(legacyUserDataDir(appData, current, (p) => p === legacy || p === join(current, 'state', 'settings.json'))).toBeNull();
  });
});
