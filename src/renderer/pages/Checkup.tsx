import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, CalendarClock, CircleCheck, CircleDashed, DoorOpen, FolderCheck, Power, Loader2, Puzzle, RefreshCw, ShieldAlert, ShieldCheck, Stethoscope, TriangleAlert, Wifi, type LucideIcon, FileText } from 'lucide-react';
import { deviceArea, extensionsArea, foldersArea, overall, portsArea, startupArea, tamperArea, wifiArea, type AreaResult, type AreaState, type CheckupArea, type CheckupSummary, type Part } from '../../core/checkup';
import type { ConnectionRow, ForensicsResult, Result, ScheduleStatus } from '../../shared/api';
import type { ScheduleConfig, Weekday } from '../../core/schedule';
import { listeningServices } from '../../core/listening';
import { loadStartupReview } from './StartupApps';
import { Badge, Card, ErrorState, IconTile, Ltr, Notice, Skeleton, type Tone } from '../components/ui';
import { useApp } from '../components/AppContext';
import { useI18n } from '../i18n/I18nProvider';
import { formatDateTime, newTaskId } from '../format';
import type { PageId } from '../nav';

const AREAS: Array<{ area: CheckupArea; icon: LucideIcon; page: PageId }> = [
  { area: 'device', icon: BadgeCheck, page: 'device-security' },
  { area: 'tamper', icon: ShieldAlert, page: 'device-security' },
  { area: 'startup', icon: Power, page: 'startup-apps' },
  { area: 'extensions', icon: Puzzle, page: 'browser-extensions' },
  { area: 'wifi', icon: Wifi, page: 'wifi' },
  { area: 'ports', icon: DoorOpen, page: 'open-ports' },
  { area: 'folders', icon: FolderCheck, page: 'file-integrity' },
];
const TONE: Record<AreaState, Tone> = { ok: 'green', attention: 'amber', problem: 'red', unavailable: 'gray' };

const part = <T,>(r: Result<T>): Part<T> => (r.ok ? { data: r.data } : { error: r.error });

export function Checkup() {
  const { t, locale, lang } = useI18n();
  const { navigate, toast, prefillFor, viewSeq } = useApp();
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState<Partial<Record<CheckupArea, AreaResult>>>({});
  const [current, setCurrent] = useState<CheckupArea | null>(null);
  const [doneAt, setDoneAt] = useState<string | null>(null);
  const [last, setLast] = useState<CheckupSummary | null>(null);
  useEffect(() => void window.blazma.checkup.last().then((r) => r.ok && setLast(r.data)), []);

  const run = async () => {
    setResults({});
    setDoneAt(null);
    const collected: AreaResult[] = [];
    const put = (r: AreaResult) => {
      collected.push(r);
      setResults((x) => ({ ...x, [r.area]: r }));
    };
    // One area at a time: several of these run PowerShell, and Windows answers faster in sequence.
    setCurrent('device');
    put(deviceArea(part(await window.blazma.device.security(true))));
    setCurrent('tamper');
    put(tamperArea(part(await window.blazma.device.tamper())));
    setCurrent('startup');
    const st = await loadStartupReview();
    put(startupArea('error' in st ? { error: st.error } : { data: st.items }));
    setCurrent('extensions');
    put(extensionsArea(part(await window.blazma.extensions.audit())));
    setCurrent('wifi');
    put(wifiArea(part(await window.blazma.wifi.report())));
    setCurrent('ports');
    const conns = await window.blazma.forensics.collect('connections');
    put(portsArea(conns.ok ? { data: listeningServices((conns.data as ForensicsResult<ConnectionRow>).rows) } : { error: conns.error }));
    setCurrent('folders');
    const watches = await window.blazma.fim.list();
    if (!watches.ok) put(foldersArea({ error: watches.error }));
    else {
      const checks = [];
      let error: string | null = null;
      for (const w of watches.data) {
        const r = await window.blazma.fim.check(w.id, newTaskId());
        if (r.ok) checks.push(r.data);
        else error ??= r.error;
      }
      put(foldersArea(error && checks.length === 0 ? { error } : { data: checks }));
    }
    setCurrent(null);
    setDoneAt(new Date().toISOString());
    const areas = collected.map((a) => ({ area: a.area, state: a.state, count: a.count }));
    void window.blazma.checkup.save({ areas }).then((r) => r.ok && setLast(r.data));
  };

  const saveReport = async (format: 'pdf' | 'html') => {
    setSaving(true);
    const areas = list.map((a) => ({ area: a.area, state: a.state, count: a.count, ...(a.reason ? { reason: a.reason } : {}), ...(a.vars ? { vars: a.vars } : {}) }));
    const r = await window.blazma.checkup.report({ areas }, lang === 'ar' ? 'ar' : 'en', format);
    setSaving(false);
    if (!r.ok) return toast('red', t(`errors.${r.error}`));
    toast('green', t('checkup.reportSaved'));
    void window.blazma.reports.open(r.data.id);
  };

  // Opened by the scheduled task: run once per request (the result also goes out as a notification).
  const autoRan = useRef(-1);
  useEffect(() => {
    if (prefillFor('checkup')?.mode !== 'autorun' || autoRan.current === viewSeq) return;
    autoRan.current = viewSeq;
    void run();
  }, [viewSeq]);

  const list = AREAS.map((a) => results[a.area]).filter((x): x is AreaResult => !!x);
  const verdict = doneAt ? overall(list) : last?.verdict ?? null;
  const running = current !== null;

  return (
    <div className="page">
      <div className="page-head">
        <IconTile icon={Stethoscope} tone="green" />
        <div>
          <h1 className="page-title">{t('checkup.title')}</h1>
          <div className="page-sub">{t('checkup.subtitle')}</div>
        </div>
      </div>
      <div className="col" style={{ gap: 16 }}>
        <Card className={`checkup-hero${verdict ? ` tone-${TONE[verdict]}` : ''}`}>
          <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
            <div className="checkup-mark">
              {running ? <Loader2 size={34} className="spin" /> : verdict === 'ok' ? <ShieldCheck size={34} /> : verdict === 'problem' || verdict === 'attention' ? <TriangleAlert size={34} /> : <Stethoscope size={34} />}
            </div>
            <div className="col" style={{ gap: 4, flex: 1, minWidth: 220 }}>
              <strong className="checkup-verdict">{running ? t('checkup.running', { area: t(`checkup.area.${current}.title`) }) : verdict ? t(`checkup.verdict.${verdict}`) : t('checkup.ready')}</strong>
              <span className="small muted">{doneAt ? t('checkup.doneAt', { date: formatDateTime(locale, doneAt) }) : last ? t('checkup.lastAt', { date: formatDateTime(locale, last.at) }) : t('checkup.readyHint')}</span>
            </div>
            <button className="btn primary" disabled={running} onClick={() => void run()}>
              {doneAt || last ? <RefreshCw size={15} /> : <Stethoscope size={15} />} {doneAt || last ? t('checkup.again') : t('checkup.start')}
            </button>
          </div>
          {doneAt && !running && (
            <div className="row-wrap" style={{ gap: 8, marginTop: 14 }}>
              <button className="btn sm" disabled={saving} onClick={() => void saveReport('pdf')}><FileText size={13} /> {t('checkup.savePdf')}</button>
              <button className="btn sm" disabled={saving} onClick={() => void saveReport('html')}><FileText size={13} /> {t('checkup.saveHtml')}</button>
            </div>
          )}
        </Card>
        {doneAt && !running && <FirstRunNext />}
        <Notice icon={ShieldCheck}>{t('checkup.readOnly')}</Notice>
        <ScheduleCard />
        <div className="col" style={{ gap: 10 }}>
          {AREAS.map(({ area, icon: Icon, page }) => {
            const r = results[area];
            const busy = current === area;
            return (
              <div key={area} className={`devsec-row tone-${r ? TONE[r.state] : 'gray'}`}>
                <div className="devsec-head" style={{ cursor: 'default' }}>
                  <Icon size={18} className="devsec-icon" />
                  <div className="col" style={{ gap: 2, flex: 1, minWidth: 0 }}>
                    <span className="devsec-title">{t(`checkup.area.${area}.title`)}</span>
                    <span className="small muted">
                      {!r ? (busy ? t('checkup.checking') : t(`checkup.area.${area}.what`)) : r.state === 'unavailable' ? t(`errors.${r.reason}`) : t(`checkup.area.${area}.${r.state}`, { n: r.count, ...(r.vars ?? {}) })}
                    </span>
                  </div>
                  {busy ? <Loader2 size={16} className="spin" /> : r ? <Badge tone={TONE[r.state]}>{t(`checkup.state.${r.state}`)}</Badge> : <CircleDashed size={16} className="dim" />}
                  {r && r.state !== 'unavailable' && (
                    <button className="btn sm" onClick={() => navigate(page)}>{r.state === 'ok' ? <CircleCheck size={13} /> : null}{t('checkup.open')}</button>
                  )}
                  {r?.state === 'unavailable' && r.reason === 'no_watches' && (
                    <button className="btn sm" onClick={() => navigate('file-integrity')}>{t('checkup.addWatch')}</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** After the very first checkup: offer the two things that keep protecting without effort. */
function FirstRunNext() {
  const { t } = useI18n();
  const { settings, updateSettings, toast } = useApp();
  const [show, setShow] = useState(() => sessionStorage.getItem('nakhla.firstRun') === '1');
  const [weekly, setWeekly] = useState(false);
  if (!show) return null;
  const close = () => {
    sessionStorage.removeItem('nakhla.firstRun');
    setShow(false);
  };
  return (
    <Card title={t('checkup.firstRun.title')} subtitle={t('checkup.firstRun.sub')}>
      <div className="row-wrap" style={{ gap: 8 }}>
        <button className="btn" disabled={settings.watchDownloads} onClick={() => void updateSettings({ watchDownloads: true }).then(() => toast('green', t('checkup.firstRun.watchOn')))}>
          {settings.watchDownloads ? <CircleCheck size={14} /> : null} {t('checkup.firstRun.watch')}
        </button>
        <button className="btn" disabled={weekly} onClick={async () => {
          const r = await window.blazma.checkup.setSchedule({ frequency: 'weekly', day: 6, time: '10:00' });
          if (!r.ok) return toast('red', t(`errors.${r.error}`));
          setWeekly(true);
          toast('green', t('checkup.schedule.saved'));
        }}>{weekly ? <CircleCheck size={14} /> : <CalendarClock size={14} />} {t('checkup.firstRun.weekly')}</button>
        <button className="btn ghost" onClick={close}>{t('checkup.firstRun.later')}</button>
      </div>
    </Card>
  );
}

const WEEKDAYS: Weekday[] = [6, 0, 1, 2, 3, 4, 5]; // Saturday first, as in the Arab world's week

/** Optional repeat: a per-user Windows task that runs this checkup and shows a notification. */
function ScheduleCard() {
  const { t, locale } = useI18n();
  const { toast } = useApp();
  const [st, setSt] = useState<ScheduleStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cfg, setCfg] = useState<ScheduleConfig>({ frequency: 'daily', day: 0, time: '10:00' });
  const load = () =>
    void window.blazma.checkup.schedule().then((r) => {
      if (!r.ok) return setErr(r.error);
      setSt(r.data);
      if (r.data.config) setCfg(r.data.config);
    });
  useEffect(load, []);
  const apply = async (fn: () => ReturnType<typeof window.blazma.checkup.schedule>, ok: string) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (!r.ok) return toast('red', t(`errors.${r.error}`));
    setSt(r.data);
    toast('green', t(ok));
  };
  const dayName = (d: Weekday) => new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(new Date(2024, 0, 7 + d)); // 2024-01-07 is a Sunday

  return (
    <Card title={t('checkup.schedule.title')} subtitle={t('checkup.schedule.sub')} icon={CalendarClock} tone="purple">
      {err ? <ErrorState code={err} onRetry={load} /> : !st ? <Skeleton h={60} /> : !st.supported ? (
        <div className="small muted">{t(`errors.${st.reason ?? 'unsupported_platform'}`)}</div>
      ) : (
        <div className="col" style={{ gap: 12 }}>
          {st.state === 'ok' && st.config && (
            <Notice tone="green" icon={CalendarClock}>
              {t(`checkup.schedule.on.${st.config.frequency}`, { day: dayName(st.config.day), time: st.config.time })}
              {st.nextRun && <div className="small">{t('checkup.schedule.next', { date: formatDateTime(locale, st.nextRun) })}</div>}
              {st.lastRun && <div className="small">{t('checkup.schedule.last', { date: formatDateTime(locale, st.lastRun) })}{st.lastResult !== null && st.lastResult !== 0 && <> · <Ltr mono>{`0x${(st.lastResult >>> 0).toString(16)}`}</Ltr></>}</div>}
            </Notice>
          )}
          {st.state !== 'ok' && st.state !== 'none' && <Notice tone="amber">{t(`checkup.schedule.state.${st.state}`)}</Notice>}
          <div className="row-wrap" style={{ alignItems: 'flex-end', gap: 12 }}>
            <div className="field">
              <label htmlFor="sched-freq">{t('checkup.schedule.frequency')}</label>
              <select id="sched-freq" className="select" value={cfg.frequency} onChange={(e) => setCfg({ ...cfg, frequency: e.target.value === 'weekly' ? 'weekly' : 'daily' })}>
                <option value="daily">{t('checkup.schedule.daily')}</option>
                <option value="weekly">{t('checkup.schedule.weekly')}</option>
              </select>
            </div>
            {cfg.frequency === 'weekly' && (
              <div className="field">
                <label htmlFor="sched-day">{t('checkup.schedule.day')}</label>
                <select id="sched-day" className="select" value={cfg.day} onChange={(e) => setCfg({ ...cfg, day: Number(e.target.value) as Weekday })}>
                  {WEEKDAYS.map((d) => <option key={d} value={d}>{dayName(d)}</option>)}
                </select>
              </div>
            )}
            <div className="field">
              <label htmlFor="sched-time">{t('checkup.schedule.time')}</label>
              <input id="sched-time" className="input" type="time" dir="ltr" value={cfg.time} onChange={(e) => e.target.value && setCfg({ ...cfg, time: e.target.value.slice(0, 5) })} />
            </div>
            <button className="btn primary" disabled={busy} onClick={() => void apply(() => window.blazma.checkup.setSchedule(cfg), 'checkup.schedule.saved')}>
              <CalendarClock size={15} /> {t(st.state === 'none' ? 'checkup.schedule.turnOn' : 'checkup.schedule.update')}
            </button>
            {st.state !== 'none' && (
              <button className="btn" disabled={busy} onClick={() => void apply(() => window.blazma.checkup.removeSchedule(), 'checkup.schedule.removed')}>{t('checkup.schedule.turnOff')}</button>
            )}
          </div>
          <div className="tiny dim">{t('checkup.schedule.how')}</div>
        </div>
      )}
    </Card>
  );
}
