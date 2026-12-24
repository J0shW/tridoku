"use client"

import { useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from "react"
import { useTridoku } from "@/hooks/use-tridoku"
import { TridokuBoard } from "@/components/tridoku-board"
import { NumberPad } from "@/components/number-pad"
import { GameControls, TimerButton, UndoButton } from "@/components/game-controls"
import { StatsModal } from "@/components/stats-modal"
import { WinModal } from "@/components/win-modal"
import { RulesModal, POWER_CELLS_TIP_INDEX, type RulesTab } from "@/components/rules-modal"
import { DifficultySelector } from "@/components/difficulty-selector"
import { KofiWidget } from "@/components/kofi-widget"
import { TallyWidget } from "@/components/tally-widget"
import { InputModeToggle } from "@/components/input-mode-toggle"
import { TipBanner } from "@/components/tip-banner"
import { WelcomeScreen } from "@/components/welcome-screen"
import { Button, IconButton } from "@/components/ui/button"
import { Notice } from "@/components/ui/notice"
import { getArrowTarget, TRIDOKU_BOARD } from "@/lib/tridoku"
import { HelpCircle, BarChart3, Triangle, Moon, Sun, RotateCw, Share2 } from "lucide-react"
import { format } from "date-fns"
import { fromDateKey, todayKey } from "@/lib/dates"
import { themeDayFor } from "@/lib/theme-days"
import { Spinner } from "@/components/ui/spinner"
import { useTheme } from "next-themes"
import { applyPalette, getPalette, type BoardTheme } from "@/lib/palettes"
import { applyLook, boardThemeStore, saveBoardTheme, THEME_PICKER_ENABLED } from "@/lib/board-theme"
import { MountainFinish } from "@/components/mountain-finish"
import { SantaSleigh } from "@/components/santa"
import { MountainScenery, RUN_CLASS, RunShape, RunSigns } from "@/components/mountain"
import { RunCompleteCard } from "@/components/lift-ticket"
import Link from "next/link"
import { trackEvent } from "@/lib/analytics"
import dynamic from "next/dynamic"
import { IS_PRODUCTION } from "@/lib/app-env"

// Loaded only outside production, so it never ships to players.
const DevTools = dynamic(() => import("@/components/dev-tools").then((m) => m.DevTools), { ssr: false })


function LoadErrorNotice({ onRetry }: { onRetry: () => void }) {
  return (
    <Notice
      tone="danger"
      action={
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RotateCw aria-hidden="true" />
          Retry
        </Button>
      }
    >
      Couldn&apos;t load today&apos;s puzzle. Check your connection and try again.
    </Notice>
  )
}

export function TridokuGame() {
  const {
    cells,
    selectedCellId,
    isComplete,
    isPaused,
    elapsedTime,
    showErrors,
    difficulty,
    hasStarted,
    isViewMode,
    inputMode,
    highlightedValue,
    puzzleNumber,
    puzzleDate,
    fallback,
    progressToday,
    previewPuzzle,
    loadError,
    retryLoad,
    stats,
    isLoading,
    isGenerating,
    selectCell,
    setValue,
    clearCell,
    undo,
    canUndo,
    undoFeedback,
    toggleErrors,
    togglePause,
    resetPuzzle,
    getShareText: getClassicShareText,
    getMountainShareText,
    generateNewPuzzle,
    changeDifficulty,
    setInputMode,
  } = useTridoku()

  const { theme, setTheme, resolvedTheme } = useTheme()

  // TRI-102, TRI-101: put the board palette for this theme, run and light or dark mode on
  // <html>, and mark it with the theme and run for the Mountain styles.
  const boardTheme = useSyncExternalStore(boardThemeStore.subscribe, boardThemeStore.get, boardThemeStore.getServer)
  const mountain = boardTheme === "mountain"
  // Mountain shares the whole day with run shapes and a ticket preview (TRI-106); Classic is unchanged
  const getShareText = mountain ? getMountainShareText : getClassicShareText
  // TRI-100: Mountain dresses up for the day being played (the welcome screen uses today)
  const themeDay = mountain ? themeDayFor(puzzleDate ?? todayKey()) : null
  useEffect(() => {
    applyPalette(getPalette(boardTheme, difficulty ?? "easy", resolvedTheme === "dark", themeDay))
    applyLook(boardTheme, difficulty ?? "easy")
  }, [boardTheme, difficulty, resolvedTheme, themeDay])
  // TRI-104: on Mountain the scenery falls into shadow on your first tap on the board, or
  // after 4 s, and comes back out when you finish. Keyed to the run, so switching runs or
  // loading a new day starts in sunshine again.
  const runKey = `${difficulty ?? ""}-${puzzleDate ?? ""}`
  const [shadowFor, setShadowFor] = useState<string | null>(null)
  const playing = mountain && hasStarted && !isComplete && !isViewMode

  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setShadowFor(runKey), 4000)
    return () => clearTimeout(t)
  }, [playing, runKey])
  const inShadow = playing && shadowFor === runKey
  const tapCell = useCallback(
    (id: string) => {
      setShadowFor(runKey)
      selectCell(id)
    },
    [runKey, selectCell],
  )

  const changeBoardTheme = useCallback((next: BoardTheme) => {
    saveBoardTheme(next)
    trackEvent("board_theme_changed", { theme: next })
  }, [])

  const [showStats, setShowStats] = useState(false)
  const [showWin, setShowWin] = useState(false)
  const [showRules, setShowRules] = useState(false)
  const [pencilTipDismissed, setPencilTipDismissed] = useState(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem('tridoku-pencil-tip-dismissed') === 'true'
  })

  const dismissPencilTip = useCallback(() => {
    setPencilTipDismissed(true)
    localStorage.setItem('tridoku-pencil-tip-dismissed', 'true')
  }, [])

  // TRI-090: messages float over the screen or sit in space that's already there, so
  // nothing moves the board or the number pad. The pencil hint is one line beside the
  // Pen/Pencil switch; it goes after the first note or a few seconds.
  const showPencilHint = inputMode === "pencil" && !pencilTipDismissed && !isViewMode && !isPaused && !isComplete
  useEffect(() => {
    if (!showPencilHint) return
    const t = setTimeout(dismissPencilTip, 6000)
    return () => clearTimeout(t)
  }, [showPencilHint, dismissPencilTip])
  // Keyboard shortcuts are only mentioned on devices with a keyboard and mouse
  const [hasKeyboard] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches,
  )
  const enterDigit = useCallback(
    (n: number) => {
      if (showPencilHint) dismissPencilTip()
      setValue(n)
    },
    [showPencilHint, dismissPencilTip, setValue],
  )

  // TRI-093: the pad looks tappable before a cell is picked; a tap then says what to do,
  // over the middle of the pad, where you're looking
  const [pickCellHint, setPickCellHint] = useState(0)
  useEffect(() => {
    if (!pickCellHint) return
    const t = setTimeout(() => setPickCellHint(0), 1800)
    return () => clearTimeout(t)
  }, [pickCellHint])
  const padDigit = useCallback(
    (n: number) => (selectedCellId === null ? setPickCellHint(Date.now()) : enterDigit(n)),
    [selectedCellId, enterDigit],
  )
  const padClear = useCallback(
    () => (selectedCellId === null ? setPickCellHint(Date.now()) : clearCell()),
    [selectedCellId, clearCell],
  )

  // The backup-puzzle explanation shows once per puzzle as a banner; the header keeps a short label.
  const fallbackKey = fallback ? (fallback.sourceDate ?? "backup") : null
  const [fallbackDismissed, setFallbackDismissed] = useState<string | null>(null)
  const showFallbackBanner = !!fallbackKey && hasStarted && !isViewMode && fallbackDismissed !== fallbackKey
  const dismissFallbackBanner = useCallback(() => setFallbackDismissed(fallbackKey), [fallbackKey])

  // Which card the rules open at, and whether this is the first-visit intro (TRI-029)
  const [rulesView, setRulesView] = useState<{ tab: RulesTab; step: number; firstTime: boolean }>({
    tab: "rules",
    step: 0,
    firstTime: false,
  })

  const openRulesAt = useCallback((tab: RulesTab, step: number, firstTime = false) => {
    trackEvent("rules_opened", { tab, auto: firstTime })
    try {
      localStorage.setItem("tridoku-rules-seen", "true") // read by puzzle_started (TRI-016)
    } catch {
      /* storage unavailable */
    }
    setRulesView({ tab, step, firstTime })
    setShowRules(true)
  }, [])

  const openRules = useCallback(() => openRulesAt("rules", 0), [openRulesAt])

  // First visit (nothing played, nothing in progress, rules never opened): starting a
  // puzzle also opens the three rule cards over it (TRI-029).
  const playFromWelcome = useCallback(
    (d: Parameters<typeof changeDifficulty>[0]) => {
      let rulesSeen = false
      try {
        rulesSeen = localStorage.getItem("tridoku-rules-seen") === "true"
      } catch {
        /* storage unavailable */
      }
      const firstVisit =
        !rulesSeen &&
        Object.values(stats).every((st) => st.gamesPlayed === 0 && st.gamesWon === 0) &&
        Object.keys(progressToday).length === 0
      if (firstVisit) openRulesAt("rules", 0, true)
      changeDifficulty(d)
      // The welcome screen can be scrolled; the game starts at the top (TRI-093)
      window.scrollTo({ top: 0 })
    },
    [stats, progressToday, changeDifficulty, openRulesAt],
  )

  // TRI-030: after 60 s without a new rule-abiding entry, offer the Power Cells tip once.
  const POWER_TIP_KEY = "tridoku-tip-power-cells-seen"
  const progressCount = useMemo(
    () => cells.flat().filter((c) => !c.hidden && !c.isGiven && c.value != null && !c.hasError).length,
    [cells],
  )
  const lastProgressAt = useRef(0)
  useEffect(() => {
    lastProgressAt.current = Date.now()
  }, [progressCount, difficulty, isPaused])
  const [showPowerTip, setShowPowerTip] = useState(false)
  useEffect(() => {
    if (!hasStarted || isViewMode || isComplete || isPaused) return
    const timer = setInterval(() => {
      if (Date.now() - lastProgressAt.current < 60_000) return
      try {
        if (localStorage.getItem(POWER_TIP_KEY) === "true") return
        localStorage.setItem(POWER_TIP_KEY, "true")
      } catch {
        return
      }
      setShowPowerTip(true)
      trackEvent("tip_shown", { tip: "power_cells", difficulty: difficulty ?? "unknown" })
    }, 5_000)
    return () => clearInterval(timer)
  }, [hasStarted, isViewMode, isComplete, isPaused, difficulty])


  // Show the result when complete. On Mountain, a run you've just finished first gets the
  // finish (TRI-107): the board becomes a mountain, a skier races down and turns off to the
  // right, a burst of snow fills the screen and the ticket springs up in it. The mountain
  // stays over the board until the ticket closes. Reduced motion skips straight to the ticket.
  const solvingRef = useRef<string | null>(null)
  // The run whose finish is on screen. Cleared when its ticket closes or you leave the run,
  // so coming back later, or reopening the ticket, never replays it.
  const [finishFor, setFinishFor] = useState<string | null>(null)
  useEffect(
    () => () => {
      setFinishFor(null)
      solvingRef.current = null
    },
    [runKey],
  )
  useEffect(() => {
    if (hasStarted && !isComplete) solvingRef.current = runKey
  }, [hasStarted, isComplete, runKey])
  useEffect(() => {
    if (!isComplete) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const finishing = mountain && !reduce && solvingRef.current === runKey
    const timer = setTimeout(() => (finishing ? setFinishFor(runKey) : setShowWin(true)), finishing ? 150 : 500)
    return () => clearTimeout(timer)
  }, [isComplete, mountain, runKey])
  const openTicket = useCallback(
    (skipped: boolean) => {
      setShowWin(true)
      if (skipped) trackEvent("finish_skipped", { difficulty: difficulty ?? "unknown" })
    },
    [difficulty],
  )
  const closeTicket = useCallback(() => {
    setShowWin(false)
    setFinishFor(null)
  }, [])
  // Shown from the finish until the ticket closes
  const finishing = mountain && finishFor === runKey

  // Keyboard support
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (isComplete || isPaused) return

    const key = e.key.toLowerCase()

    // Ctrl/Cmd-Z: undo (TRI-052)
    if (key === "z" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      undo()
      return
    }
    
    // Toggle pen/pencil mode with 'p' key or spacebar
    if (key === "p" || key === " ") {
      e.preventDefault() // Prevent spacebar from scrolling the page
      setInputMode(inputMode === 'pen' ? 'pencil' : 'pen')
      return
    }
    
    // Number keys
    if (e.key >= "1" && e.key <= "9") {
      enterDigit(parseInt(e.key))
      return
    }

    // Delete/Backspace
    if (key === "delete" || key === "backspace") {
      clearCell()
      return
    }

    // Escape to deselect
    if (key === "escape") {
      selectCell(null)
      return
    }

    // Arrow keys to move selection
    if (selectedCellId && (key === "arrowup" || key === "arrowdown" || key === "arrowleft" || key === "arrowright")) {
      e.preventDefault()
      const dir = key === "arrowup" ? "up" : key === "arrowdown" ? "down" : key === "arrowleft" ? "left" : "right"
      const target = getArrowTarget(TRIDOKU_BOARD, selectedCellId, dir)
      if (target) selectCell(target)
      return
    }
  }, [isComplete, isPaused, enterDigit, clearCell, undo, selectCell, selectedCellId, inputMode, setInputMode])

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleKeyDown])

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Spinner className="h-8 w-8 text-primary" />
          <p className="text-muted-foreground">Loading today&apos;s puzzle...</p>
        </div>
      </div>
    )
  }


  return (
    <div className="min-h-screen bg-background flex flex-col overflow-x-clip">
      {/* Header */}
      <header className="border-b border-border">
        {/* Under 360 px the edges and title spacing tighten, so the icons keep full hit areas */}
        <div className="container max-w-2xl mx-auto px-4 max-[359px]:px-3 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2 max-[359px]:gap-1.5">
            <Triangle className="h-5 w-5 text-primary fill-primary/20" />
            <h1 className={`whitespace-nowrap font-bold text-foreground ${mountain ? "font-signage text-xl font-extrabold uppercase tracking-[0.05em] max-[359px]:tracking-[0.03em]" : "text-[17px]"}`}>Daily Tridoku</h1>
            <p className="whitespace-nowrap text-xs text-muted-foreground">
              {fallbackKey && hasStarted && !isViewMode ? (
                <button
                  type="button"
                  onClick={() => setFallbackDismissed(null)}
                  className="underline decoration-dotted underline-offset-2"
                  aria-label="Today's puzzle isn't ready yet. Show details"
                >
                  {fallback?.sourceDate ? `From ${format(fromDateKey(fallback.sourceDate), "d MMM")}` : "Backup puzzle"}
                </button>
              ) : (
                themeDay?.name ? (
                  // A theme day names itself (TRI-100), stacked over the number so the header
                  // keeps its width; a narrow header keeps just the number
                  <span className="flex flex-col leading-[1.15]">
                    <span className="text-[11px] font-semibold text-fg max-[359px]:sr-only">{themeDay.name}</span>
                    <span>#{puzzleNumber}</span>
                  </span>
                ) : (
                  <><span className="max-[359px]:sr-only">Puzzle </span>#{puzzleNumber}</>
                )
              )}
            </p>
          </div>

          {/* 36 px icons with 44 px hit areas, 8 px apart so they don't overlap (TRI-093) */}
          <div className="flex items-center gap-2">
            <IconButton label="Toggle theme" size="compact" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              <Sun className="rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" aria-hidden="true" />
              <Moon className="absolute rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" aria-hidden="true" />
            </IconButton>
            <IconButton label="How to play" size="compact" onClick={openRules}>
              <HelpCircle aria-hidden="true" />
            </IconButton>
            <IconButton label="Statistics" size="compact" onClick={() => setShowStats(true)}>
              <BarChart3 aria-hidden="true" />
            </IconButton>
          </div>
        </div>
      </header>

      {/* Main content */}
      {/* The game view is kept compact so the board and number pad fit a phone screen (TRI-058) */}
      <main className={`flex-1 container max-w-2xl mx-auto px-4 flex flex-col ${hasStarted ? "pt-4 pb-4 gap-2" : "py-6 gap-6"}`}>
        {!hasStarted ? (
          <WelcomeScreen
            stats={stats}
            progressToday={progressToday}
            previewPuzzle={previewPuzzle}
            isGenerating={isGenerating}
            errorNotice={loadError && !isGenerating ? <LoadErrorNotice onRetry={retryLoad} /> : null}
            onPlay={playFromWelcome}
            onOpenRules={openRules}
            mountain={mountain}
            themeDay={themeDay}
          />
        ) : (
          /* Game view - active puzzle */
          <>
            {/* The run picker and the board share one backdrop on Mountain: the scenery starts
                behind the signs and ends a little below the board (TRI-101) */}
            <div className={`relative flex flex-col gap-2 ${mountain ? "pb-3" : ""}`}>
            {mountain && <MountainScenery shadow={inShadow} themeDay={themeDay} ground={15} className="absolute -top-4 bottom-0 left-1/2 h-[calc(100%+1rem)] w-screen -translate-x-1/2" />}
            {/* Difficulty selector: trail signs on the Mountain theme (TRI-101) */}
            <div className="relative flex justify-center mb-3">
              {mountain ? (
                <RunSigns
                  current={difficulty!}
                  inProgress={progressToday}
                  stats={stats}
                  onChange={changeDifficulty}
                  disabled={isGenerating}
                />
              ) : (
                <DifficultySelector
                  currentDifficulty={difficulty!}
                  inProgress={progressToday}
                  stats={stats}
                  onDifficultyChange={changeDifficulty}
                  disabled={isGenerating}
                />
              )}
            </div>
            
            {loadError && !isGenerating && <div className="relative"><LoadErrorNotice onRetry={retryLoad} /></div>}

            {/* Game board, with the timer and controls in the empty corners beside the
                triangle (TRI-087). On short screens the board shrinks so the number pad
                stays on screen (TRI-058). */}
            <div className="relative flex justify-center">
              <div
                className="@container relative w-full max-w-md"
                style={{ maxWidth: "min(28rem, max(15rem, calc((100dvh - 330px) * 1.15)))" }}
              >
                <div className="absolute left-0 top-0 z-10 flex flex-col items-start gap-2">
                  <TimerButton
                    seconds={elapsedTime}
                    isPaused={isPaused}
                    onTogglePause={togglePause}
                    disabled={isComplete || isViewMode}
                  />
                  {/* Undo sits under the timer, away from the number pad (TRI-052) */}
                  {!isPaused && !isComplete && !isViewMode && (
                    <UndoButton canUndo={canUndo} onUndo={undo} feedback={undoFeedback} />
                  )}
                </div>
                {/* Check and More don't apply while the board is hidden */}
                {!isPaused && (
                <div className="absolute right-0 top-0 z-10">
                  <GameControls
                    showErrors={showErrors}
                    onToggleErrors={toggleErrors}
                    onReset={resetPuzzle}
                    boardTheme={THEME_PICKER_ENABLED ? boardTheme : undefined}
                    onBoardThemeChange={changeBoardTheme}
                    disabled={isGenerating || isComplete || isViewMode}
                  />
                </div>
                )}
                <TridokuBoard
                  cells={cells}
                  selectedCellId={selectedCellId}
                  onCellClick={tapCell}
                  isPaused={isPaused}
                  highlightedValue={highlightedValue}
                  showErrors={showErrors}
                  onResume={togglePause}
                  flash={undoFeedback}
                />
                {/* Christmas: Santa stays by the peak of a finished board, in the
                    space under the timer that Undo leaves (TRI-100) */}
                {isComplete && !finishing && themeDay?.palette === "christmas" && (
                  <div className="santa-hover pointer-events-none absolute left-0 top-12 w-[31%]">
                    <SantaSleigh />
                  </div>
                )}
                {finishing && <MountainFinish key={runKey} run={difficulty ?? "easy"} themeDay={themeDay} onTicket={openTicket} />}
              </div>
            </div>
            </div>

            {/* Mountain: the finished board stays, with your time, Share and Next run (TRI-105) */}
            {isViewMode && mountain && difficulty && (
              <RunCompleteCard
                difficulty={difficulty}
                elapsedTime={elapsedTime}
                stats={stats}
                puzzleDate={puzzleDate}
                getShareText={getShareText}
                onPlayNext={changeDifficulty}
                onShowTicket={() => setShowWin(true)}
              />
            )}
            {/* View mode indicator, with a way back to the result card (TRI-035) */}
            {isViewMode && !mountain && (
              <Notice
                tone="success"
                action={
                  <Button size="sm" onClick={() => setShowWin(true)}>
                    <Share2 aria-hidden="true" />
                    Share result
                  </Button>
                }
              >
                <span className="font-semibold">You completed this puzzle today!</span>
              </Notice>
            )}
            {/* Input mode toggle and number pad */}
            {!isViewMode && (
              <div className="pb-4 space-y-2">
                <div className={mountain ? "flex items-center justify-between gap-3" : "relative flex justify-center"}>
                  {/* The run you're on, beside the switch (TRI-101) */}
                  {mountain && difficulty && (
                    <p className="flex min-w-0 items-center gap-2 font-signage text-[19px] font-extrabold uppercase tracking-[0.04em]">
                      <RunShape run={difficulty} className="size-4" />
                      <span className="truncate">{RUN_CLASS[difficulty]}</span>
                    </p>
                  )}
                  <div className="relative">
                  {showPencilHint && (
                    <button
                      type="button"
                      role="status"
                      onClick={dismissPencilTip}
                      aria-label="Pencil is on: tap a number to add or remove it. Dismiss"
                      className={`absolute bottom-full z-20 mb-2 whitespace-nowrap ${mountain ? "right-0" : "left-1/2 -translate-x-1/2"} rounded-full bg-foreground px-3.5 py-1.5 text-[13px] font-medium text-background shadow-lg motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1`}
                    >
                      Notes on: tap a number to add or remove it{hasKeyboard ? " · P switches" : ""}
                    </button>
                  )}
                  <InputModeToggle
                    mode={inputMode}
                    onModeChange={setInputMode}
                    disabled={isPaused || isComplete}
                  />
                  </div>
                </div>
                <div className="relative">
                {pickCellHint > 0 && (
                  <p
                    key={pickCellHint}
                    role="status"
                    className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background shadow-lg motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95"
                  >
                    Pick a cell first
                  </p>
                )}
                <NumberPad
                  onNumberClick={padDigit}
                  mode={inputMode}
                  onClear={padClear}
                  disabled={isPaused || isComplete || isViewMode}
                  activePencilMarks={
                    inputMode === 'pencil' && selectedCellId
                      ? (() => {
                          const [r, c] = selectedCellId.split('-').map(Number)
                          return cells[r]?.[c]?.pencilMarks || []
                        })()
                      : undefined
                  }
                />
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Modals */}
      <StatsModal
        open={showStats}
        onOpenChange={setShowStats}
        stats={stats}
        mountain={mountain}
      />

      <WinModal
        open={showWin}
        onOpenChange={(open) => (open ? setShowWin(true) : closeTicket())}
        stats={stats}
        difficulty={difficulty || 'medium'}
        elapsedTime={elapsedTime}
        puzzleNumber={puzzleNumber}
        puzzleDate={puzzleDate}
        getShareText={getShareText}
        mountain={mountain}
        onPlayNext={(d) => {
          closeTicket()
          changeDifficulty(d)
        }}
      />

      {/* Floating messages: the backup-puzzle note first, then the Power Cells tip */}
      {showFallbackBanner ? (
        <TipBanner onDismiss={dismissFallbackBanner} autoHideMs={10_000}>
          Today&apos;s puzzle isn&apos;t ready yet, so this is{" "}
          {fallback?.sourceDate ? <>the puzzle from {format(fromDateKey(fallback.sourceDate), "d MMMM")}</> : <>a backup puzzle</>}.
          It still counts toward your streak.
        </TipBanner>
      ) : showPowerTip && !isComplete && !isViewMode ? (
        <TipBanner onDismiss={() => setShowPowerTip(false)} autoHideMs={12_000}>
          Stuck? A digit just outside a region rules out every cell it touches inside it.{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => {
              setShowPowerTip(false)
              openRulesAt("tips", POWER_CELLS_TIP_INDEX)
            }}
          >
            Show me
          </button>
        </TipBanner>
      ) : null}

      <RulesModal
        open={showRules}
        onOpenChange={setShowRules}
        initialTab={rulesView.tab}
        initialStep={rulesView.step}
        firstTime={rulesView.firstTime}
      />

      {!IS_PRODUCTION && (
        <DevTools
          cells={cells}
          difficulty={difficulty}
          isViewMode={isViewMode}
          onReloadPuzzle={generateNewPuzzle}
        />
      )}

      <footer className="text-center pt-4 pb-24 sm:pb-4 px-4 text-xs text-muted-foreground">
        <div className="mb-4 flex flex-wrap items-center justify-center gap-3">
          <KofiWidget />
          <TallyWidget puzzleDate={hasStarted ? puzzleDate : null} difficulty={hasStarted ? difficulty : null} solved={isComplete} />
        </div>
        <p className="mb-2">No sign-up. We count anonymous play statistics to improve the game.</p>
        <span>© {new Date().getFullYear()} Josh Whitney</span>
        <span className="mx-2">·</span>
        <Link href="/how-to-play" className="hover:text-foreground transition-colors">
          How to play
        </Link>
        <span className="mx-2">·</span>
        <Link href="/bts" className="hover:text-foreground transition-colors">
          Behind the Scenes
        </Link>
      </footer>

    </div>
  )
}
