// Mountain is the default look; a look the player picked always wins.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BOARD_THEME_KEY, BOARD_THEME_SCRIPT, boardThemeStore, readBoardTheme } from '@/lib/board-theme'

/** Runs the pre-paint script against a stand-in page and returns the look it sets. */
function paint(search: string, stored: string | null, blocked = false) {
  const dataset: { look?: string } = {}
  const getItem = () => {
    if (blocked) throw new Error('blocked')
    return stored
  }
  new Function('location', 'localStorage', 'document', BOARD_THEME_SCRIPT)({ search }, { getItem }, { documentElement: { dataset } })
  return dataset.look ?? 'classic'
}

describe('default look', () => {
  let store: Record<string, string>
  beforeEach(() => {
    store = {}
    vi.stubGlobal('window', { location: { search: '' } })
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v } })
    return () => vi.unstubAllGlobals()
  })

  it('is Mountain until the player picks', () => {
    expect(readBoardTheme()).toBe('mountain')
    expect(boardThemeStore.getServer()).toBe('mountain')
    store[BOARD_THEME_KEY] = 'classic'
    expect(readBoardTheme()).toBe('classic')
  })

  it('is the same before the first paint', () => {
    expect(paint('', null)).toBe('mountain')
    expect(paint('', 'classic')).toBe('classic')
    expect(paint('?theme=classic', 'mountain')).toBe('classic')
    expect(paint('?theme=mountain', 'classic')).toBe('mountain')
    expect(paint('', null, true)).toBe('mountain')
  })
})
