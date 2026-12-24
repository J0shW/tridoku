"use client"

// Dresses the rule diagrams for a theme day (TRI-100) on pages without a game. The look's
// everyday colours come from globals.css, so there's nothing to do on an ordinary day.

import { useEffect } from "react"
import { useTheme } from "next-themes"
import { boardThemeStore } from "@/lib/board-theme"
import { todayKey } from "@/lib/dates"
import { applyPalette, getPalette } from "@/lib/palettes"
import { themeDayFor } from "@/lib/theme-days"

export function ThemeDayPalette() {
  const { resolvedTheme } = useTheme()
  useEffect(() => {
    const themeDay = themeDayFor(todayKey())
    if (!resolvedTheme || !themeDay?.palette || boardThemeStore.get() !== "mountain") return
    // Coming from the game, its board's colours are already on the page
    if (document.documentElement.style.getPropertyValue("--board-cell-outer")) return
    applyPalette(getPalette("mountain", "easy", resolvedTheme === "dark", themeDay))
  }, [resolvedTheme])
  return null
}
