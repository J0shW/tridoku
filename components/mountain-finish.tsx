"use client"

// The Mountain finish (TRI-107, second take, Josh 22 Nov). When you solve a run:
//   0.00 s  the board turns into a snowy mountain: a lit face, a shaded face and a ridge
//   0.35 s  a skier drops from the peak and links two carves down the face, one each way,
//           each throwing a puff of snow (24 Dec: one straight drop was too fast to read)
//   1.80 s  the last turn: they sink and set their edges, carve hard right leaning into the
//           hill, then rise and push off the right of the screen. Snow sprays off the ski tails,
//           building into big round snowballs that fly off the left of the screen
//   2.28 s  the snow swoops back in from the left, a wave across the whole screen
//   2.73 s  the lift ticket springs up as the wave sweeps past it and off to the right
// At Christmas there's no skier (Josh, 24 Dec: with Santa and the star it was too much):
//   0.15 s  Santa crosses the sky to the left, and a star lands on the peak as he passes
//   2.00 s  he comes back along the foot of the mountain and pulls up at the bottom right
//   3.35 s  the snow sweeps in, and the ticket springs up behind it
// Everything moves with transform and opacity only (the Web Animations API), so phones run
// it on the compositor. A tap skips straight to the ticket. Reduced motion never mounts this.

import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { SantaSleigh } from "@/components/santa"
import type { Difficulty } from "@/lib/tridoku"
import type { ThemeDay } from "@/lib/theme-days"

const T = {
  mountainIn: 420,
  skierStart: 350,
  descent: 1450, // peak to the last turn, through two linked carves
  turn: 400, // sink, carve hard right on edge, rise out
  exit: 280, // a fast push off the right of the screen
  spray: 440, // snow flung off the left of the screen
  swoopAfter: 480, // from the start of the turn: the wave comes back as the last spray leaves
  swoop: 1000, // the wave across the screen, left to right
}
// Christmas (TRI-100): Santa's two passes, and when the snow comes in
const SANTA = { size: 132, start: 150, cross: 1700, backAt: 2000, back: 1250, snowAt: 3350 }
const TURN_AT = T.skierStart + T.descent
const SWOOP_AT = TURN_AT + T.swoopAfter
// The ticket springs in this long after the wave starts, while it covers the screen, so its
// tail reveals it
const TICKET_AFTER = T.swoop * 0.45

// Board units: the board is 18 wide, the triangle's base is at y = 15.588
const VB = { x: -0.2, y: -0.2, w: 18.4, h: 15.988 }
type Pt = [number, number]
const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt => {
  const u = 1 - t
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ]
}
type Curve = [Pt, Pt, Pt, Pt]
// The line down: out to the left, a carve back to the right, a carve back to the left, then
// a tight hook right
const PEAK: Pt = [9, 0.55]
const RUN: Curve[] = [
  [PEAK, [8.6, 1.9], [7.5, 2.9], [7.5, 4.5]],
  [[7.5, 4.5], [7.5, 6.3], [11.1, 6.3], [11.1, 8.2]],
  [[11.1, 8.2], [11.1, 10.3], [6.7, 10.6], [7.2, 12.6]],
]
const HOOK: Curve = [[7.2, 12.6], [7.6, 14.2], [9.2, 14.5], [11.2, 14.1]]
// Through the turn the skier slows into the apex as the edges bite, then shoots out
const turnProgress = (s: number) => s + 0.1 * Math.sin(2 * Math.PI * s)


// The run as evenly spaced points, so the skier's speed is set by time and not by the curves
const RUN_POINTS: { p: Pt; d: number }[] = []
for (const curve of RUN)
  for (let i = RUN_POINTS.length ? 1 : 0; i <= 40; i++) {
    const p = bez(...curve, i / 40)
    const last = RUN_POINTS.at(-1)
    RUN_POINTS.push({ p, d: last ? last.d + Math.hypot(p[0] - last.p[0], p[1] - last.p[1]) : 0 })
  }
const RUN_LENGTH = RUN_POINTS[RUN_POINTS.length - 1].d
const HOOK_LENGTH = Array.from({ length: 20 }, (_, i) => [bez(...HOOK, i / 20), bez(...HOOK, (i + 1) / 20)]).reduce(
  (sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]),
  0,
)
/** The point a fraction of the way down the run, by distance */
function runAt(f: number): Pt {
  const d = Math.min(1, Math.max(0, f)) * RUN_LENGTH
  const i = Math.max(1, RUN_POINTS.findIndex((q) => q.d >= d))
  const a = RUN_POINTS[i - 1]
  const b = RUN_POINTS[i]
  const k = (d - a.d) / (b.d - a.d)
  return [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k]
}
// Distance covered by time: pushes off from the peak, then holds a steady speed
const PUSH = 0.35
const covered = (t: number) => (t < PUSH ? (t * t) / (2 * PUSH) : t - PUSH / 2) / (1 - PUSH / 2)
const reached = (f: number) => f * (1 - PUSH / 2) + PUSH / 2
// When each linked carve peaks (as a fraction of the descent), and which way it leaves
const CARVES = [
  { t: reached(RUN_POINTS[40].d / RUN_LENGTH), to: 1 },
  { t: reached(RUN_POINTS[80].d / RUN_LENGTH), to: -1 },
]
const CARVE_HALF = 0.1 // half a carve, as a fraction of the descent

const SNOWBALLS = 80
const FLAKES = 48 // the spray off the skis in the last turn
const PUFF = 14 // the spray off each linked carve

function seeded(seed: number) {
  let t = seed
  return () => {
    t = (t + 0x6d2b79f5) | 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

interface SkierRefs {
  tuckRef: React.Ref<SVGGElement>
  skisRef: React.Ref<SVGGElement>
  bodyRef: React.Ref<SVGGElement>
  carveRef: React.Ref<SVGGElement>
}

/**
 * A skier about 60 px tall, drawn round the feet (17, 30), in two poses. The tuck faces
 * right (flipped to face left). The carve is the turn itself: skis on edge heading down
 * and right toward us, knees and hips driven into the turn, shoulders countered back over
 * the outside ski and the inside pole planting.
 */
function SkierFigure({ tuckRef, skisRef, bodyRef, carveRef }: SkierRefs) {
  const pivot = { transformOrigin: "17px 30px", transformBox: "view-box" } as const
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" overflow="visible" aria-hidden="true" style={{ transform: "scale(1.75)", transformOrigin: "17px 30px" }}>
      <g ref={tuckRef}>
        <g ref={skisRef} style={pivot}>
          <path d="M3 30.5h26.5c1.4 0 2.5-.7 3-1.6" fill="none" stroke="#1c2733" strokeWidth="2" strokeLinecap="round" />
        </g>
        <g ref={bodyRef} style={pivot}>
          {/* legs bent in a tuck */}
          <path d="M13 29.5 16.5 23.5 13.5 19" fill="none" stroke="#24364d" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M19.5 29.5 21.5 23.5 17.5 19" fill="none" stroke="#2c425d" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* jacket, leaning forward */}
          <path d="M12.5 19.5c1-4.4 4.6-7.6 9-8.2l1.6 4.1c-3 1-5.2 3.2-6.2 6.1Z" fill="#d6453a" />
          <path d="M15.2 17.1c1.6-2.2 3.8-3.6 6.4-4.1" fill="none" stroke="#f2f4f7" strokeWidth="1.1" strokeLinecap="round" />
          {/* arm and pole */}
          <path d="M20.5 14.5 25 18.5" fill="none" stroke="#b9372e" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M25 18.5 11 25.5" fill="none" stroke="#5d6b7c" strokeWidth="1" strokeLinecap="round" />
          {/* helmet and goggles */}
          <circle cx="24.6" cy="9.6" r="3.9" fill="#1c2733" />
          <path d="M24.3 9.4h4.3a1 1 0 0 1 1 1v.6a1 1 0 0 1-1 1h-4.3Z" fill="#f2b33d" />
        </g>
      </g>
      <g ref={carveRef} style={{ ...pivot, opacity: 0 }}>
        {/* skis, foreshortened and on edge: tails up and left, tips down and right */}
        <path d="M6.5 27.2 26 31.6c1.3.3 2.2 0 2.7-.8" fill="none" stroke="#1c2733" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M3.8 29.6 22.8 34.2c1.3.3 2.2 0 2.7-.8" fill="none" stroke="#1c2733" strokeWidth="1.9" strokeLinecap="round" />
        {/* inside leg, deeply bent; outside leg long and strong */}
        <path d="M16.8 29.3 21.6 24.4 18.6 19.6" fill="none" stroke="#2c425d" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12.6 31.9 18.4 25.2 16.6 19.6" fill="none" stroke="#24364d" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        {/* torso countered back over the outside ski */}
        <path d="M14.2 20.6c-.6-3.6.4-7 3.2-8.8l3.4 1.4c.8 2.6.4 5.4-1.2 7.6Z" fill="#d6453a" />
        <path d="M15.6 18.6c-.2-2.4.4-4.4 1.8-5.6" fill="none" stroke="#f2f4f7" strokeWidth="1.1" strokeLinecap="round" />
        {/* outside arm out for balance, inside arm planting the pole */}
        <path d="M16.8 13.6 12.4 16.4" fill="none" stroke="#b9372e" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M12.4 16.4 5.4 20.4" fill="none" stroke="#5d6b7c" strokeWidth="1" strokeLinecap="round" />
        <path d="M20.2 13.8 24.4 17.6" fill="none" stroke="#b9372e" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M24.4 17.6 28.6 27.4" fill="none" stroke="#5d6b7c" strokeWidth="1" strokeLinecap="round" />
        {/* looking down the turn */}
        <circle cx="19.4" cy="8.8" r="3.7" fill="#1c2733" />
        <path d="M19.6 8.8h3.4a1 1 0 0 1 1 1v.5a1 1 0 0 1-1 1h-3.4Z" fill="#f2b33d" />
      </g>
    </svg>
  )
}

const FIREWORK_COLOURS = ["#f2b33d", "#ec6fa4", "#2fb8b0"]

interface MountainFinishProps {
  run: Difficulty
  /** TRI-100: Christmas puts a star on the peak and sends Santa past; New Year sets off fireworks */
  themeDay?: ThemeDay | null
  /** Open the ticket; `skipped` when the player tapped to skip */
  onTicket: (skipped: boolean) => void
}

export function MountainFinish({ run, themeDay = null, onTicket }: MountainFinishProps) {
  const christmas = themeDay?.palette === "christmas"
  const newYear = themeDay?.palette === "new-year"
  const rootRef = useRef<HTMLButtonElement>(null)
  const mountainRef = useRef<SVGGElement>(null)
  const trackRefs = useRef<(SVGPathElement | null)[]>([])
  const skierRef = useRef<HTMLDivElement>(null)
  const tuckRef = useRef<SVGGElement>(null)
  const skisRef = useRef<SVGGElement>(null)
  const bodyRef = useRef<SVGGElement>(null)
  const carveRef = useRef<SVGGElement>(null)
  const burstRef = useRef<HTMLDivElement>(null)
  const sprayRef = useRef<HTMLDivElement>(null)
  const starRef = useRef<SVGGElement>(null)
  const santaRef = useRef<HTMLDivElement>(null)
  const fireworksRef = useRef<HTMLDivElement>(null)
  const done = useRef(false)
  const anims = useRef<Animation[]>([])
  const onTicketRef = useRef(onTicket)
  useEffect(() => {
    onTicketRef.current = onTicket
  }, [onTicket])

  useEffect(() => {
    const root = rootRef.current
    const skier = skierRef.current
    const burst = burstRef.current
    const sprayLayer = sprayRef.current
    const santa = santaRef.current
    if (!root || !burst || !sprayLayer) return
    const box = root.getBoundingClientRect()
    const swoopAt = santa ? SANTA.snowAt : SWOOP_AT
    // The skier's layer is fixed to the screen; line it up with the board
    if (skier) {
      skier.style.left = `${box.left}px`
      skier.style.top = `${box.top}px`
    }
    const toPx = ([x, y]: Pt): Pt => [((x - VB.x) / VB.w) * box.width, ((y - VB.y) / VB.h) * box.height]
    const play = (el: Element | null | undefined, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
      if (!el) return
      anims.current.push(el.animate(frames, { fill: "both", ...opts }))
    }

    // 1. The board becomes a mountain
    play(mountainRef.current, [
      { opacity: 0, transform: "scale(1.035)" },
      { opacity: 1, transform: "scale(1)" },
    ], { duration: T.mountainIn, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" })

    // 2. The skier (not at Christmas: nothing is drawn, so these have nothing to move).
    // The line, sampled so speed, pose and lean can be shaped frame by frame
    const exitX = window.innerWidth - box.left + 60
    const total = T.descent + T.turn + T.exit
    type Pose = { tuck: number; ski: number; lean: number; sink: number; carveLean: number; carveSink: number }
    const states: { at: number; p: Pt; flip: number; scale: number; pose: Pose }[] = []
    const tuck = (ski: number, lean: number, sink = 1): Pose => ({ tuck: 1, ski, lean, sink, carveLean: 0, carveSink: 1 })
    const carve = (lean: number, sink: number): Pose => ({ tuck: 0, ski: 0, lean: 0, sink: 1, carveLean: lean, carveSink: sink })
    // Down the face: a tuck along the line, and at each bend a carve on edge, leaning in.
    // The skier faces the way they're travelling and swaps over as each carve starts.
    const N = 58
    let lastSki = 0
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const f = covered(t)
      const p = toPx(runAt(f))
      const a = toPx(runAt(f - 0.01))
      const b = toPx(runAt(f + 0.01))
      const slope = (Math.atan2(b[1] - a[1], Math.abs(b[0] - a[0]) + 0.001) * 180) / Math.PI
      lastSki = Math.min(50, slope * 0.75)
      let flip = -1
      let pose = tuck(lastSki, 10)
      for (const c of CARVES) {
        const k = (t - c.t) / CARVE_HALF
        if (k > -1) flip = c.to
        if (Math.abs(k) < 1) {
          const bite = Math.cos((Math.PI / 2) * k)
          pose = carve(4 + 12 * bite, 0.96 - 0.1 * bite)
        }
      }
      states.push({ at: t * T.descent, p, flip, scale: 0.85 + 0.15 * t, pose })
    }
    // The turn. First the skier sinks and sets the edges (still facing left), then carves
    // round on edge, leaning in, then rises and points the skis off to the right.
    const footAt = (s: number): Pt => {
      const p = toPx(bez(...HOOK, turnProgress(s)))
      return [box.left + p[0], box.top + p[1]]
    }
    const TN = 14
    for (let i = 1; i <= TN; i++) {
      const s = i / TN
      const p = toPx(bez(...HOOK, turnProgress(s)))
      const at = T.descent + s * T.turn
      let flip = 1
      let pose: Pose
      if (s < 0.2) {
        const k = s / 0.2
        flip = -1
        pose = tuck(lastSki + 8 * k, 14 + 8 * k, 1 - 0.12 * k)
      } else if (s < 0.78) {
        const k = (s - 0.2) / 0.58
        const bite = Math.sin(Math.PI * k)
        pose = carve(4 + 14 * bite, 0.94 - 0.1 * bite)
      } else {
        const k = (s - 0.78) / 0.22
        pose = tuck(-4 * k, -12 + 6 * k, 0.9 + 0.1 * k)
      }
      states.push({ at, p, flip, scale: 1, pose })
    }
    // Exit: off the right of the screen in a tuck, still accelerating
    const end = toPx(HOOK[3])
    for (let i = 1; i <= 5; i++) {
      const s = i / 5
      const k = Math.pow(s, 1.1)
      states.push({ at: T.descent + T.turn + s * T.exit, p: [end[0] + (exitX - end[0]) * k, end[1] - 8 * k], flip: 1, scale: 1, pose: tuck(-4, -6 + 4 * s) })
    }
    // Pose changes and flips are instant: hold the old pose until just before the new one
    const frames: Keyframe[] = []
    const tuckF: Keyframe[] = []
    const skis: Keyframe[] = []
    const body: Keyframe[] = []
    const carveF: Keyframe[] = []
    const emit = (st: (typeof states)[number], at: number) => {
      const o = at / total
      frames.push({ offset: o, transform: `translate(${st.p[0] - 17}px, ${st.p[1] - 30}px) scale(${st.flip * st.scale}, ${st.scale})` })
      tuckF.push({ offset: o, opacity: st.pose.tuck })
      carveF.push({ offset: o, opacity: 1 - st.pose.tuck, transform: `rotate(${st.pose.carveLean}deg) scale(1, ${st.pose.carveSink})` })
      skis.push({ offset: o, transform: `rotate(${st.pose.ski}deg)` })
      body.push({ offset: o, transform: `rotate(${st.pose.lean}deg) scale(1, ${st.pose.sink})` })
    }
    states.forEach((st, i) => {
      const prev = states[i - 1]
      if (prev && (prev.flip !== st.flip || prev.pose.tuck !== st.pose.tuck)) emit({ ...prev, p: st.p }, st.at - 6)
      emit(st, st.at)
    })
    const timing = { duration: total, delay: T.skierStart }
    // The last frame matters: without it the browser fades back to the element's own opacity, 0
    play(skier, [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 1, offset: 1 }], timing)
    play(skier?.firstElementChild, frames, timing)
    play(tuckRef.current, tuckF, timing)
    play(carveRef.current, carveF, timing)
    play(skisRef.current, skis, timing)
    play(bodyRef.current, body, timing)

    // The tracks carve in behind the skier, in step with them: down the run, then the turn
    const down = RUN_LENGTH / (RUN_LENGTH + HOOK_LENGTH)
    const runShare = T.descent / (T.descent + T.turn)
    const drawn: Keyframe[] = []
    for (let i = 0; i <= 12; i++) drawn.push({ offset: (i / 12) * runShare, strokeDashoffset: 1 - covered(i / 12) * down })
    for (let i = 1; i <= 8; i++) drawn.push({ offset: runShare + (i / 8) * (1 - runShare), strokeDashoffset: (1 - turnProgress(i / 8)) * (1 - down) })
    for (const path of trackRefs.current) play(path, drawn, { duration: T.descent + T.turn, delay: T.skierStart })

    // 3. The snow. As the edges bite, snow sprays off the tails of the skis, away from the
    // turn: up and to the left. Through the carve it builds into big snowballs that fly off
    // the left of the screen. Then they swoop back in as one wave, left to right, in front
    // of everything, and the ticket appears behind its tail.
    const W = window.innerWidth
    const H = window.innerHeight
    const rand = seeded(11)
    const at = (x: number, y: number, size: number, scale: number) =>
      `translate(${x - size / 2}px, ${y - size / 2}px) scale(${scale})`
    // Where the spray leaves the skis at a point in the turn, and which way it flies: back
    // against the direction of travel, and out to the left
    const unit = box.width / 360
    const sprayFrom = (s: number) => {
      const [fx, fy] = footAt(s)
      const [nx, ny] = footAt(Math.min(1, s + 0.03))
      const len = Math.hypot(nx - fx, ny - fy) || 1
      const back: Pt = [-(nx - fx) / len, -(ny - fy) / len]
      const dir: Pt = [back[0] * 0.45 - 0.85, back[1] * 0.45 - 0.55]
      const dl = Math.hypot(dir[0], dir[1])
      // From the tails: a little behind and below the feet
      return { x: fx + back[0] * 14 * unit, y: fy + 4 * unit, dir: [dir[0] / dl, dir[1] / dl] as Pt }
    }
    const turnAt = (s: number) => TURN_AT + s * T.turn

    // The spray off the skis: small, fast and short-lived, the most at the apex
    const throwFlake = (flake: HTMLElement, { x, y, dir }: { x: number; y: number; dir: Pt }, start: number) => {
      const size = (5 + rand() * 12) * unit
      flake.style.width = flake.style.height = `${size}px`
      const angle = Math.atan2(dir[1], dir[0]) + (rand() - 0.5) * 0.9
      const speed = (260 + rand() * 420) * unit // px per second
      const life = 0.32 + rand() * 0.26
      const gravity = 1100 * unit
      const kf: Keyframe[] = []
      for (let i = 0; i <= 5; i++) {
        const k = i / 5
        const t = k * life
        kf.push({
          offset: k,
          transform: at(x + Math.cos(angle) * speed * t, y + Math.sin(angle) * speed * t + 0.5 * gravity * t * t, size, 0.5 + 0.8 * k),
          opacity: k === 0 ? 0.95 : 0.95 * (1 - k * k),
        })
      }
      // Hidden until it's thrown (no backwards fill)
      anims.current.push(flake.animate(kf, { duration: life * 1000, delay: start, easing: "cubic-bezier(0.2, 0.6, 0.4, 1)", fill: "forwards" }))
    }
    const flakes = Array.from(sprayLayer.children) as HTMLElement[]
    flakes.slice(0, FLAKES).forEach((flake) => {
      const s = 0.14 + 0.86 * ((rand() + rand()) / 2)
      throwFlake(flake, sprayFrom(s), turnAt(s))
    })
    // Each linked carve throws a puff to the outside of its bend. Its own random numbers, so
    // the last turn and the wave stay as they were
    const puffRand = seeded(23)
    flakes.slice(FLAKES).forEach((flake, i) => {
      const c = CARVES[Math.floor(i / PUFF)]
      const t = c.t + (puffRand() - 0.35) * CARVE_HALF
      const [px, py] = toPx(runAt(covered(t)))
      const from = { x: box.left + px - c.to * 12 * unit, y: box.top + py + 2 * unit, dir: [-c.to * 0.9, -0.3] as Pt }
      throwFlake(flake, from, T.skierStart + t * T.descent)
    })

    const balls = Array.from(burst.children) as HTMLElement[]
    const band = W * 1.5 // how deep the wave is, front to tail
    balls.forEach((ball) => {
      const size = Math.max(W, H) * (0.08 + rand() * 0.13)
      ball.style.width = ball.style.height = `${size}px`

      // Spray: thrown off the skis from the apex of the turn on, a fast fling up and to the
      // left, arcing off screen and growing as it nears us
      const from = 0.3 + 0.62 * rand()
      const { x: ox, y: oy, dir } = sprayFrom(from)
      const ex = -size * 0.6 - rand() * W * 0.3
      const ey = oy - H * (rand() * 0.7 - 0.1)
      const reach = Math.min(ox - ex, W * 0.5) * (0.25 + rand() * 0.2)
      const cx = ox + dir[0] * reach
      const cy = Math.min(oy + dir[1] * reach, ey) - H * (0.05 + rand() * 0.15)
      const spray: Keyframe[] = []
      for (let i = 0; i <= 6; i++) {
        const s = i / 6
        const u = 1 - s
        const x = u * u * ox + 2 * u * s * cx + s * s * ex
        const y = u * u * oy + 2 * u * s * cy + s * s * ey
        spray.push({ offset: s, transform: at(x, y, size, 0.05 + 0.77 * s), opacity: s === 0 ? 0 : 1 })
      }
      const sprayDelay = turnAt(from)
      const sprayFor = T.spray - rand() * 120
      if (!santa) play(ball, spray, { duration: sprayFor, delay: sprayDelay, easing: "cubic-bezier(0.15, 0.7, 0.4, 1)" })

      // Swoop: back in from the left as a wave that fills the screen, then away to the right.
      // Every ball travels the same distance, so the wave holds its shape; the middle leads,
      // giving the front a bow, and the whole wave rises in a gentle arc as it crosses.
      const lane = -0.06 * H + rand() * 1.12 * H
      const depth = rand() * band
      const x0 = -size / 2 - depth - 10
      const x1 = x0 + W + band + size + 60
      const lead = (Math.abs(lane - H / 2) / H) * 140
      const swoop: Keyframe[] = []
      for (let i = 0; i <= 10; i++) {
        const s = i / 10
        const x = x0 + (x1 - x0) * s
        const y = lane - H * 0.07 * Math.sin(Math.PI * s)
        swoop.push({ offset: s, transform: at(x, y, size, 0.9 + 0.15 * Math.sin(Math.PI * s)), opacity: 1 })
      }
      anims.current.push(
        // Never before this ball's own spray has left the screen
        ball.animate(swoop, { duration: T.swoop, delay: santa ? swoopAt + lead : Math.max(swoopAt + lead, sprayDelay + sprayFor + 16), easing: "cubic-bezier(0.3, 0.15, 0.4, 1)", fill: "forwards" }),
      )
    })

    // 4. Theme day extras (TRI-100), before the snow
    // Christmas: Santa crosses in front of the mountain, and as he passes the peak a star
    // drops onto it (the board is the tree)
    play(starRef.current, [
      { transform: "translateY(-2.6px) scale(0)", opacity: 0 },
      { transform: "translateY(0.2px) scale(1.25)", opacity: 1, offset: 0.6 },
      { transform: "translateY(0) scale(1)", opacity: 1 },
    ], { duration: 520, delay: 800, easing: "cubic-bezier(0.3, 1.4, 0.5, 1)" })
    if (santa) {
      const { size } = SANTA
      santa.style.width = `${size}px`
      const W = window.innerWidth
      const total = SANTA.back + SANTA.backAt - SANTA.start
      const sf: Keyframe[] = []
      // Out: across the sky, right to left, in a gentle arc
      const high = Math.max(56, box.top + box.height * 0.2)
      for (let i = 0; i <= 8; i++) {
        const k = i / 8
        const x = W + 20 - k * (W + size + 40)
        sf.push({ offset: (k * SANTA.cross) / total, transform: `translate(${x}px, ${high - Math.sin(Math.PI * k) * 26 - k * 10}px) rotate(${-4 + 8 * k}deg) scaleX(1)` })
      }
      // Back: turned round, just below the board, slowing to a stop at the bottom right
      const low = box.bottom + 2
      const x0 = -size - 20
      const x1 = box.right - size
      for (let i = 0; i <= 12; i++) {
        const k = i / 12
        const eased = 1 - Math.pow(1 - k, 2.2)
        // The nose lifts as he brakes, then settles
        const brake = Math.sin(Math.PI * Math.max(0, (k - 0.55) / 0.45)) * -5
        sf.push({ offset: Math.min(1, (SANTA.backAt - SANTA.start + k * SANTA.back) / total), transform: `translate(${x0 + (x1 - x0) * eased}px, ${low - Math.sin(Math.PI * 2 * k) * 4 * (1 - k)}px) rotate(${brake}deg) scaleX(-1)` })
      }
      play(santa, sf, { duration: total, delay: SANTA.start })
      // At night the snowy face needs him dark, but the page below it needs him light. He
      // changes while he's off screen
      if (document.documentElement.classList.contains("dark"))
        play(santa.firstElementChild, [{ color: "#24364d" }, { color: "#c9d6e6" }], { duration: 1, delay: SANTA.backAt - 50 })
      // Gone under the snow: from here he's on the ticket
      play(santa, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, delay: swoopAt + TICKET_AFTER })
    }
    // New Year: three bursts of fireworks over the peak
    const fw = fireworksRef.current
    if (fw) {
      const bursts = Array.from(fw.children) as HTMLElement[]
      const spots: [number, number, number][] = [[0.5, -0.02, 380], [0.22, 0.14, 680], [0.8, 0.08, 940]]
      bursts.forEach((burstEl, b) => {
        const [fx, fy, at] = spots[b]
        const cx = box.left + box.width * fx
        const cy = box.top + box.height * fy
        const sparks = Array.from(burstEl.children) as HTMLElement[]
        const reach = Math.min(window.innerWidth, 480) * 0.18
        const fwRand = seeded(40 + b)
        sparks.forEach((spark, i) => {
          // Uneven, like a real shell: each spark flies its own distance, then droops and fades
          const a = (i / sparks.length) * Math.PI * 2 + fwRand() * 0.5
          const r = reach * (0.5 + fwRand() * 0.5)
          const dx = Math.cos(a) * r
          const dy = Math.sin(a) * r
          const life = 950 + fwRand() * 350
          play(spark, [
            { transform: `translate(${cx}px, ${cy}px) scale(0.4)`, opacity: 0 },
            { transform: `translate(${cx + dx * 0.7}px, ${cy + dy * 0.7}px) scale(1.1)`, opacity: 1, offset: 0.18 },
            { transform: `translate(${cx + dx}px, ${cy + dy + reach * 0.12}px) scale(0.8)`, opacity: 0.9, offset: 0.45 },
            { transform: `translate(${cx + dx * 1.08}px, ${cy + dy + reach * 0.55}px) scale(0.3)`, opacity: 0 },
          ], { duration: life, delay: at + fwRand() * 40, easing: "cubic-bezier(0.1, 0.7, 0.4, 1)" })
        })
      })
    }

    const t = setTimeout(() => {
      if (done.current) return
      done.current = true
      onTicketRef.current(false)
    }, swoopAt + TICKET_AFTER)
    const all = anims.current
    return () => {
      clearTimeout(t)
      all.forEach((a) => a.cancel())
    }
  }, [])

  const skip = () => {
    if (done.current) return
    done.current = true
    // Jump everything to its end: the mountain stays, the skier and snow are gone
    anims.current.forEach((a) => a.finish())
    if (burstRef.current) burstRef.current.style.display = "none"
    if (sprayRef.current) sprayRef.current.style.display = "none"
    if (santaRef.current) santaRef.current.style.display = "none"
    if (fireworksRef.current) fireworksRef.current.style.display = "none"
    if (skierRef.current) skierRef.current.style.display = "none"
    onTicketRef.current(true)
  }

  return (
    <button
      ref={rootRef}
      type="button"
      onClick={skip}
      tabIndex={-1}
      aria-label="Skip to your result"
      className="mountain-finish absolute inset-0 z-20 cursor-pointer"
      data-run={run}
    >
      <svg viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="mf-lit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--mf-snow-top)" />
            <stop offset="1" stopColor="var(--mf-snow-base)" />
          </linearGradient>
          <linearGradient id="mf-shade" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--mf-shade-top)" />
            <stop offset="1" stopColor="var(--mf-shade-base)" />
          </linearGradient>
        </defs>
        <g ref={mountainRef} style={{ transformOrigin: "9px 15.6px", transformBox: "view-box" }}>
          {/* Lit face, shaded face, and the ridge between */}
          <polygon points="-0.15,15.7 9,-0.25 10.9,15.7" fill="url(#mf-lit)" />
          <polygon points="9,-0.25 18.15,15.7 10.9,15.7" fill="url(#mf-shade)" />
          <path d="M9 -0.25 9.6 3.4 9.3 6.2 10.1 9.6 9.9 12.4 10.9 15.7" fill="none" stroke="var(--mf-ridge)" strokeWidth="0.09" strokeLinejoin="round" />
          {/* A crisp outline, so the peak stands clear of the hills behind */}
          <polygon points="-0.15,15.7 9,-0.25 18.15,15.7" fill="none" stroke="var(--mf-edge)" strokeWidth="0.1" strokeLinejoin="round" />
          {/* Wind-carved snow, catching the light */}
          <g fill="none" stroke="var(--mf-ridge)" strokeWidth="0.07" strokeLinecap="round" opacity="0.55">
            <path d="M5.4 9.4q1.4-.5 2.8-.1" />
            <path d="M3.2 13q1.8-.6 3.6-.1" />
            <path d="M11.8 7.2q1.2-.4 2.2 0" />
            <path d="M13.2 11.6q1.6-.5 3 .1" />
            <path d="M8.2 4.6q.9-.3 1.6 0" />
          </g>
          {/* Two ski tracks, carved in as the skier passes */}
          {!christmas && [-0.12, 0.12].map((o, i) => (
            <path
              key={o}
              ref={(el) => {
                trackRefs.current[i] = el
              }}
              d={
                `M${PEAK[0] + o} ${PEAK[1]}` +
                RUN.map(([, a, b, c]) => `C${a[0] + o} ${a[1]} ${b[0] + o} ${b[1]} ${c[0] + o} ${c[1]}`).join("") +
                `C${HOOK[1][0] + o} ${HOOK[1][1] + o} ${HOOK[2][0]} ${HOOK[2][1] + o} ${HOOK[3][0]} ${HOOK[3][1] + o}`
              }
              pathLength={1}
              fill="none"
              stroke="var(--mf-track)"
              strokeWidth="0.075"
              strokeLinecap="round"
              strokeDasharray="1"
              strokeDashoffset="1"
            />
          ))}
          {christmas && (
            // A star on top of the tree, landing at the peak
            <g ref={starRef} style={{ transformOrigin: "9px -0.25px", transformBox: "view-box", opacity: 0 }}>
              <path
                d="M9 -1.55 9.36 -0.62 10.35 -0.58 9.58 0.04 9.84 1 9 0.45 8.16 1 8.42 0.04 7.65 -0.58 8.64 -0.62Z"
                fill="#f2b33d"
                stroke="#b8801f"
                strokeWidth="0.08"
                strokeLinejoin="round"
              />
            </g>
          )}
        </g>
      </svg>
      {typeof document !== "undefined" &&
        createPortal(
          <>
            {christmas && (
              <div ref={santaRef} className="finish-santa" aria-hidden="true">
                <SantaSleigh />
              </div>
            )}
            {newYear && (
              <div ref={fireworksRef} className="finish-fireworks" aria-hidden="true">
                {FIREWORK_COLOURS.map((colour) => (
                  <div key={colour}>
                    {Array.from({ length: 24 }, (_, i) => (
                      <span key={i} className="firework-spark" style={{ background: colour, color: colour }} />
                    ))}
                  </div>
                ))}
              </div>
            )}
            <div ref={sprayRef} className="snow-burst" aria-hidden="true">
              {!christmas && Array.from({ length: FLAKES + PUFF * CARVES.length }, (_, i) => (
                <span key={i} className="snowball ski-spray" />
              ))}
            </div>
            <div ref={burstRef} className="snow-burst" aria-hidden="true">
              {Array.from({ length: SNOWBALLS }, (_, i) => (
                <span key={i} className="snowball" />
              ))}
            </div>
            {/* The skier rides in front of the snow, so the turn and the exit stay visible */}
            {!christmas && (
              <div ref={skierRef} className="finish-skier" style={{ opacity: 0 }} aria-hidden="true">
                <div style={{ willChange: "transform", transformOrigin: "17px 30px" }}>
                  <SkierFigure tuckRef={tuckRef} skisRef={skisRef} bodyRef={bodyRef} carveRef={carveRef} />
                </div>
              </div>
            )}
          </>,
          document.body,
        )}
    </button>
  )
}
