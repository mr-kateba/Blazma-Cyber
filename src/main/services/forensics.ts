// Read-only local forensics.
//
// Windows: fixed PowerShell scripts that only QUERY (Get-*, CIM, registry reads). Nothing here
// modifies the system. Parameters (path lists) arrive via BLAZMA_ARG_* env vars.
//
// Access denied is expected for some data as a standard user; modules degrade and say so.

import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type {
  ConnectionRow, DriverRow, ForensicsResult, ProcessRow, ServiceRow, SignatureRow, SoftwareRow, StartupRow, TaskRow, UserRow,
} from '../../shared/api';
import { isUnquotedServicePath, parseServiceBinary } from '../../core/netparse';
import { runPowerShellJson } from './powershell';
import { subDir } from './paths';

export class ForensicsError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const isWin = () => process.platform === 'win32';
const now = () => new Date().toISOString();

/** Wraps any script so it also reports whether the session is elevated. */
const ELEVATED = "$e = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator);";
const wrap = (body: string) => `${ELEVATED}\n$rows = @(\n${body}\n)\n@{ elevated = $e; rows = $rows } | ConvertTo-Json -Depth 5 -Compress`;
const iso = (expr: string) => `if (${expr}) { ([datetime]${expr}).ToString('o') } else { $null }`;

export const SCRIPTS = {
  processes: wrap(`
$users = @{}
try { Get-Process -IncludeUserName -ErrorAction Stop | ForEach-Object { $users[[int]$_.Id] = [string]$_.UserName } } catch { }
Get-CimInstance -ClassName Win32_Process -ErrorAction Stop | ForEach-Object {
  @{
    pid = [int]$_.ProcessId
    ppid = [int]$_.ParentProcessId
    name = [string]$_.Name
    path = [string]$_.ExecutablePath
    cmd = [string]$_.CommandLine
    user = $users[[int]$_.ProcessId]
    started = ${iso('$_.CreationDate')}
  }
}`),
  connections: wrap(`
$names = @{}
Get-Process -ErrorAction SilentlyContinue | ForEach-Object { $names[[int]$_.Id] = [string]$_.ProcessName }
Get-NetTCPConnection -ErrorAction Stop | ForEach-Object {
  @{ p = 'TCP'; la = [string]$_.LocalAddress; lp = [int]$_.LocalPort; ra = [string]$_.RemoteAddress; rp = [int]$_.RemotePort; st = [string]$_.State; pid = [int]$_.OwningProcess; pn = $names[[int]$_.OwningProcess] }
}
Get-NetUDPEndpoint -ErrorAction SilentlyContinue | ForEach-Object {
  @{ p = 'UDP'; la = [string]$_.LocalAddress; lp = [int]$_.LocalPort; ra = $null; rp = $null; st = $null; pid = [int]$_.OwningProcess; pn = $names[[int]$_.OwningProcess] }
}`),
  services: wrap(`
Get-CimInstance -ClassName Win32_Service -ErrorAction Stop | ForEach-Object {
  @{ name = [string]$_.Name; display = [string]$_.DisplayName; state = [string]$_.State; mode = [string]$_.StartMode; path = [string]$_.PathName; account = [string]$_.StartName; pid = [int]$_.ProcessId; desc = [string]$_.Description }
}`),
  drivers: wrap(`
Get-CimInstance -ClassName Win32_SystemDriver -ErrorAction Stop | ForEach-Object {
  @{ name = [string]$_.Name; display = [string]$_.DisplayName; state = [string]$_.State; mode = [string]$_.StartMode; path = [string]$_.PathName }
}`),
  startup: wrap(`
Get-CimInstance -ClassName Win32_StartupCommand -ErrorAction Stop | ForEach-Object {
  @{ name = [string]$_.Name; command = [string]$_.Command; location = [string]$_.Location; user = [string]$_.User }
}`),
  tasks: wrap(`
Get-ScheduledTask -ErrorAction Stop | ForEach-Object {
  $acts = @($_.Actions | ForEach-Object { if ($_.Execute) { ([string]$_.Execute + ' ' + [string]$_.Arguments).Trim() } elseif ($_.ClassId) { 'COM ' + [string]$_.ClassId } })
  @{ name = [string]$_.TaskName; path = [string]$_.TaskPath; state = [string]$_.State; author = [string]$_.Author; actions = $acts }
}`),
  users: wrap(`
$admins = @()
try { $admins = @(Get-LocalGroupMember -SID 'S-1-5-32-544' -ErrorAction Stop | ForEach-Object { ([string]$_.Name).Split('\\')[-1] }) } catch { }
Get-LocalUser -ErrorAction Stop | ForEach-Object {
  @{ name = [string]$_.Name; enabled = [bool]$_.Enabled; last = ${iso('$_.LastLogon')}; desc = [string]$_.Description; admin = ($admins -contains [string]$_.Name) }
}`),
  software: wrap(`
$keys = @(
  @{ p = 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'; s = 'machine' },
  @{ p = 'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'; s = 'machine' },
  @{ p = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'; s = 'user' }
)
foreach ($k in $keys) {
  Get-ItemProperty -Path $k.p -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and -not $_.SystemComponent } | ForEach-Object {
    @{ name = [string]$_.DisplayName; version = [string]$_.DisplayVersion; publisher = [string]$_.Publisher; date = [string]$_.InstallDate; scope = $k.s }
  }
}`),
  // Batch Authenticode check: paths come from a temp file (one per line), never the script text.
  signatures: wrap(`
Get-Content -LiteralPath $env:BLAZMA_ARG_LIST -Encoding UTF8 -ErrorAction Stop | Where-Object { $_ } | ForEach-Object {
  $p = [string]$_
  try {
    $s = Get-AuthenticodeSignature -LiteralPath $p -ErrorAction Stop
    $c = $s.SignerCertificate
    @{ path = $p; status = [string]$s.Status; subject = if ($c) { [string]$c.Subject } else { $null } }
  } catch { @{ path = $p; status = 'UnknownError'; subject = $null } }
}`),
};

interface Wrapped<T> {
  elevated: boolean;
  rows: T[] | T | null;
}

async function runScript<T>(script: string, args?: Record<string, string>, timeoutMs = 60_000): Promise<{ rows: T[]; elevated: boolean }> {
  if (!isWin()) throw new ForensicsError('unsupported_platform');
  const r = await runPowerShellJson<Wrapped<T>>(script, { args, timeoutMs });
  if (!r.ok) {
    if (r.error === 'powershell_failed' && /access.+denied|UnauthorizedAccess|privilege/i.test(r.detail ?? '')) throw new ForensicsError('access_denied');
    throw new ForensicsError(r.error);
  }
  const rows = r.data.rows == null ? [] : Array.isArray(r.data.rows) ? r.data.rows : [r.data.rows];
  return { rows, elevated: !!r.data.elevated };
}

const s = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function result<T>(rows: T[], source: ForensicsResult<T>['source'], elevated: boolean | null, partial?: string): ForensicsResult<T> {
  return { rows, collectedAt: now(), source, elevated, ...(partial ? { partial } : {}) };
}

// ---------------------------------------------------------------- public API

export async function processes(): Promise<ForensicsResult<ProcessRow>> {
  const r = await runScript<Record<string, unknown>>(SCRIPTS.processes);
  const rows = r.rows.map((x) => ({
    pid: n(x.pid) ?? 0,
    ppid: n(x.ppid),
    name: s(x.name) ?? '?',
    path: s(x.path),
    commandLine: s(x.cmd),
    user: s(x.user),
    started: s(x.started),
  }));
  const noPath = rows.filter((x) => !x.path).length;
  return result(rows.sort((a, b) => a.pid - b.pid), 'powershell', r.elevated, !r.elevated && noPath > 0 ? 'forensics.needsAdminFull' : undefined);
}

export async function connections(): Promise<ForensicsResult<ConnectionRow>> {
  const r = await runScript<Record<string, unknown>>(SCRIPTS.connections);
  const rows: ConnectionRow[] = r.rows.map((x) => ({
    protocol: x.p === 'UDP' ? 'UDP' : 'TCP',
    localAddress: s(x.la) ?? '',
    localPort: n(x.lp) ?? 0,
    remoteAddress: s(x.ra),
    remotePort: n(x.rp),
    state: s(x.st),
    pid: n(x.pid),
    process: s(x.pn),
  }));
  return result(rows, 'powershell', r.elevated);
}

export async function services(): Promise<ForensicsResult<ServiceRow>> {
  const r = await runScript<Record<string, unknown>>(SCRIPTS.services);
  const root = process.env.SystemRoot || 'C:\\Windows';
  return result(
    r.rows.map((x) => ({
      name: s(x.name) ?? '?',
      displayName: s(x.display),
      state: s(x.state),
      startMode: s(x.mode),
      commandLine: s(x.path),
      binaryPath: parseServiceBinary(s(x.path), root),
      account: s(x.account),
      pid: n(x.pid) || null,
      description: s(x.desc),
      unquotedPath: isUnquotedServicePath(s(x.path)),
    })),
    'powershell',
    r.elevated,
  );
}

export async function drivers(): Promise<ForensicsResult<DriverRow>> {
  const r = await runScript<Record<string, unknown>>(SCRIPTS.drivers);
  const root = process.env.SystemRoot || 'C:\\Windows';
  return result(
    r.rows.map((x) => ({ name: s(x.name) ?? '?', displayName: s(x.display), state: s(x.state), startMode: s(x.mode), path: parseServiceBinary(s(x.path), root) })),
    'powershell',
    r.elevated,
  );
}

export async function startup(): Promise<ForensicsResult<StartupRow>> {
  const r = await runScript<Record<string, unknown>>(SCRIPTS.startup);
  return result(r.rows.map((x) => ({ name: s(x.name) ?? '?', command: s(x.command) ?? '', location: s(x.location) ?? '', user: s(x.user) })), 'powershell', r.elevated);
}

export async function tasks(): Promise<ForensicsResult<TaskRow>> {
  const r = await runScript<Record<string, unknown>>(SCRIPTS.tasks, undefined, 120_000);
  return result(
    r.rows.map((x) => {
      const path = s(x.path) ?? '\\';
      return {
        name: s(x.name) ?? '?',
        path,
        state: s(x.state),
        author: s(x.author),
        actions: Array.isArray(x.actions) ? x.actions.map(String).filter(Boolean) : typeof x.actions === 'string' ? [x.actions] : [],
        microsoft: /^\\Microsoft\\/i.test(path),
      };
    }),
    'powershell',
    r.elevated,
  );
}

export async function users(): Promise<ForensicsResult<UserRow>> {
  const r = await runScript<Record<string, unknown>>(SCRIPTS.users);
  return result(r.rows.map((x) => ({ name: s(x.name) ?? '?', enabled: typeof x.enabled === 'boolean' ? x.enabled : null, lastLogon: s(x.last), description: s(x.desc), admin: x.admin === true })), 'powershell', r.elevated);
}

export async function software(): Promise<ForensicsResult<SoftwareRow>> {
  const r = await runScript<Record<string, unknown>>(SCRIPTS.software);
  const seen = new Set<string>();
  const rows: SoftwareRow[] = [];
  for (const x of r.rows) {
    const key = `${s(x.name)}|${s(x.version)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const d = s(x.date);
    rows.push({
      name: s(x.name) ?? '?',
      version: s(x.version),
      publisher: s(x.publisher),
      installDate: d && /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d,
      scope: x.scope === 'user' ? 'user' : 'machine',
    });
  }
  return result(rows.sort((a, b) => a.name.localeCompare(b.name)), 'powershell', r.elevated);
}

/** Verifies Authenticode for many paths in one PowerShell run (paths passed via a temp file). */
export async function signatures(paths: unknown): Promise<SignatureRow[]> {
  if (!Array.isArray(paths)) throw new ForensicsError('invalid_input');
  const list = [...new Set(paths.filter((p): p is string => typeof p === 'string' && /^[a-zA-Z]:\\/.test(p) && !/[\r\n\0]/.test(p)))].slice(0, 2000);
  if (!isWin()) throw new ForensicsError('unsupported_platform');
  if (list.length === 0) return [];
  const tmp = join(subDir('temp'), `sig-list-${process.pid}-${Date.now()}.txt`);
  writeFileSync(tmp, list.join('\r\n'), { encoding: 'utf8', mode: 0o600 });
  try {
    const r = await runScript<Record<string, unknown>>(SCRIPTS.signatures, { LIST: tmp }, 300_000);
    const map: Record<string, SignatureRow['status']> = { Valid: 'valid', NotSigned: 'not_signed', HashMismatch: 'hash_mismatch', NotTrusted: 'not_trusted', UnknownError: 'unknown_error' };
    return r.rows.map((x) => {
      const subject = s(x.subject);
      return {
        path: s(x.path) ?? '',
        status: map[String(x.status)] ?? 'other',
        publisher: subject ? /CN=("?)([^,"]+)\1/.exec(subject)?.[2]?.trim() ?? subject : null,
      };
    });
  } finally {
    rmSync(tmp, { force: true });
  }
}

