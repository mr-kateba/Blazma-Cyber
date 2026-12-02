// Shared pieces of the printable HTML reports (pure). Every dynamic value is HTML-escaped, the
// documents carry no scripts and a strict CSP meta tag forbids any script or remote resource.

import type { Lang } from './i18n';

export function escapeHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmt(lang: Lang, iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}

/** Shared print-friendly stylesheet (paper colours, no remote resources). */
export const REPORT_STYLE = `<style>
  :root { color-scheme: light; }
  body { font-family: 'Segoe UI', 'IBM Plex Sans Arabic', Tahoma, Arial, sans-serif; color: #0B0B0C; margin: 0; background: #fff; line-height: 1.55; }
  .page { max-width: 960px; margin: 0 auto; padding: 32px 28px 48px; }
  header { border-top: 4px solid #F5C518; border-bottom: 1px solid #DEDED8; padding: 14px 0; margin-bottom: 18px; }
  .brand { font-weight: 700; letter-spacing: .04em; color: #0B0B0C; direction: ltr; unicode-bidi: isolate; }
  h1 { margin: 6px 0 2px; font-size: 24px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  table.grid th { text-align: start; background: #F3F3F0; padding: 7px 8px; font-size: 12px; color: #55554F; }
  table.grid td { padding: 7px 8px; border-bottom: 1px solid #DEDED8; vertical-align: top; }
  .ltr { direction: ltr; unicode-bidi: isolate; }
  .muted { color: #55554F; font-size: 12px; }
  .desc { background: #F3F3F0; border-inline-start: 3px solid #F5C518; padding: 10px 12px; }
  footer { margin-top: 34px; color: #55554F; font-size: 11px; border-top: 1px solid #DEDED8; padding-top: 10px; }
  @media print { .page { padding: 0; } tr { break-inside: avoid; } }
</style>`;
