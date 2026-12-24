// Which board theme to show (TRI-102, TRI-101): Mountain (the default) or Classic.
// Players pick it in the game's More menu, and it's remembered on the device.
// `?theme=mountain` (or `classic`) in a link also switches it.

import { BOARD_THEMES, type BoardTheme } from './palettes.ts'

export const BOARD_THEME_KEY = 'tridoku-board-theme'

/** What players see until they pick a look themselves. */
export const DEFAULT_BOARD_THEME: BoardTheme = 'mountain'

/** Whether players can see and change the theme. On everywhere since the trailhead (TRI-101). */
export const THEME_PICKER_ENABLED = true

const isTheme = (v: string | null): v is BoardTheme => v !== null && (BOARD_THEMES as string[]).includes(v)

export function readBoardTheme(): BoardTheme {
  if (!THEME_PICKER_ENABLED || typeof window === 'undefined') return DEFAULT_BOARD_THEME
  try {
    const asked = new URLSearchParams(window.location.search).get('theme')
    if (isTheme(asked)) localStorage.setItem(BOARD_THEME_KEY, asked)
    const stored = localStorage.getItem(BOARD_THEME_KEY)
    return isTheme(stored) ? stored : DEFAULT_BOARD_THEME
  } catch {
    return DEFAULT_BOARD_THEME
  }
}

let current: BoardTheme | null = null
const listeners = new Set<() => void>()

export function saveBoardTheme(theme: BoardTheme): void {
  current = theme
  try {
    localStorage.setItem(BOARD_THEME_KEY, theme)
  } catch {
    // Private mode: the choice lasts for this visit only
  }
  listeners.forEach((l) => l())
}

/**
 * The theme as a store for useSyncExternalStore: the server and the first client render
 * both see the default (so hydration matches), then the client switches to the saved theme.
 */
export const boardThemeStore = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  get(): BoardTheme {
    current ??= readBoardTheme()
    return current
  },
  getServer(): BoardTheme {
    return DEFAULT_BOARD_THEME
  },
}

/** Marks <html> with the theme and run, which the Mountain styles in globals.css key off. */
export function applyLook(theme: BoardTheme, run: string, root: HTMLElement = document.documentElement): void {
  if (theme === 'mountain') root.dataset.look = 'mountain'
  else delete root.dataset.look
  root.dataset.run = run
}

/**
 * Runs before the app paints (app/layout.tsx), so a Mountain player doesn't see a flash
 * of Classic. Falls back to the default if storage is blocked.
 */
export const BOARD_THEME_SCRIPT = `(function(){var t = null; try{
  var q = new URLSearchParams(location.search).get('theme');
  t = (q === 'mountain' || q === 'classic') ? q : localStorage.getItem(${JSON.stringify(BOARD_THEME_KEY)});
}catch(e){}
  if (t !== 'mountain' && t !== 'classic') t = ${JSON.stringify(DEFAULT_BOARD_THEME)};
  if (t === 'mountain') document.documentElement.dataset.look = 'mountain';
})();`
