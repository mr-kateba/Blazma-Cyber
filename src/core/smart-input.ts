// "Paste anything" in the top search: recognise what the text is (IP, hash, domain, URL, e-mail,
// local file path) and suggest the tools that can examine it. Pure and local: nothing is looked up
// here — the chosen tool only receives the value pre-filled, and the user starts it.

import { isDomain, isIP } from './validation';

export type SmartKind = 'ip' | 'hash' | 'domain' | 'url' | 'email' | 'path';

export interface SmartAction {
  /** Page id in the renderer's navigation. */
  page: 'ip-intel' | 'domain-intel' | 'file-analyzer';
  /** i18n key suffix under smart.action.* */
  action: string;
  value: string;
  /** Sub-mode the page should switch to (file-analyzer: 'hash' = check a hash online). */
  mode?: string;
}

export interface SmartMatch {
  kind: SmartKind;
  value: string;
  actions: SmartAction[];
}

const HASH_RE = /^(?:[a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64})$/i;
const WIN_PATH_RE = /^(?:[a-z]:\\|\\\\[^\\/:*?"<>|\s]+\\)[^\0<>|"*?]*$/i;
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@([a-z0-9.-]{1,253})$/i;

/** Removes the "defanging" analysts use when sharing indicators: hxxp, [.], (.), [@]. */
export function refang(s: string): string {
  return s
    .replace(/^hxxp(s?):\/\//i, 'http$1://')
    .replace(/\[\.\]|\(\.\)|\{\.\}/g, '.')
    .replace(/\[@\]|\(@\)|\[at\]/gi, '@')
    .replace(/\[:\]/g, ':');
}

/** A web link we can check: http(s), a real domain, no credentials; the fragment is dropped. */
export function normalizeUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password) return null;
  if (!isDomain(u.hostname.toLowerCase())) return null;
  u.hash = '';
  return u.toString();
}

export function classifyInput(raw: string): SmartMatch | null {
  const trimmed = raw.trim().replace(/^["'<]+|["'>]+$/g, '');
  if (!trimmed || trimmed.length > 2048) return null;

  // File paths first: they may contain dots and look like domains.
  if (WIN_PATH_RE.test(trimmed)) {
    return { kind: 'path', value: trimmed, actions: [{ page: 'file-analyzer', action: 'analyzeFile', value: trimmed }] };
  }
  if (/\s/.test(trimmed)) return null;
  const v = refang(trimmed);

  if (isIP(v)) return { kind: 'ip', value: v, actions: [{ page: 'ip-intel', action: 'ipIntel', value: v }] };
  if (HASH_RE.test(v)) {
    const h = v.toLowerCase();
    return { kind: 'hash', value: h, actions: [{ page: 'file-analyzer', action: 'checkHash', value: h, mode: 'hash' }] };
  }
  if (/^https?:\/\//i.test(v)) {
    const url = normalizeUrl(v);
    return url ? { kind: 'url', value: url, actions: [{ page: 'domain-intel', action: 'checkLink', value: url }] } : null;
  }
  if (v.includes('@') && !v.startsWith('@')) {
    const m = EMAIL_RE.exec(v);
    const domain = m?.[1]?.toLowerCase();
    if (!m || !domain || !isDomain(domain)) return null;
    const email = `${v.slice(0, v.lastIndexOf('@'))}@${domain}`;
    return { kind: 'email', value: email, actions: [{ page: 'domain-intel', action: 'domainIntel', value: domain }] };
  }
  const d = v.toLowerCase().replace(/\.$/, '');
  if (isDomain(d)) return { kind: 'domain', value: d, actions: [{ page: 'domain-intel', action: 'domainIntel', value: d }] };
  return null;
}
