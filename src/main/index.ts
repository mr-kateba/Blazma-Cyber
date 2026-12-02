import { app, BrowserWindow, Menu, session, type IpcMainInvokeEvent } from 'electron';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerIpc } from './ipc';
import { ScheduledRun } from './scheduled-run';
import { SCHEDULED_FLAG } from '../core/schedule';
import { logger } from './services/logger';
import { dataDirOverride, legacyUserDataDir, portableDataDir } from './services/paths';
import { SettingsService } from './services/settings';
import { followSystemTheme, windowChrome } from './window-theme';

const DEV_URL = process.env.BLAZMA_DEV_URL; // set only by scripts/dev.mjs
const RENDERER_INDEX = join(__dirname, '..', 'renderer', 'index.html');
const RENDERER_BASE = pathToFileURL(join(__dirname, '..', 'renderer')).href;

let win: BrowserWindow | null = null;
// Started by the scheduled-checkup task: run hidden, report through a notification.
const scheduledLaunch = process.argv.includes(SCHEDULED_FLAG);
const scheduled = new ScheduledRun(() => win, scheduledLaunch);

function isTrustedUrl(url: string | undefined): boolean {
  if (!url) return false;
  if (DEV_URL && url.startsWith(DEV_URL)) return true;
  return url.startsWith(RENDERER_BASE);
}

function isTrustedSender(e: IpcMainInvokeEvent): boolean {
  return e.senderFrame !== null && e.sender === win?.webContents && isTrustedUrl(e.senderFrame.url);
}

// Portable mode: Chromium's own data (cache, local storage) also stays next to the program, and each
// portable copy gets its own single-instance lock. Must run before anything uses userData.
const portableDir = portableDataDir();
const override = dataDirOverride();
// A development/test data folder also holds Chromium's own files, so a test run never touches the
// real profile (and gets its own single-instance lock).
if (override) app.setPath('userData', join(override, 'electron'));
else if (portableDir) app.setPath('userData', join(portableDir, 'electron'));
// Upgrade from Blazma Cyber 1.x: keep using %APPDATA%\Blazma Cyber (settings, quarantine, keys).
const legacyData = app.isPackaged && !portableDir && !override ? legacyUserDataDir(app.getPath('appData'), app.getPath('userData')) : null;
if (legacyData) app.setPath('userData', legacyData);
// Test runs (scripts/ui-smoke.mjs): the window is created but never shown and sits off-screen.
const offscreen = process.env.NAKHLA_OFFSCREEN === '1';

// Single instance: a second launch focuses the existing window and exits immediately.
if (!app.requestSingleInstanceLock()) {
  app.exit(0);
}

app.on('second-instance', (_e, argv) => {
  // The scheduled task fired while the app is open: run the checkup here, without stealing focus.
  if (argv.includes(SCHEDULED_FLAG)) return scheduled.request();
  scheduled.show();
});

// Hardening that applies to every webContents, including any unexpected one.
app.on('web-contents-created', (_e, contents) => {
  contents.on('will-navigate', (ev, url) => {
    if (!isTrustedUrl(url)) {
      ev.preventDefault();
      logger.security('navigation_blocked', { url });
    }
  });
  contents.setWindowOpenHandler(({ url }) => {
    // No new windows, ever. External pages open only via the app:openLink IPC, which validates the
    // host, honours Offline Mode and records the request in Network Activity.
    let host = '';
    try {
      host = new URL(url).host;
    } catch {
      /* unparsable */
    }
    logger.security('window_open_blocked', { host });
    return { action: 'deny' };
  });
  contents.on('will-attach-webview', (ev) => ev.preventDefault());
});

/** The app icon for the window/taskbar — also when started from source through electron.exe. */
function appIcon(): string | undefined {
  const name = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const p = app.isPackaged ? join(process.resourcesPath, name) : join(__dirname, '..', '..', 'build', name);
  return existsSync(p) ? p : undefined;
}

function createWindow() {
  const chrome = windowChrome(new SettingsService().get().theme);
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: chrome.background,
    title: 'Nakhla Cyber',
    icon: appIcon(),
    show: false,
    ...(offscreen ? { x: -32000, y: -32000, skipTaskbar: true, focusable: false } : {}),
    titleBarStyle: 'hidden',
    // Same height as the top bar (--topbar-h) so the caption buttons line up with it.
    titleBarOverlay: { ...chrome.overlay, height: 60 },
    webPreferences: {
      preload: join(__dirname, '..', 'preload', 'index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      devTools: !app.isPackaged,
      // Off-screen test runs keep painting although nobody can see the window.
      backgroundThrottling: !offscreen,
    },
  });
  win.once('ready-to-show', () => {
    if (scheduledLaunch) return;
    if (!offscreen) return win?.show();
    // Tests/screenshots: "shown" far outside every monitor, without focus or a taskbar button.
    win?.setPosition(-32000, -32000);
    win?.showInactive();
  });
  win.on('closed', () => (win = null));
  if (DEV_URL) void win.loadURL(DEV_URL);
  else void win.loadFile(RENDERER_INDEX);
}

// Same identity as the installer's shortcuts (electron-builder appId): Windows then shows the app's name
// and logo — not Electron's — on the taskbar and in notifications.
if (process.platform === 'win32') app.setAppUserModelId('com.blazmacyber.workbench');

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  // Deny every permission request (camera, mic, geolocation, notifications via web API, ...).
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    logger.security('permission_denied', { permission });
    cb(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);

  registerIpc(() => win, isTrustedSender, scheduled);
  logger.info('app_started', { version: app.getVersion(), platform: process.platform });
  createWindow();
  if (scheduledLaunch) scheduled.request();
  followSystemTheme(() => win);
});

app.on('window-all-closed', () => app.quit());
