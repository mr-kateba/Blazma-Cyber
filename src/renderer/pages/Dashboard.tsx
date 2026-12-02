import { useState, useEffect } from 'react';
import {
  Activity, FolderCheck, Stethoscope, ChevronRight, Earth, Mail, FileSearch, Link2, Network, RefreshCw, ScanSearch, ShieldCheck, Wifi,
  MonitorCog, Globe, ArrowLeft, ArrowRight, Hash, type LucideIcon,
} from 'lucide-react';
import type { ActivityEntry, SecurityStatus, SystemSnapshot } from '../../shared/api';
import type { CheckupSummary } from '../../core/checkup';
import { Card, Dot, EmptyState, Ltr, Skeleton, usePoll, type Tone } from '../components/ui';
import { useApp } from '../components/AppContext';
import { useI18n } from '../i18n/I18nProvider';
import { formatDateTime } from '../format';
import { visibleNav, type PageId } from '../nav';
import { DownloadsWatchCard } from '../components/DownloadsWatch';

function SecurityList({ sec, snap, qCount }: { sec: SecurityStatus | null; snap: SystemSnapshot | null; qCount: number | null }) {
  const { t, locale } = useI18n();
  const { settings } = useApp();
  if (!sec || !snap) {
    return (
      <div className="status-list">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} h={14} w={`${80 - i * 8}%`} />)}
      </div>
    );
  }
  const items: Array<{ tone: Tone; text: string; sub?: string }> = [];
  items.push(snap.networkUp ? { tone: 'green', text: t('status.networkUp') } : { tone: 'amber', text: t('status.networkDown') });

  const d = sec.defender;
  if (!sec.platformSupported) {
    items.push({ tone: 'gray', text: t('status.windowsOnly') });
  } else if (!d.available) {
    items.push({ tone: 'amber', text: t('status.defenderUnavailable'), sub: d.reason ? t(`errors.${d.reason}`) : undefined });
  } else if (d.antivirusEnabled === 'off') {
    items.push({ tone: 'red', text: t('status.defenderAvOff') });
  } else if (d.realTimeProtection === 'off') {
    items.push({ tone: 'red', text: t('status.defenderRtpOff') });
  } else {
    items.push({
      tone: 'green',
      text: t('status.defenderOn'),
      sub: d.signatureVersion ? t('status.signatures', { version: d.signatureVersion, age: d.signatureAgeDays ?? '?' }) : undefined,
    });
  }

  if (sec.platformSupported) {
    const f = sec.firewall;
    if (!f.available || !f.profiles) items.push({ tone: 'amber', text: t('status.firewallUnavailable') });
    else {
      const on = f.profiles.filter((p) => p.enabled).length;
      const total = f.profiles.length;
      items.push(
        on === total ? { tone: 'green', text: t('status.firewallOn', { on, total }) }
          : on === 0 ? { tone: 'red', text: t('status.firewallOff') }
          : { tone: 'amber', text: t('status.firewallPartial', { on, total }) },
      );
    }
    if (d.available) items.push({ tone: 'blue', text: t('status.lastQuickScan', { time: d.lastQuickScan ? formatDateTime(locale, d.lastQuickScan) : t('status.never') }) });
  }
  if (qCount !== null) items.push({ tone: qCount > 0 ? 'amber' : 'green', text: t('dashboard.quarantineCount', { count: qCount }) });
  items.push(settings.offlineMode ? { tone: 'cyan', text: t('status.offlineOn') } : { tone: 'green', text: t('status.offlineOff') });

  return (
    <div className="status-list">
      {items.map((it, i) => (
        <div key={i} className="status-item">
          <Dot tone={it.tone} />
          <div>
            <div style={{ color: 'var(--text)' }}>{it.text}</div>
            {it.sub && <div className="tiny dim">{it.sub}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

interface Tool { id: string; icon: LucideIcon; tone: Tone; to: PageId }
const TOOLS: Tool[] = [
  { id: 'quickScan', icon: ShieldCheck, tone: 'green', to: 'security-center' },
  { id: 'scanFile', icon: FileSearch, tone: 'purple', to: 'file-analyzer' },
  { id: 'domainLookup', icon: Link2, tone: 'blue', to: 'domain-intel' },
  { id: 'wifi', icon: Wifi, tone: 'cyan', to: 'wifi' },
  { id: 'privacy', icon: ShieldCheck, tone: 'cyan', to: 'privacy' },
  { id: 'ipLookup', icon: Earth, tone: 'blue', to: 'ip-intel' },
  { id: 'yara', icon: ScanSearch, tone: 'purple', to: 'yara' },
  { id: 'networkTools', icon: Network, tone: 'green', to: 'network-toolkit' },
  { id: 'fileIntegrity', icon: FolderCheck, tone: 'green', to: 'file-integrity' },
];

/** Forensics activity stores the tab id as its subject; show the tab's name instead. */
const FORENSICS_TABS = ['processes', 'connections', 'services', 'drivers', 'startup', 'tasks', 'users', 'software', 'usb', 'history'];

const ACTIVITY_ICON: Partial<Record<ActivityEntry['kind'], LucideIcon>> = {
  file_analysis: FileSearch, hash_file: Hash, defender_scan: ShieldCheck, yara_scan: FileSearch, quarantine: ShieldCheck, restore: RefreshCw,
  ip_lookup: Earth, domain_lookup: Link2, reputation_lookup: Globe, email_check: Mail, fim_check: FolderCheck, checkup: Stethoscope,
  forensics: MonitorCog, port_check: Network, discovery: Network,
};

/** Top of the dashboard: device security score + the two actions a regular user needs most. */
function LastCheckup() {
  const { t } = useI18n();
  const [last, setLast] = useState<CheckupSummary | null | undefined>(undefined);
  useEffect(() => void window.blazma.checkup.last().then((r) => setLast(r.ok ? r.data : null)), []);
  if (last === undefined) return null;
  if (!last) return <div className="tiny muted">{t('dashboard.hero.checkupNever')}</div>;
  const days = Math.floor((Date.now() - new Date(last.at).getTime()) / 86_400_000);
  const when = days <= 0 ? t('dashboard.hero.today') : t('dashboard.hero.daysAgo', { n: days });
  const tone = days > 14 ? 'amber' : last.verdict === 'problem' ? 'red' : last.verdict === 'attention' ? 'amber' : last.verdict === 'ok' ? 'green' : 'gray';
  return (
    <div className="tiny row" style={{ gap: 6 }}>
      <Dot tone={tone} />
      <span className="muted">{days > 14 ? t('dashboard.hero.checkupStale', { when }) : t('dashboard.hero.checkupLast', { verdict: t(`checkup.state.${last.verdict}`), when })}</span>
    </div>
  );
}

function SecurityHero() {
  const { t, dir } = useI18n();
  const { navigate } = useApp();
  const [state, setState] = useState<{ score: number | null; grade: 'good' | 'fair' | 'poor' | null; error?: string } | null>(null);
  useEffect(() => {
    let alive = true;
    // Non-blocking: the dashboard renders immediately; the score arrives when PowerShell answers.
    void window.blazma.device.security().then((r) => {
      if (alive) setState(r.ok ? { score: r.data.score, grade: r.data.grade } : { score: null, grade: null, error: r.error });
    });
    return () => {
      alive = false;
    };
  }, []);
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const tone = state?.grade === 'good' ? 'ok' : state?.grade === 'fair' ? 'warn' : state?.grade === 'poor' ? 'bad' : 'none';
  return (
    <div className="card hero">
      <button className="hero-score" onClick={() => navigate('device-security')} aria-label={t('devsec.title')}>
        {state ? (
          <div className={`hero-number ${tone}`}><span className="num">{state.score ?? '—'}</span><span className="of">/100</span></div>
        ) : <Skeleton w={96} h={56} />}
        <div className="col" style={{ gap: 4, alignItems: 'flex-start', textAlign: 'start' }}>
          <div className="stat-label">{t('devsec.title')}</div>
          <div className="stat-value" style={{ fontSize: 18 }}>
            {!state ? t('devsec.scanningShort') : state.error ? t(`errors.${state.error}`) : state.grade ? t(`devsec.grade.${state.grade}`) : t('devsec.grade.none')}
          </div>
          <span className="small link-like">{t('dashboard.hero.details')} <Arrow size={13} /></span>
        </div>
      </button>
      <div className="hero-actions">
        <button className="btn primary big" onClick={() => navigate('file-analyzer')}><FileSearch size={18} /> {t('dashboard.hero.scanFile')}</button>
        <button className="btn big" onClick={() => navigate('domain-intel')}><Link2 size={18} /> {t('dashboard.hero.checkLink')}</button>
        <button className="btn big" onClick={() => navigate('checkup')}><Stethoscope size={18} /> {t('dashboard.hero.checkup')}</button>
        <LastCheckup />
        <div className="tiny dim">{t('dashboard.hero.hint')}</div>
      </div>
    </div>
  );
}

export function Dashboard() {
  const { t, locale } = useI18n();
  const { navigate, settings } = useApp();
  const expert = settings.uiMode === 'expert';
  const simplePages = new Set(visibleNav('simple').flatMap((sec) => sec.items.map((i) => i.id)));
  const tools = expert ? TOOLS : TOOLS.filter((tool) => simplePages.has(tool.to));
  const snap = usePoll(async () => {
    const r = await window.blazma.system.snapshot();
    if (!r.ok) throw new Error(r.error);
    return r.data;
  }, 30000);
  const sec = usePoll(async () => {
    const r = await window.blazma.system.security();
    if (!r.ok) throw new Error(r.error);
    return r.data;
  }, 60000);
  const activity = usePoll(() => window.blazma.activity.recent(6), 10000);
  const qCount = usePoll(async () => {
    const r = await window.blazma.quarantine.list();
    return r.ok ? r.data.length : null;
  }, 15000);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('dashboard.title')}</h1>
          <div className="page-sub">{t('dashboard.subtitle')}</div>
        </div>
      </div>

      <SecurityHero />
      <div style={{ marginBottom: 20 }}><DownloadsWatchCard /></div>

      <div className="grid g-2">
        <Card
          title={t('dashboard.systemStatus')} icon={ShieldCheck} tone="green"
          actions={<button className="icon-btn" style={{ width: 30, height: 30 }} title={t('common.refresh')} aria-label={t('common.refresh')} onClick={sec.reload}><RefreshCw size={14} /></button>}
        >
          <SecurityList sec={sec.data} snap={snap.data} qCount={qCount.data ?? null} />
        </Card>
        <Card title={t('dashboard.recentActivity')} subtitle={t('dashboard.recentActivitySub')} icon={Activity} tone="blue">
          {!activity.data ? (
            <div className="col">{[0, 1, 2].map((i) => <Skeleton key={i} h={32} />)}</div>
          ) : activity.data.length === 0 ? (
            <EmptyState title={t('dashboard.noActivity')} hint={t('dashboard.noActivityHint')} />
          ) : (
            <div className="rows">
              {activity.data.map((a) => {
                const Icon = ACTIVITY_ICON[a.kind] ?? Activity;
                return (
                  <div key={a.id} className="row line-row">
                    <Icon size={16} />
                    <span style={{ width: 130 }} className="small">{t(`activity.kind.${a.kind}`)}</span>
                    <span className="small" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.kind === 'forensics' && FORENSICS_TABS.includes(a.subject) ? t(`forensics.tab.${a.subject}`) : <Ltr>{a.subject}</Ltr>}</span>
                    <span className="tiny dim nowrap">{formatDateTime(locale, a.timestamp)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <div style={{ margin: '28px 0 10px' }}>
        <h2 className="section-title">{t('dashboard.quickTools')}</h2>
        <div className="page-sub small">{t('dashboard.quickToolsSub')}</div>
      </div>
      <div className="tool-rows">
        {tools.map((tool) => (
          <button key={tool.id} className="tool-row" onClick={() => navigate(tool.to)}>
            <tool.icon size={18} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="tool-title">{t(`tools.${tool.id}.title`)}</div>
              <div className="tool-desc">{t(`tools.${tool.id}.desc`)}</div>
            </div>
            <ChevronRight size={18} className="chev flip-rtl" />
          </button>
        ))}
      </div>
    </div>
  );
}
