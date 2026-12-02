// Window chrome (background + Windows caption buttons) that matches the selected theme.
import { nativeTheme, type BrowserWindow } from 'electron';
import type { Theme } from '../shared/api';

const CHROME = {
  dark: { background: '#0B0B0C', overlay: { color: '#0B0B0C', symbolColor: '#A6A6A0' } },
  light: { background: '#F3F3F0', overlay: { color: '#F3F3F0', symbolColor: '#55554F' } },
} as const;

let current: Theme = 'dark';

function resolved(theme: Theme): keyof typeof CHROME {
  if (theme === 'system') return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  return theme;
}

/** Colours for a new window, and the source the renderer's prefers-color-scheme follows. */
export function windowChrome(theme: Theme) {
  current = theme;
  nativeTheme.themeSource = theme === 'system' ? 'system' : theme === 'light' ? 'light' : 'dark';
  return CHROME[resolved(theme)];
}

export function applyWindowTheme(win: BrowserWindow | null, theme: Theme = current): void {
  const c = windowChrome(theme);
  if (!win || win.isDestroyed()) return;
  win.setBackgroundColor(c.background);
  try {
    win.setTitleBarOverlay({ ...c.overlay, height: 60 });
  } catch {
    /* no caption-button overlay on this platform */
  }
}

/** In 'system' mode the caption buttons follow Windows switching between light and dark. */
export function followSystemTheme(getWin: () => BrowserWindow | null): void {
  nativeTheme.on('updated', () => {
    if (current === 'system') applyWindowTheme(getWin());
  });
}
