import { app } from 'electron';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** A file with this name next to Nakhla Cyber.exe turns on portable mode (the portable .zip ships it). */
export const PORTABLE_MARKER = 'portable.txt';

/** Data folder of installs made before the rename (Blazma Cyber). Kept in use when it exists. */
export const LEGACY_DATA_NAME = 'Blazma Cyber';

/** Where a portable copy keeps its data (next to the program), or null when this copy is not portable.
 *  A portable copy upgraded from Blazma Cyber keeps reading its Blazma-data folder. */
export function portableDirFor(execPath: string, packaged: boolean, exists: (p: string) => boolean = existsSync): string | null {
  if (!packaged) return null;
  const base = dirname(execPath);
  if (!exists(join(base, PORTABLE_MARKER))) return null;
  const legacy = join(base, 'Blazma-data');
  const current = join(base, 'Nakhla-data');
  return !exists(current) && exists(legacy) ? legacy : current;
}

/**
 * The installed app's data folder. Electron derives userData from productName (now "Nakhla Cyber");
 * when %APPDATA%\Blazma Cyber exists (an upgrade from 1.x) that folder stays in use as a whole —
 * settings, quarantine, API keys together with the Chromium "Local State" that decrypts them.
 * Returns null when the default location is right.
 */
export function legacyUserDataDir(appData: string, current: string, exists: (p: string) => boolean = existsSync): string | null {
  const legacy = join(appData, LEGACY_DATA_NAME);
  if (legacy.toLowerCase() === current.toLowerCase()) return null;
  return exists(legacy) && !exists(join(current, 'state', 'settings.json')) ? legacy : null;
}

let portable: string | null | undefined;

/** Portable data folder if active and writable; a read-only medium falls back to the normal location. */
export function portableDataDir(): string | null {
  if (portable !== undefined) return portable;
  const dir = portableDirFor(process.execPath, app.isPackaged);
  try {
    if (dir) mkdirSync(dir, { recursive: true });
    portable = dir;
  } catch {
    portable = null;
  }
  return portable;
}

/** Development/test override of the data folder (NAKHLA_DATA_DIR; the old BLAZMA_DATA_DIR still works). */
export function dataDirOverride(): string | undefined {
  return process.env.NAKHLA_DATA_DIR || process.env.BLAZMA_DATA_DIR || undefined;
}

/** All app data lives under one local directory. Nothing is stored in the cloud. */
export function dataDir(): string {
  return dataDirOverride() || portableDataDir() || app.getPath('userData');
}

export function subDir(name: 'logs' | 'temp' | 'state' | 'secrets' | 'quarantine' | 'yara' | 'cases' | 'reports' | 'captures'): string {
  const dir = join(dataDir(), name);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}
