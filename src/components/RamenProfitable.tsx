import type React from 'react'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { trackEvent } from '../analytics'
import type {
  GameEvent,
  GameState,
  Grade,
  LogEntry,
  Mode,
  Rng,
  RunOutcome,
  SeededRng,
  WorkingState,
} from '../lib/engine'
import {
  ACHIEVEMENTS,
  ACTIONS,
  clamp,
  dailyModeId,
  dailyNumber,
  dailySeed,
  defaultRng,
  doActionEffects,
  endOfWeek,
  fmt,
  gradeForWin,
  MODES,
  makeSeededRng,
  PRICE,
  pickEvent,
  runTitle,
  START,
  sparkline,
} from '../lib/engine'
import { AUTHOR_URL, CHANGELOG_HREF, GUIDE_HREF, REPOSITORY_URL, SAY42_URL, SHARE_URL } from '../lib/site'

// ───────────────────────── design tokens ─────────────────────────
const C = {
  red: '#E63312',
  redDark: '#B22409',
  gold: '#FFB81C',
  goldSoft: '#FFE3A1',
  ink: '#2B1D14',
  inkSoft: '#6E5B4E',
  broth: '#FFF8EE',
  card: '#FFFFFF',
  green: '#1A7A4C',
  greenSoft: '#E2F3E9',
  badSoft: '#FCE5E0',
  vc: '#3D2FA0',
  vcSoft: '#E8E5FA',
}

const font = {
  display: "'Archivo Black','Arial Black',system-ui,sans-serif",
  body: "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif",
  mono: "ui-monospace,'SF Mono',Menlo,Consolas,monospace",
}

interface PendingEvent {
  ev: GameEvent
  interim: WorkingState
  actionLog: LogEntry
}

const startLog = (name?: string): LogEntry[] => [
  {
    w: 0,
    t: name
      ? `You quit your job. ${name} is born: a laptop, a cupboard full of ramen, and a dream. Good luck.`
      : 'You quit your job. A laptop, a cupboard full of ramen, and a dream. Good luck.',
    k: 'info',
  },
]

// ─────────── startup name (Lens of Character — the run card needs a protagonist) ───────────
const NAME_KEY = 'ramen-name-v1'
const NAME_MAX = 24
const NAME_PREFIXES = [
  'Taco',
  'Ramen',
  'Pixel',
  'Churn',
  'Loop',
  'Ship',
  'Pivot',
  'Snack',
  'Drift',
  'Fork',
  'Brew',
  'Yak',
  'Noodle',
  'Crunch',
  'Mood',
  'Quark',
]
const NAME_SUFFIXES = [
  'ly',
  'Stack',
  'Hub',
  'Flow',
  'Base',
  'Kit',
  'Deck',
  'Nest',
  'Shift',
  'Lab',
  'Pulse',
  'Forge',
  'OS',
  'HQ',
  '.io',
  'Sync',
]
// UI-only randomness — never touches the seeded game rng.
const generateName = () =>
  NAME_PREFIXES[Math.floor(Math.random() * NAME_PREFIXES.length)] +
  NAME_SUFFIXES[Math.floor(Math.random() * NAME_SUFFIXES.length)]

// ─────────── daily streak ───────────
// Bumped when a daily run STARTS (same semantics as the attempt lock).
// Soft, localStorage-only, same as everything else here.
const STREAK_KEY = 'ramen-streak-v1'
interface StreakRec {
  lastN: number
  streak: number
}
const readStreak = (): StreakRec | null => {
  if (typeof window === 'undefined') return null
  try {
    const p: unknown = JSON.parse(localStorage.getItem(STREAK_KEY) ?? 'null')
    return p !== null &&
      typeof p === 'object' &&
      typeof (p as StreakRec).lastN === 'number' &&
      typeof (p as StreakRec).streak === 'number'
      ? (p as StreakRec)
      : null
  } catch {
    return null
  }
}
// Returns the streak including today's daily.
const bumpStreak = (n: number): number => {
  const rec = readStreak()
  if (rec && rec.lastN === n) return rec.streak
  const streak = rec && rec.lastN === n - 1 ? rec.streak + 1 : 1
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastN: n, streak }))
  } catch {
    // storage blocked — streaks just don't persist
  }
  return streak
}
// Streak still alive today (played today, or yesterday and today is pending).
const aliveStreak = (todayN: number): number => {
  const rec = readStreak()
  if (!rec) return 0
  return rec.lastN === todayN || rec.lastN === todayN - 1 ? rec.streak : 0
}

const ACH_KEY = 'ramen-achievements-v1'
const readAchievements = (): string[] => {
  if (typeof window === 'undefined') return []
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(ACH_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

// localStorage as an external store (keeps React in sync with storage).
// getSnapshot must return a referentially stable value, so cache by raw string.
const NO_ACHIEVEMENTS: string[] = []
let achCacheRaw: string | null = null
let achCache: string[] = NO_ACHIEVEMENTS
const subscribeAchievements = (cb: () => void) => {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}
const getAchievementsSnapshot = (): string[] => {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(ACH_KEY)
  } catch {
    raw = null
  }
  if (raw !== achCacheRaw) {
    achCacheRaw = raw
    achCache = readAchievements()
  }
  return achCache
}
const getAchievementsServerSnapshot = (): string[] => NO_ACHIEVEMENTS

// lifetime loss counter — gates the cheat-code hint on the lost screen
const LOSS_KEY = 'ramen-losses-v1'
const bumpLossCount = (): number => {
  if (typeof window === 'undefined') return 0
  try {
    const n = (parseInt(localStorage.getItem(LOSS_KEY) ?? '0', 10) || 0) + 1
    localStorage.setItem(LOSS_KEY, String(n))
    return n
  } catch {
    return 0
  }
}

// ─────────── daily challenge record ───────────
// Soft one-attempt-per-day lock (Wordle-style — clearing localStorage bypasses
// it, by design). outcome === null means started but not finished.
const DAILY_KEY = 'ramen-daily-v1'
interface DailyRecord {
  n: number
  outcome: RunOutcome | null
  week?: number
  grade?: Grade | null
}
const writeDaily = (rec: DailyRecord) => {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(rec))
  } catch {
    // storage blocked — the daily just won't lock
  }
}
// Same external-store pattern as achievements above.
let dailyCacheRaw: string | null = null
let dailyCache: DailyRecord | null = null
const getDailySnapshot = (): DailyRecord | null => {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(DAILY_KEY)
  } catch {
    raw = null
  }
  if (raw !== dailyCacheRaw) {
    dailyCacheRaw = raw
    try {
      const p: unknown = raw ? JSON.parse(raw) : null
      dailyCache =
        p !== null && typeof p === 'object' && typeof (p as DailyRecord).n === 'number' ? (p as DailyRecord) : null
    } catch {
      dailyCache = null
    }
  }
  return dailyCache
}
const getDailyServerSnapshot = (): DailyRecord | null => null

// Player's local date as YYYY-MM-DD — the daily rolls over at local midnight.
const localDateStr = () => {
  const d = new Date()
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const GRADE_COLOR: Record<Grade, string> = {
  S: C.ink, // sits on a gold tile: gold text on broth is unreadable
  A: C.green,
  B: C.vc,
  C: C.inkSoft,
  D: C.red,
}
const GRADE_FLAVOR: Record<Grade, string> = {
  S: 'speedrun legend',
  A: 'ahead of the curve',
  B: 'solid founder',
  C: 'it counts',
  D: 'a win is a win',
}

// ───────────────────────── UI bits ─────────────────────────
interface StatProps {
  label: string
  value: string | number
  sub?: string
  color?: string
}

function Stat({ label, value, sub, color }: StatProps) {
  return (
    <div
      style={{
        background: C.card,
        borderRadius: 10,
        padding: '8px 10px',
        border: `2px solid ${C.ink}`,
        boxShadow: `2px 2px 0 ${C.ink}`,
      }}
    >
      <div
        style={{
          fontSize: '0.6875rem',
          fontWeight: 700,
          letterSpacing: 0.8,
          textTransform: 'uppercase',
          color: C.inkSoft,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: font.mono,
          fontSize: '1.0625rem',
          fontWeight: 700,
          color: color || C.ink,
          lineHeight: 1.2,
        }}
      >
        {value}
      </div>
      {sub && <div style={{ fontSize: '0.6875rem', color: C.inkSoft }}>{sub}</div>}
    </div>
  )
}

interface BarProps {
  label: string
  value: number
  color: string
  animate?: boolean
}

function Bar({ label, value, color, animate = true }: BarProps) {
  return (
    <div style={{ flex: 1, minWidth: 90 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.6875rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: 0.6,
          color: C.inkSoft,
          marginBottom: 2,
        }}
      >
        <span>{label}</span>
        <span style={{ fontFamily: font.mono }}>{Math.round(value)}</span>
      </div>
      <div
        style={{
          height: 8,
          background: '#EFE4D4',
          borderRadius: 99,
          border: `1.5px solid ${C.ink}`,
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${clamp(value, 0, 100)}%`,
            background: color,
            borderRadius: 99,
            transition: animate ? 'width .4s' : 'none',
          }}
        />
      </div>
    </div>
  )
}

interface RamenShelfProps {
  weeksLeft: number
  profitable: boolean
}

function RamenShelf({ weeksLeft, profitable }: RamenShelfProps) {
  const cups = 12
  const filled = profitable ? cups : clamp(Math.ceil((weeksLeft / 52) * cups), 0, cups)
  return (
    <div
      style={{
        background: C.card,
        border: `2px solid ${C.ink}`,
        boxShadow: `2px 2px 0 ${C.ink}`,
        borderRadius: 12,
        padding: '10px 12px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 6,
        }}
      >
        <span
          style={{
            fontSize: '0.6875rem',
            fontWeight: 700,
            letterSpacing: 0.8,
            textTransform: 'uppercase',
            color: C.inkSoft,
          }}
        >
          Runway · the ramen shelf
        </span>
        <span
          style={{
            fontFamily: font.mono,
            fontSize: '0.75rem',
            fontWeight: 700,
            color: profitable ? C.green : weeksLeft < 8 ? C.redDark : C.ink,
          }}
        >
          {profitable
            ? '∞ RAMEN PROFITABLE'
            : weeksLeft >= 99
              ? 'cash-flow positive'
              : `≈ ${Math.max(0, Math.floor(weeksLeft))} wks`}
        </span>
      </div>
      <div
        aria-hidden="true"
        style={{
          display: 'flex',
          gap: 2,
          fontSize: 'min(1.25rem, 4.6vw)',
          filter: profitable ? 'drop-shadow(0 0 6px #FFB81C)' : 'none',
        }}
      >
        {Array.from({ length: cups }).map((_, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: static or front-only-growing lists that are never reordered in place
            key={i}
            style={{
              opacity: i < filled ? 1 : 0.18,
              transition: 'opacity .4s',
            }}
          >
            🍜
          </span>
        ))}
      </div>
    </div>
  )
}

// ───────────────────────── hero demo card ─────────────────────────
// The splash-screen game widget cycles through a scripted mini-run so the
// landing demo reads as a live game, not a screenshot. Pure theatre — none
// of this touches the engine. Frame 0 must match the SSR'd markup.
const HERO_FRAMES = [
  {
    wk: 23,
    mrr: '$1,247',
    shelf: 5,
    bars: [45, 62, 58, 34],
    k: 'bad',
    log: '🔥 Your server falls over at 2am. Users are tweeting screenshots…',
  },
  {
    wk: 24,
    mrr: '$1,334',
    shelf: 5,
    bars: [28, 64, 58, 46],
    k: 'good',
    log: '🚀 Update shipped. +9 users, +3 paying. The changelog tweet got 11 likes.',
  },
  {
    wk: 25,
    mrr: '$1,189',
    shelf: 4,
    bars: [41, 64, 58, 42],
    k: 'bad',
    log: '📉 Churn wave: 5 customers cancelled. One left feedback: “cool but I forgot it existed.”',
  },
  {
    wk: 26,
    mrr: '$1,218',
    shelf: 4,
    bars: [31, 66, 67, 40],
    k: 'info',
    log: '💬 6 user conversations. One person described a problem you’d never considered.',
  },
  {
    wk: 27,
    mrr: '$1,479',
    shelf: 6,
    bars: [38, 68, 67, 58],
    k: 'good',
    log: '🎙️ A niche podcast has you on to talk about your journey. Signups trickle in for days.',
  },
]
const HERO_BAR_META = [
  { label: 'Energy', color: C.gold },
  { label: 'Product', color: C.red },
  { label: 'Insight', color: C.green },
  { label: 'Hype', color: '#7A4AE2' },
]
const HERO_LOG_BG: Record<string, string> = {
  bad: C.badSoft,
  good: C.greenSoft,
  info: C.broth,
}

// Under reduced motion the demo starts paused; the toggle can still play it,
// and frames then swap instantly.
const REDUCED_MQ = '(prefers-reduced-motion: reduce)'
const subscribeReducedMotion = (cb: () => void) => {
  const mq = window.matchMedia(REDUCED_MQ)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const getReducedMotion = () => window.matchMedia(REDUCED_MQ).matches
const getReducedMotionServer = () => false

function HeroDemoCard() {
  const [frame, setFrame] = useState(0)
  const reduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, getReducedMotionServer)
  // null = the player has not touched the toggle, so follow their motion preference
  const [paused, setPaused] = useState<boolean | null>(null)
  const playing = !(paused ?? reduced)
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setFrame((x) => (x + 1) % HERO_FRAMES.length), 4000)
    return () => clearInterval(id)
  }, [playing])
  const f = HERO_FRAMES[frame]
  return (
    <div className="rp-hero-card">
      <div
        aria-hidden="true"
        className="rp-hero-float"
        style={{
          animationPlayState: playing ? 'running' : 'paused',
          background: C.broth,
          border: `3px solid ${C.ink}`,
          borderRadius: 16,
          boxShadow: `10px 10px 0 ${C.ink}`,
          padding: '16px 18px',
          display: 'flex',
          flexDirection: 'column',
          textAlign: 'left',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              background: C.gold,
              color: C.ink,
              border: `2px solid ${C.ink}`,
              borderRadius: 99,
              padding: '3px 12px',
              fontFamily: font.display,
              fontSize: '0.8125rem',
              transform: 'rotate(-3deg)',
              boxShadow: `2px 2px 0 ${C.ink}`,
            }}
          >
            WK {f.wk}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div
              style={{
                fontSize: '0.6875rem',
                fontWeight: 700,
                letterSpacing: 0.8,
                textTransform: 'uppercase',
                color: C.inkSoft,
              }}
            >
              MRR
            </div>
            <div
              style={{
                fontFamily: font.mono,
                fontSize: '1.375rem',
                fontWeight: 700,
                color: C.green,
                lineHeight: 1.1,
              }}
            >
              {f.mrr}
            </div>
          </div>
        </div>

        <div
          style={{
            marginTop: 12,
            background: C.card,
            border: `2px solid ${C.ink}`,
            borderRadius: 10,
            padding: '8px 12px',
          }}
        >
          <div
            style={{
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: 0.8,
              textTransform: 'uppercase',
              color: C.inkSoft,
            }}
          >
            Runway · the ramen shelf
          </div>
          <div style={{ fontSize: '1.1875rem', marginTop: 3 }}>
            <span>{'🍜'.repeat(f.shelf)}</span>
            <span style={{ opacity: 0.22 }}>{'🍜'.repeat(8 - f.shelf)}</span>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 12,
            marginTop: 12,
            flexWrap: 'wrap',
          }}
        >
          {HERO_BAR_META.map((b, i) => (
            <Bar key={b.label} label={b.label} value={f.bars[i]} color={b.color} animate={!reduced} />
          ))}
        </div>

        <div
          style={{
            marginTop: 12,
            background: HERO_LOG_BG[f.k],
            border: `2px solid ${C.ink}`,
            borderRadius: 10,
            padding: '8px 12px',
            fontSize: '0.75rem',
            lineHeight: 1.45,
            minHeight: 52,
            transition: reduced ? 'none' : 'background .4s',
          }}
        >
          {f.log}
        </div>
      </div>
      <button type="button" className="rp-demo-toggle" onClick={() => setPaused(playing)}>
        {playing ? '⏸ Pause demo' : '▶ Play demo'}
      </button>
    </div>
  )
}

// ───────────────────────── main component ─────────────────────────
export default function RamenProfitable() {
  const [screen, setScreen] = useState<'splash' | 'start' | 'play' | 'won' | 'lost' | 'acquired'>('splash')
  const [mode, setMode] = useState<Mode>(MODES.boot)
  const [s, setS] = useState<GameState>({
    ...START,
    cash: MODES.boot.cash,
    log: startLog(),
  })
  const [pending, setPending] = useState<PendingEvent | null>(null)
  const [winWeek, setWinWeek] = useState<number | null>(null)
  const [loseReason, setLoseReason] = useState<'cash' | 'board'>('cash')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [newUnlocks, setNewUnlocks] = useState<string[]>([])
  const [lossCount, setLossCount] = useState(0)
  const [runSeed, setRunSeed] = useState<string | null>(null)
  const [runDailyN, setRunDailyN] = useState<number | null>(null)
  // 0 = Refactor not yet unlocked this run; otherwise the week the NEW badge expires
  const [refactorNewUntil, setRefactorNewUntil] = useState(0)
  // One-shot per-run milestones (peak-end: the middle of a run needs a peak).
  // `firedMilestones` = ids already celebrated; breakEvenWk drives the banner.
  const [firedMilestones, setFiredMilestones] = useState<string[]>([])
  const [breakEvenWk, setBreakEvenWk] = useState(0)
  const [runStreak, setRunStreak] = useState(0)
  // how many feed entries the last resolved week added
  const [latestCount, setLatestCount] = useState(1)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const eventRef = useRef<HTMLDivElement>(null)
  const lastAction = useRef<string | null>(null)
  const prevScreen = useRef(screen)
  const [startupName, setStartupName] = useState(() => {
    if (typeof window === 'undefined') return ''
    try {
      return (localStorage.getItem(NAME_KEY) ?? '').slice(0, NAME_MAX)
    } catch {
      // storage blocked — start unnamed (an unguarded read here crashes the
      // whole page in Safari "Block all cookies" / locked-down webviews)
      return ''
    }
  })
  const seededRef = useRef<SeededRng | null>(null)
  const unlocked = useSyncExternalStore(subscribeAchievements, getAchievementsSnapshot, getAchievementsServerSnapshot)
  const dailyRec = useSyncExternalStore(subscribeAchievements, getDailySnapshot, getDailyServerSnapshot)
  // All game rolls go through this — seeded for daily/replay runs, Math.random otherwise.
  const rng: Rng = (ch) => (seededRef.current?.rng ?? defaultRng)(ch)

  // A new screen starts at the top, with focus on its heading.
  useEffect(() => {
    if (prevScreen.current === screen) return
    prevScreen.current = screen
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [screen])

  // An event takes focus. Afterwards, or when the last move's button goes away, focus returns to the moves.
  // biome-ignore lint/correctness/useExhaustiveDependencies: s.week re-runs this after a move that had no event
  useEffect(() => {
    if (screen !== 'play') return
    if (pending) {
      eventRef.current?.focus()
      return
    }
    if (!lastAction.current || (document.activeElement && document.activeElement !== document.body)) return
    const move = document.querySelector<HTMLButtonElement>(`[data-action="${lastAction.current}"]:enabled`)
    if (move) move.focus()
    else headingRef.current?.focus({ preventScroll: true })
  }, [pending, screen, s.week])

  const mrr = s.paying * PRICE
  const netWeekly = mrr / 4.33 - (mode.burn + s.burnBump)
  const weeksLeft = netWeekly >= 0 ? 99 : s.cash / -netWeekly
  const profitable = mrr >= mode.goal

  const outcome: RunOutcome = screen === 'acquired' ? 'acquired' : screen === 'won' ? 'won' : loseReason
  const title = runTitle(s, outcome, mode)
  const grade: Grade | null = screen === 'won' && winWeek ? gradeForWin(mode.id, winWeek) : null

  const newRun = (m: Mode, opts?: { seed?: string; dailyN?: number }) => {
    const seed = opts?.seed ?? null
    seededRef.current = seed ? makeSeededRng(seed) : null
    setRunSeed(seed)
    setRunDailyN(opts?.dailyN ?? null)
    if (opts?.dailyN) writeDaily({ n: opts.dailyN, outcome: null })
    const streak = opts?.dailyN ? bumpStreak(opts.dailyN) : 0
    setRunStreak(streak)
    const name = startupName.trim().slice(0, NAME_MAX)
    try {
      localStorage.setItem(NAME_KEY, name)
    } catch {
      // storage blocked — name just doesn't persist
    }
    setMode(m)
    setS({ ...START, cash: m.cash, log: startLog(name || undefined) })
    setWinWeek(null)
    setLoseReason('cash')
    setCopyState('idle')
    setLatestCount(1)
    lastAction.current = null
    setNewUnlocks([])
    setPending(null)
    setRefactorNewUntil(0)
    setFiredMilestones([])
    setBreakEvenWk(0)
    setScreen('play')
    trackEvent('run_started')
  }

  const recordAchievements = (n: GameState, o: RunOutcome) => {
    const earned = ACHIEVEMENTS.filter((a) => a.test(n, o, mode)).map((a) => a.id)
    const have = readAchievements()
    const fresh = earned.filter((id) => !have.includes(id))
    if (fresh.length && typeof window !== 'undefined') {
      try {
        localStorage.setItem(ACH_KEY, JSON.stringify([...have, ...fresh]))
      } catch {
        // storage full/blocked — trophies just don't persist
      }
    }
    fresh.forEach(() => {
      trackEvent('achievement_unlocked')
    })
    setNewUnlocks(fresh)
  }

  const addLogs = (state: WorkingState, entries: { t: string; k?: string }[]): WorkingState => ({
    ...state,
    log: [...entries.map((e) => ({ w: state.week, ...e })), ...state.log].slice(0, 40),
  })

  function finishWeek(interim: WorkingState, extraLogs: { t: string; k?: string }[]) {
    let n = endOfWeek(interim, mode, rng)
    const logs = [...extraLogs]
    if (n._burnout) {
      logs.unshift({
        t: '🥀 BURNOUT. You collapsed for two weeks. The product gathered dust; rent didn’t.',
        k: 'bad',
      })
      delete n._burnout
    }
    if (n.paying * PRICE > 0)
      logs.push({
        t: `💸 Stripe: +${fmt((n.paying * PRICE) / 4.33)} this week (MRR ${fmt(n.paying * PRICE)})`,
        k: 'money',
      })
    // The Refactor action silently appears at debt ≥ 15 — announce it once
    // per run so players actually find the mechanic.
    if (refactorNewUntil === 0 && s.debt < 15 && n.debt >= 15) {
      setRefactorNewUntil(n.week + 2)
      logs.push({
        t: '🧹 New move unlocked: REFACTOR. Tech debt is piling up — it slows your builds and eventually breaks things. Pay it down.',
        k: 'good',
      })
    }
    // One-shot milestones, escalating order. If a week crosses several, only
    // the biggest gets the fanfare — the rest are marked done silently.
    // Break-even can un-happen later (churn, burn hikes); the bell rings for
    // the FIRST time the ramen pays for itself, and once is the story.
    const mrrNow = n.paying * PRICE
    const milestones = [
      {
        id: 'first-paying',
        hit: n.paying >= 1,
        t: '🎉 Milestone: your FIRST paying customer. A real person pays real money for the thing you built at your kitchen table.',
      },
      {
        id: 'mrr-100',
        hit: mrrNow >= 100,
        t: '💵 Milestone: $100 MRR. Triple digits. The graph is a real graph now.',
      },
      {
        id: 'goal-half',
        hit: mrrNow >= mode.goal / 2,
        t: `⛰️ Milestone: halfway to ${fmt(mode.goal)} MRR. The hard half is behind you — compounding does the rest.`,
      },
      {
        id: 'break-even',
        hit: mrrNow / 4.33 >= mode.burn + n.burnBump,
        t: '🔔 BREAK-EVEN. MRR now covers your burn — the ramen pays for itself. The countdown just stopped being a countdown.',
      },
    ]
    const crossed = milestones.filter((m) => m.hit && !firedMilestones.includes(m.id))
    if (crossed.length) {
      setFiredMilestones([...firedMilestones, ...crossed.map((m) => m.id)])
      logs.push({ t: crossed[crossed.length - 1].t, k: 'good' })
      if (crossed.some((m) => m.id === 'break-even')) setBreakEvenWk(n.week)
    }
    if (mode.deadline && !(n.paying * PRICE >= mode.goal)) {
      const left = mode.deadline - n.week
      if (left === 12 || left === 4)
        logs.unshift({
          t: `⏰ Board reminder: ${left} weeks until the growth review. Target: ${fmt(mode.goal)} MRR.`,
          k: 'bad',
        })
    }
    n = addLogs(n, logs)
    setLatestCount(logs.length)
    setS(n)
    const trackRunEnded = (o: RunOutcome) => {
      const g = o === 'won' ? gradeForWin(mode.id, n.week) : undefined
      if (runDailyN) writeDaily({ n: runDailyN, outcome: o, week: n.week, grade: g ?? null })
      trackEvent('run_ended')
    }
    if (n.acquired) {
      setWinWeek(n.week)
      recordAchievements(n, 'acquired')
      setScreen('acquired')
      trackRunEnded('acquired')
    } else if (n.paying * PRICE >= mode.goal) {
      setWinWeek(n.week)
      recordAchievements(n, 'won')
      setScreen('won')
      trackRunEnded('won')
    } else if (n.cash <= 0) {
      setLoseReason('cash')
      recordAchievements(n, 'cash')
      setLossCount(bumpLossCount())
      setScreen('lost')
      trackRunEnded('cash')
    } else if (mode.deadline && n.week > mode.deadline) {
      setLoseReason('board')
      recordAchievements(n, 'board')
      setLossCount(bumpLossCount())
      setScreen('lost')
      trackRunEnded('board')
    }
  }

  function act(id: string) {
    if (id === 'ship' && s.product < 15) return
    if (id === 'pivot' && (s.insight < 20 || !s.shippedOnce)) return
    // Seeded runs derive rolls from the current week — counters reset here.
    // resolveChoice() continues the same week's counters, so no setWeek there.
    seededRef.current?.setWeek(s.week)
    lastAction.current = id
    let interim = doActionEffects(s, id, rng)
    const actionLog: LogEntry = { w: s.week, t: interim._log ?? '', k: 'info' }
    delete interim._log
    const ev = pickEvent(interim, mode, rng)
    if (ev?.choice) {
      setPending({ ev, interim, actionLog })
      return
    }
    const logs: { t: string; k?: string }[] = [actionLog]
    if (ev?.run) {
      const res = ev.run(interim, rng)
      const { log, k, ...changes } = res
      interim = { ...interim, ...changes }
      logs.unshift({ t: log, k: k || 'info' })
    }
    finishWeek(interim, logs)
  }

  function resolveChoice(which: 'a' | 'b') {
    const choice = pending?.ev.choice
    if (!choice || !pending) return
    const { interim, actionLog } = pending
    const res = choice[which].run(interim, rng)
    const { log, ...changes } = res
    setPending(null)
    finishWeek({ ...interim, ...changes }, [{ t: log, k: 'info' }, actionLog])
  }

  const lessons = useMemo(() => {
    const L: string[] = []
    if (screen === 'acquired') {
      return [
        'You sold. In most universes that counts as winning — take the win.',
        'Fair warning: the itch comes back. Week 1 is always waiting.',
      ]
    }
    if (s.debt >= 60)
      L.push('You finished buried in tech debt. Refactor weeks pay for themselves — slow builds and outages cost more.')
    if (s.talks === 0) L.push('You never talked to a single user. Build for someone, not in a vacuum.')
    else if (s.talks < 4) L.push('More user conversations = bigger build multiplier. Insight compounds.')
    if (!s.shippedOnce) L.push('You never launched. A perfect product nobody sees earns $0 MRR.')
    else if (s.ships === 1) L.push('You shipped once. Winners ship updates constantly — each ship converts users.')
    if (s.freelances > 6) L.push('Heavy freelancing kept you alive but going sideways. Oxygen isn’t progress.')
    if (s.builds > s.talks * 3 && s.talks > 0)
      L.push('Lots of building, little listening. Insight makes every build week count double.')
    if (s.pivots >= 3) L.push('Three+ pivots is a lot of boat-burning. Sometimes the answer is depth, not direction.')
    if (loseReason === 'board' && screen === 'lost')
      L.push('VC money buys runway but sells your clock. On the funded path, slow and steady loses.')
    if (L.length === 0)
      L.push(
        screen === 'won'
          ? 'Launched early, listened hard, shipped often. You ran the playbook — now imagine doing it with real rent.'
          : 'Solid fundamentals — sometimes the dice just hate you. Run it back.',
      )
    return L
  }, [s, loseReason, screen])

  // ─────────── shareable run card ───────────
  const runCard = useMemo(() => {
    const won = screen === 'won'
    const ate = won || screen === 'acquired'
    const co = startupName.trim() || null
    const headline = won
      ? `✅ ${co ? `${co}: ramen profitable` : 'Ramen profitable'} in ${winWeek} weeks!`
      : screen === 'acquired'
        ? `🤝 ${co ? `${co} acquired` : 'Acquired'} for ${fmt(s.exitPrice)} — week ${winWeek}`
        : loseReason === 'board'
          ? `🏛️ Board pulled the plug${co ? ` on ${co}` : ''} — week ${mode.deadline}`
          : `💀 ${co ? `${co}: out` : 'Out'} of cash — week ${s.week}`
    const endWeek = ate ? winWeek : loseReason === 'board' ? mode.deadline : s.week
    return [
      '🍜 RAMEN PROFITABLE',
      runDailyN
        ? `📅 Daily #${runDailyN} · ${ate ? '✅' : '💀'} week ${endWeek}${runStreak >= 2 ? ` · 🔥 ${runStreak}-day streak` : ''}`
        : runSeed
          ? `🎲 Seed ${runSeed}`
          : null,
      `${mode.icon} ${mode.name} run`,
      headline,
      `🏆 ${grade ? `Grade ${grade} · ` : ''}“${title}”`,
      `📈 MRR ${fmt(mrr)} / ${fmt(mode.goal)} goal`,
      sparkline(s.mrrHistory, mode.goal, ate),
      `🚀 ${s.ships} launches · 💬 ${s.talks} convos · 🔄 ${s.pivots} pivot${s.pivots === 1 ? '' : 's'}`,
      runDailyN || runSeed ? `Beat my run: ${SHARE_URL}?seed=${runSeed}` : 'Think you can do better?',
    ]
      .filter((l) => l !== null)
      .join('\n')
  }, [screen, mrr, mode, winWeek, loseReason, s, grade, title, runDailyN, runSeed, runStreak, startupName])

  async function copyCard() {
    try {
      await navigator.clipboard.writeText(runCard)
      setCopyState('copied')
      trackEvent('run_card_copied')
      setTimeout(() => setCopyState('idle'), 2000)
    } catch {
      setCopyState('failed')
    }
  }

  // ─────────── frame + header ───────────
  // hdr renders OUTSIDE .rp-wrap so the bar is full-bleed (like the
  // iddqd/changelog heroes); .rp-head-inner re-aligns its content with the
  // .rp-wrap column.
  const frame = (children: React.ReactNode, hdr?: React.ReactNode) => (
    <div
      style={{
        minHeight: '100vh',
        background: C.broth,
        fontFamily: font.body,
        color: C.ink,
      }}
    >
      <style>{`.rp-wrap{width:100%;max-width:520px;margin:0 auto;padding:0 12px 32px}
        .rp-head{background:${C.red};border-bottom:3px solid ${C.ink}}
        .rp-head-inner{max-width:520px;margin:0 auto;padding:14px 12px 12px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:8px}
        .rp-wordmark{font-size:min(1.625rem,5.6vw)}
        .rp-latest{margin-top:14px;background:${C.card};border:1.5px solid ${C.ink};border-radius:10px;padding:8px 10px;font-size:0.8125rem;line-height:1.45}
        .rp-latest span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;min-height:5.8em}
        .rp-play-cols{display:block}
        .rp-trophies{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;overflow-wrap:anywhere}
        .rp-mode-grid{overflow-wrap:anywhere}
        .rp-features{display:grid;gap:10px;overflow-wrap:anywhere}
        @media(min-width:31.25em){.rp-features{grid-template-columns:repeat(3,minmax(0,1fr))}}
        .rp-hero{position:relative;margin-top:16px;background:${C.redDark};border:3px solid ${C.ink};border-radius:20px;box-shadow:8px 8px 0 ${C.ink};overflow:hidden}
        .rp-hero-ring1{position:absolute;top:-110px;right:-90px;width:340px;height:340px;border-radius:50%;border:22px solid rgba(255,184,28,.1)}
        .rp-hero-ring2{position:absolute;bottom:-120px;left:-80px;width:280px;height:280px;border-radius:50%;border:18px solid rgba(43,29,20,.15)}
        .rp-hero-inner{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:30px;padding:34px 20px 38px}
        .rp-hero-left{display:flex;flex-direction:column;align-items:center;min-width:0}
        .rp-hero-tag{font-size:0.6875rem;font-weight:700;letter-spacing:2.5px;color:${C.goldSoft};text-transform:uppercase}
        .rp-hero-title{margin:12px 0 0;font-family:${font.display};font-weight:400;font-size:min(clamp(2.625rem,11.5vw,4.5rem),13.5vw);line-height:1.04;color:#fff;text-shadow:4px 4px 0 ${C.ink};letter-spacing:.5px}
        .rp-hero-title span{color:${C.gold}}
        .rp-hero-sub{margin:18px 0 0;font-size:0.9375rem;line-height:1.6;color:#FFD9CC;max-width:430px}
        .rp-cta{margin-top:26px;background:${C.gold};color:${C.ink};border:3px solid ${C.ink};box-shadow:5px 5px 0 ${C.ink};border-radius:14px;padding:16px 28px;font-family:${font.display};font-size:1.125rem;letter-spacing:.5px;cursor:pointer;width:100%;max-width:420px}
        .rp-press{transition:transform .06s;-webkit-tap-highlight-color:transparent}
        .rp-press:enabled:active{transform:translate(2px,2px);box-shadow:1px 1px 0 ${C.ink}!important}
        .rp-hero-note{margin-top:12px;font-size:0.6875rem;font-weight:600;color:#FFD9CC}
        .rp-hero-card{width:100%;max-width:340px;text-align:center}
        .rp-hero-float{animation:rp-float 6s ease-in-out infinite}
        .rp-demo-toggle{margin-top:20px;min-height:32px;padding:4px 14px;background:transparent;color:#FFD9CC;border:1.5px solid #FFD9CC;border-radius:99px;font-size:0.75rem;font-weight:700;cursor:pointer}
        @keyframes rp-float{0%,100%{transform:rotate(3deg) translateY(0)}50%{transform:rotate(3deg) translateY(-9px)}}
        @media(min-width:800px){
          .rp-wrap{max-width:980px}
          .rp-head-inner{max-width:980px}
          .rp-trophies{grid-template-columns:repeat(5,1fr)}
          .rp-mode-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
          .rp-mode-grid button{margin-bottom:0}
          .rp-play-cols{display:flex;gap:20px;align-items:flex-start;margin-top:14px}
          .rp-play-left{flex:0 0 460px}
          .rp-play-right{flex:1;min-width:0;position:sticky;top:16px}
          .rp-play-left>div{margin-top:0!important}
          .rp-feed{margin-top:0!important}
          .rp-end-stats{grid-template-columns:repeat(4,1fr)!important}
          .rp-hero-inner{flex-direction:row;text-align:left;gap:34px;padding:52px 48px}
          .rp-hero-left{flex:1;align-items:flex-start}
          .rp-hero-card{flex:0 0 350px}
          .rp-cta{width:auto}
          .rp-latest{position:absolute;width:1px;height:1px;margin:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%)}
        }
        :where(button,a,input,[tabindex]):focus-visible{outline:3px solid ${C.ink};outline-offset:2px}
        .rp-onred :focus-visible{outline-color:#fff}
        @media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}`}</style>
      {hdr}
      <main className="rp-wrap">{children}</main>
    </div>
  )

  // Logo always leads back to the start screen — with a guard so a stray
  // click can't silently kill a run in progress.
  const goHome = () => {
    if (screen === 'play' && !window.confirm('Abandon this run and head back to the start?')) return
    setScreen('start')
  }

  const header = (
    <header className="rp-head rp-onred">
      <div className="rp-head-inner">
        <div style={{ flex: 1, minWidth: 'min-content' }}>
          <button
            type="button"
            className="rp-wordmark"
            onClick={goHome}
            aria-label="RamenProfitable: back to the start screen"
            style={{
              display: 'block',
              background: 'none',
              border: 'none',
              padding: '3px 0',
              cursor: 'pointer',
              fontFamily: font.display,
              color: '#fff',
              letterSpacing: 0.5,
              lineHeight: 1,
              textShadow: `2px 2px 0 ${C.ink}`,
            }}
          >
            RAMEN<span style={{ color: C.gold }}>PROFITABLE</span>
          </button>
          <div
            style={{
              display: 'inline-block',
              background: C.ink,
              color: C.goldSoft,
              borderRadius: 6,
              padding: '2px 8px',
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: 1,
              textTransform: 'uppercase',
              marginTop: 6,
            }}
          >
            instant startup · just add suffering
          </div>
        </div>
        {screen === 'play' && (
          <div
            style={{
              background: mode.id === 'vc' ? C.vc : C.gold,
              color: mode.id === 'vc' ? '#fff' : C.ink,
              border: `2px solid ${C.ink}`,
              borderRadius: 99,
              padding: '4px 10px',
              fontFamily: font.display,
              fontSize: '0.8125rem',
              whiteSpace: 'nowrap',
              transform: 'rotate(3deg)',
              boxShadow: `2px 2px 0 ${C.ink}`,
            }}
          >
            WK {s.week}
            {mode.deadline ? `/${mode.deadline}` : ''}
          </div>
        )}
      </div>
    </header>
  )

  // ─────────── splash screen ───────────
  if (screen === 'splash') {
    return frame(
      <>
        <div className="rp-hero rp-onred">
          <div className="rp-hero-ring1" />
          <div className="rp-hero-ring2" />
          <div className="rp-hero-inner">
            <div className="rp-hero-left">
              <div className="rp-hero-tag">Instant startup · just add suffering</div>
              <h1 className="rp-hero-title">
                RAMEN
                <br />
                <span>PROFITABLE</span>
              </h1>
              <p className="rp-hero-sub">
                One move per week. Server crashes, churn waves, tech debt. Reach ramen profitability before the money
                runs out.
              </p>
              <button type="button" className="rp-cta" onClick={() => setScreen('start')}>
                🍜 QUIT YOUR 9-5
              </button>
              <div className="rp-hero-note">Free · No install · ~15 min per run</div>
            </div>

            <HeroDemoCard />
          </div>
        </div>

        <h2
          style={{
            textAlign: 'center',
            fontFamily: font.display,
            fontSize: '1.25rem',
            lineHeight: 1.3,
            letterSpacing: 0.3,
            margin: '30px auto 0',
            maxWidth: 560,
          }}
        >
          Most startup advice is useless until you’ve felt the pain.
        </h2>

        <div className="rp-features" style={{ marginTop: 18 }}>
          {(
            [
              {
                icon: '🔨',
                title: 'One move per week',
                desc: 'Build, ship, talk to users, refactor, or rest. Insight multiplies everything. Energy is your clock.',
              },
              {
                icon: '💀',
                title: 'Real consequences',
                desc: 'The game punishes exactly what real founders get wrong — and tells you why after every run.',
              },
              {
                icon: '🃏',
                title: '15-minute runs',
                desc: 'Two modes. Shareable run card on every end screen. Win, lose, and go again differently.',
              },
            ] as const
          ).map((f) => (
            <div
              key={f.icon}
              style={{
                background: C.card,
                border: `2px solid ${C.ink}`,
                boxShadow: `3px 3px 0 ${C.ink}`,
                borderRadius: 12,
                padding: '12px 14px',
              }}
            >
              <div style={{ fontSize: '1.375rem' }}>{f.icon}</div>
              <h3
                style={{
                  fontFamily: font.display,
                  fontSize: '0.75rem',
                  marginTop: 5,
                  letterSpacing: 0.5,
                }}
              >
                {f.title.toUpperCase()}
              </h3>
              <div
                style={{
                  fontSize: '0.75rem',
                  color: C.inkSoft,
                  lineHeight: 1.45,
                  marginTop: 4,
                }}
              >
                {f.desc}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="rp-press"
          onClick={() => setScreen('start')}
          style={{
            display: 'block',
            width: '100%',
            marginTop: 24,
            background: C.gold,
            color: C.ink,
            border: `3px solid ${C.ink}`,
            boxShadow: `5px 5px 0 ${C.ink}`,
            borderRadius: 14,
            padding: '16px',
            fontFamily: font.display,
            fontSize: '1.25rem',
            cursor: 'pointer',
            letterSpacing: 0.5,
          }}
        >
          🍜 QUIT YOUR 9-5
        </button>
        <p
          style={{
            fontSize: '0.6875rem',
            textAlign: 'center',
            color: C.inkSoft,
            margin: '8px 0 0',
          }}
        >
          Free · No install · ~15 min per run
        </p>

        <div
          style={{
            textAlign: 'center',
            marginTop: 20,
            paddingTop: 16,
            borderTop: `1.5px solid #EFE4D4`,
            fontSize: '0.75rem',
            color: C.inkSoft,
          }}
        >
          Built by{' '}
          <a
            href={AUTHOR_URL}
            style={{
              color: C.ink,
              fontWeight: 700,
              textDecoration: 'none',
              borderBottom: `1.5px solid ${C.ink}`,
            }}
          >
            Alex Kadyrov
          </a>
          {' — '}A game about what they don’t teach in YC
          {' · '}
          <a
            href={CHANGELOG_HREF}
            style={{
              color: C.ink,
              fontWeight: 700,
              textDecoration: 'none',
              borderBottom: `1.5px solid ${C.ink}`,
            }}
          >
            Changelog
          </a>
          {' · '}
          <a
            href={REPOSITORY_URL}
            style={{
              color: C.ink,
              fontWeight: 700,
              textDecoration: 'none',
              borderBottom: `1.5px solid ${C.ink}`,
            }}
          >
            Source on GitHub
          </a>
          <div style={{ marginTop: 6 }}>
            Also by Alex:{' '}
            <a
              href={SAY42_URL}
              style={{
                color: C.ink,
                fontWeight: 700,
                textDecoration: 'none',
                borderBottom: `1.5px solid ${C.ink}`,
              }}
            >
              Say42
            </a>
            , post on social media every day, even when your week gets busy.
          </div>
        </div>
      </>,
    )
  }

  // ─────────── start screen ───────────
  if (screen === 'start') {
    const modeMeta: Record<string, { tagline: string; flavor: string; cashNoun: string }> = {
      boot: {
        tagline: 'The long game',
        flavor: 'No deadline, no investors, no mercy — just you, your savings, and the merciless math of ramen.',
        cashNoun: 'savings',
      },
      vc: {
        tagline: 'The hard clock',
        flavor: 'Big war chest, bigger burn — you got an office, oops. Deliver or the board pulls the plug.',
        cashNoun: 'raised',
      },
    }
    const modeChips = (m: Mode) => [
      `💵 ${fmt(m.cash)} ${modeMeta[m.id].cashNoun}`,
      `🔥 ${fmt(m.burn)}/wk burn`,
      `🎯 ${fmt(m.goal)} MRR`,
      m.deadline ? `⏰ week ${m.deadline} deadline` : '∞ no deadline',
    ]

    // Daily challenge — this screen only renders client-side (after a click),
    // so reading the local date / URL here can't cause a hydration mismatch.
    const todayN = dailyNumber(localDateStr())
    const dailyM = MODES[dailyModeId(todayN)]
    const dailyPlayed = dailyRec?.n === todayN
    const streakNow = aliveStreak(todayN)
    const seedMatch =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('seed')?.match(/^DAILY-(\d+)$/)
        : null
    const seedN = seedMatch ? +seedMatch[1] : 0
    // Only DAILY-n codes exist (free runs are unseeded) — anything else in
    // the URL is hand-crafted, so don't render it. Cap at tomorrow's number:
    // a daily shared from across the date line is a legit link, DAILY-9999
    // is someone fishing for future seeds.
    const seedParam = seedN >= 1 && seedN <= todayN + 1 ? dailySeed(seedN) : null
    // Today's own seed routes through the daily card instead — unless the
    // attempt is already spent, in which case offer a lock-free replay.
    const replaySeed = seedParam && (seedParam !== dailySeed(todayN) || dailyPlayed) ? seedParam : null
    const replayMode = MODES[dailyModeId(seedN)]

    const dailyCard = (
      <div
        style={{
          marginTop: 16,
          background: C.card,
          border: `3px solid ${C.ink}`,
          boxShadow: `5px 5px 0 ${C.ink}`,
          borderRadius: 14,
          padding: '14px 16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 6,
          }}
        >
          <h2 style={{ fontFamily: font.display, fontSize: '1rem' }}>
            📅 DAILY #{todayN}
            {streakNow > 0 && (
              <span
                style={{
                  fontFamily: font.mono,
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  background: C.goldSoft,
                  border: `1.5px solid ${C.ink}`,
                  borderRadius: 99,
                  padding: '2px 8px',
                  marginLeft: 8,
                  verticalAlign: 'middle',
                }}
                title={dailyPlayed ? 'Daily streak' : 'Play today to keep the streak alive'}
              >
                🔥 {streakNow}-day streak
              </span>
            )}
          </h2>
          <span
            style={{
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: 0.8,
              textTransform: 'uppercase',
              background: dailyM.id === 'vc' ? C.vc : C.green,
              color: '#fff',
              borderRadius: 99,
              padding: '3px 10px',
            }}
          >
            {dailyM.icon} {dailyM.name}
            {dailyM.id === 'vc' ? ' · hard mode day' : ''}
          </span>
        </div>
        <p
          style={{
            fontSize: '0.78125rem',
            color: C.inkSoft,
            lineHeight: 1.5,
            margin: '8px 0 0',
          }}
        >
          Same seed for everyone — week 31’s chaos hits every founder alike. One attempt. New run at midnight.
        </p>
        {dailyPlayed ? (
          <div
            style={{
              marginTop: 10,
              background: C.broth,
              border: `1.5px solid ${C.ink}`,
              borderRadius: 8,
              padding: '8px 12px',
              fontFamily: font.mono,
              fontSize: '0.78125rem',
              fontWeight: 700,
            }}
          >
            {dailyRec?.outcome === null
              ? '🍜 Attempt used — the kitchen reopens tomorrow.'
              : `${dailyRec?.outcome === 'won' || dailyRec?.outcome === 'acquired' ? '✅' : '💀'} Week ${dailyRec?.week}${dailyRec?.grade ? ` · Grade ${dailyRec.grade}` : ''} — come back tomorrow.`}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => newRun(dailyM, { seed: dailySeed(todayN), dailyN: todayN })}
            style={{
              marginTop: 12,
              background: C.ink,
              color: C.gold,
              border: `2px solid ${C.ink}`,
              borderRadius: 8,
              padding: '8px 16px',
              fontFamily: font.display,
              fontSize: '0.75rem',
              letterSpacing: 0.6,
              cursor: 'pointer',
            }}
          >
            PLAY TODAY’S DAILY
          </button>
        )}
      </div>
    )

    return frame(
      <>
        <div
          className="rp-onred"
          style={{
            position: 'relative',
            overflow: 'hidden',
            marginTop: 20,
            background: C.redDark,
            border: `3px solid ${C.ink}`,
            boxShadow: `6px 6px 0 ${C.ink}`,
            borderRadius: 16,
            padding: '18px 20px',
            color: '#fff',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: -70,
              right: -60,
              width: 190,
              height: 190,
              borderRadius: '50%',
              border: '14px solid rgba(255,184,28,.1)',
            }}
          />
          <h1
            ref={headingRef}
            tabIndex={-1}
            style={{
              position: 'relative',
              fontFamily: font.display,
              fontSize: '1.375rem',
              lineHeight: 1.25,
              textShadow: `2px 2px 0 ${C.ink}`,
              letterSpacing: 0.4,
            }}
          >
            One laptop. One shot.
          </h1>
          <p
            style={{
              position: 'relative',
              fontSize: '0.875rem',
              lineHeight: 1.55,
              margin: '10px 0 0',
              color: '#FFD9CC',
              maxWidth: 560,
            }}
          >
            Pick one move each week. Survive random chaos. Hit your MRR goal before the money — or the board’s patience
            — runs out.
          </p>
          <p
            style={{
              position: 'relative',
              fontSize: '0.78125rem',
              lineHeight: 1.5,
              margin: '10px 0 0',
              color: C.goldSoft,
            }}
          >
            💡 Founders who fail usually built too long, launched too late, and never talked to users. Don’t be a
            statistic.
          </p>
        </div>

        <div
          style={{
            marginTop: 12,
            background: C.card,
            border: `2px solid ${C.ink}`,
            boxShadow: `3px 3px 0 ${C.ink}`,
            borderRadius: 12,
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <label
            htmlFor="rp-startup-name"
            style={{
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: 0.8,
              textTransform: 'uppercase',
              color: C.inkSoft,
            }}
          >
            Your startup (optional)
          </label>
          <input
            id="rp-startup-name"
            type="text"
            value={startupName}
            maxLength={NAME_MAX}
            placeholder="Unnamed Inc."
            onChange={(e) => setStartupName(e.target.value)}
            style={{
              flex: 1,
              minWidth: 140,
              fontFamily: font.mono,
              fontSize: '1rem',
              fontWeight: 700,
              color: C.ink,
              background: C.broth,
              border: `1.5px solid ${C.ink}`,
              borderRadius: 8,
              padding: '6px 10px',
            }}
          />
          <button
            type="button"
            className="rp-press"
            onClick={() => setStartupName(generateName())}
            aria-label="Generate a startup name"
            title="Generate a name"
            style={{
              background: C.goldSoft,
              border: `2px solid ${C.ink}`,
              borderRadius: 8,
              padding: '5px 10px',
              fontSize: '0.9375rem',
              cursor: 'pointer',
              boxShadow: `2px 2px 0 ${C.ink}`,
            }}
          >
            🎲
          </button>
        </div>

        {dailyCard}

        {replaySeed && (
          <div
            style={{
              marginTop: 12,
              background: C.vcSoft,
              border: `3px solid ${C.ink}`,
              boxShadow: `5px 5px 0 ${C.ink}`,
              borderRadius: 14,
              padding: '14px 16px',
            }}
          >
            <h2 style={{ fontFamily: font.display, fontSize: '0.9375rem' }}>🎲 CHALLENGE RUN</h2>
            <p
              style={{
                fontSize: '0.78125rem',
                color: C.inkSoft,
                lineHeight: 1.5,
                margin: '6px 0 0',
              }}
            >
              Someone dared you to beat their run on seed{' '}
              <strong style={{ fontFamily: font.mono }}>{replaySeed}</strong> — same chaos, your choices. Doesn’t touch
              your daily attempt.
            </p>
            <button
              type="button"
              onClick={() => newRun(replayMode, { seed: replaySeed })}
              style={{
                marginTop: 12,
                background: C.ink,
                color: C.vcSoft,
                border: `2px solid ${C.ink}`,
                borderRadius: 8,
                padding: '8px 16px',
                fontFamily: font.display,
                fontSize: '0.75rem',
                letterSpacing: 0.6,
                cursor: 'pointer',
              }}
            >
              {replayMode.icon} ACCEPT THE CHALLENGE
            </button>
          </div>
        )}

        <h2
          style={{
            fontFamily: font.display,
            fontSize: '0.875rem',
            letterSpacing: 1.2,
            textTransform: 'uppercase',
            margin: '22px 0 10px',
            textAlign: 'center',
          }}
        >
          ☠️ Choose your poison
        </h2>
        <div className="rp-mode-grid">
          {Object.values(MODES).map((m) => {
            const meta = modeMeta[m.id]
            return (
              <button
                type="button"
                key={m.id}
                className="rp-press"
                onClick={() => newRun(m)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  width: '100%',
                  textAlign: 'left',
                  marginBottom: 12,
                  background: m.id === 'vc' ? C.vcSoft : C.goldSoft,
                  border: `3px solid ${C.ink}`,
                  boxShadow: `5px 5px 0 ${C.ink}`,
                  borderRadius: 14,
                  padding: '16px 16px 14px',
                  cursor: 'pointer',
                  color: C.ink,
                  fontFamily: font.body,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 6,
                    width: '100%',
                  }}
                >
                  <span style={{ fontFamily: font.display, fontSize: '1.0625rem' }}>
                    {m.icon} {m.name.toUpperCase()}
                  </span>
                  <span
                    style={{
                      fontSize: '0.6875rem',
                      fontWeight: 700,
                      letterSpacing: 0.8,
                      textTransform: 'uppercase',
                      background: m.id === 'vc' ? C.vc : C.ink,
                      color: '#fff',
                      borderRadius: 99,
                      padding: '3px 10px',
                      transform: 'rotate(2deg)',
                    }}
                  >
                    {meta.tagline}
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginTop: 12,
                  }}
                >
                  {modeChips(m).map((chip) => (
                    <span
                      key={chip}
                      style={{
                        background: C.card,
                        border: `1.5px solid ${C.ink}`,
                        borderRadius: 99,
                        padding: '3px 10px',
                        fontFamily: font.mono,
                        fontSize: '0.6875rem',
                        fontWeight: 700,
                      }}
                    >
                      {chip}
                    </span>
                  ))}
                </div>
                <div
                  style={{
                    fontSize: '0.78125rem',
                    color: C.inkSoft,
                    lineHeight: 1.5,
                    marginTop: 10,
                    flex: 1,
                  }}
                >
                  {meta.flavor}
                </div>
                <div
                  style={{
                    marginTop: 12,
                    alignSelf: 'flex-start',
                    background: C.ink,
                    color: m.id === 'vc' ? C.vcSoft : C.gold,
                    fontFamily: font.display,
                    fontSize: '0.75rem',
                    letterSpacing: 0.6,
                    borderRadius: 8,
                    padding: '7px 14px',
                  }}
                >
                  START RUN
                </div>
              </button>
            )
          })}
        </div>

        <h2
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'baseline',
            gap: 8,
            fontFamily: font.display,
            fontSize: '0.875rem',
            letterSpacing: 1.2,
            textTransform: 'uppercase',
            margin: '24px 0 10px',
          }}
        >
          <span>🏆 Trophy shelf</span>
          <span
            style={{
              fontFamily: font.mono,
              fontSize: '0.6875rem',
              color: C.inkSoft,
              letterSpacing: 0,
            }}
          >
            {unlocked.length}/{ACHIEVEMENTS.length}
          </span>
        </h2>
        <div className="rp-trophies">
          {ACHIEVEMENTS.map((a) => {
            const got = unlocked.includes(a.id)
            return (
              <div
                key={a.id}
                style={{
                  background: got ? C.card : '#F2EADC',
                  border: `2px solid ${got ? C.ink : '#CDBFA9'}`,
                  boxShadow: got ? `2px 2px 0 ${C.ink}` : 'none',
                  borderRadius: 10,
                  padding: '8px 10px',
                }}
              >
                <div
                  aria-hidden="true"
                  style={{
                    fontSize: '1.125rem',
                    filter: got ? 'none' : 'grayscale(1)',
                    opacity: got ? 1 : 0.45,
                  }}
                >
                  {a.icon}
                </div>
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: '0.71875rem',
                    marginTop: 2,
                    color: got ? C.ink : C.inkSoft,
                  }}
                >
                  <span className="sr-only">{got ? 'Unlocked: ' : 'Locked: '}</span>
                  {a.name}
                </div>
                <div style={{ fontSize: '0.6875rem', color: C.inkSoft, lineHeight: 1.35 }}>{a.desc}</div>
              </div>
            )
          })}
        </div>
      </>,
      header,
    )
  }

  // ─────────── end screens ───────────
  if (screen === 'won' || screen === 'lost' || screen === 'acquired') {
    const won = screen === 'won'
    const acquired = screen === 'acquired'
    return frame(
      <>
        <div
          style={{
            marginTop: 20,
            background: won ? C.greenSoft : acquired ? C.goldSoft : C.badSoft,
            border: `2px solid ${C.ink}`,
            boxShadow: `4px 4px 0 ${C.ink}`,
            borderRadius: 14,
            padding: 18,
          }}
        >
          <div style={{ fontSize: '2.5rem', lineHeight: 1 }}>
            {won ? '🍜✨' : acquired ? '🤝💰' : loseReason === 'board' ? '🏛️✂️' : '💀'}
          </div>
          <h1
            ref={headingRef}
            tabIndex={-1}
            style={{ fontFamily: font.display, fontSize: '1.375rem', lineHeight: 1.25, margin: '8px 0' }}
          >
            {won
              ? 'RAMEN PROFITABLE!'
              : acquired
                ? 'ACQUIRED.'
                : loseReason === 'board'
                  ? 'THE BOARD PULLED THE PLUG'
                  : 'OUT OF RUNWAY'}
          </h1>
          <p style={{ fontSize: '0.875rem', lineHeight: 1.55 }}>
            {won
              ? `Week ${winWeek}: MRR hit ${fmt(s.paying * PRICE)}. The internet pays your rent now. You did the impossible.`
              : acquired
                ? `Week ${winWeek}: you signed the papers for ${fmt(s.exitPrice)}. The product gets a “sunset roadmap.” You get a quiet beach week and a strange feeling that you’d do it all again.`
                : loseReason === 'board'
                  ? `Week ${mode.deadline} came and went at ${fmt(mrr)} MRR — short of the ${fmt(mode.goal)} target. The investors “wish you the best on your next chapter.”`
                  : `Week ${s.week}: the bank account hit zero. ${s.shippedOnce ? `You got to ${fmt(mrr)} MRR before the end.` : 'The world never even saw what you built.'} Back to LinkedIn… or back to week 1?`}
          </p>
          {won && breakEvenWk === winWeek && (
            <div
              style={{
                background: C.gold,
                border: `2px solid ${C.ink}`,
                boxShadow: `3px 3px 0 ${C.ink}`,
                borderRadius: 10,
                padding: '8px 12px',
                fontSize: '0.8125rem',
                lineHeight: 1.5,
                fontWeight: 600,
                margin: '0 0 12px',
              }}
            >
              🔔 You blew straight through break-even in the same week — the bell never got its own moment, so it rings
              here.
            </div>
          )}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              margin: '14px 0',
              background: C.card,
              border: `2px solid ${C.ink}`,
              boxShadow: `3px 3px 0 ${C.ink}`,
              borderRadius: 12,
              padding: '10px 14px',
            }}
          >
            {grade && (
              <div
                style={{
                  width: 58,
                  height: 58,
                  flexShrink: 0,
                  borderRadius: 12,
                  background: grade === 'S' ? C.gold : C.broth,
                  border: `3px solid ${C.ink}`,
                  boxShadow: `2px 2px 0 ${C.ink}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: font.display,
                  fontSize: '2.125rem',
                  color: GRADE_COLOR[grade],
                  transform: 'rotate(-4deg)',
                }}
              >
                {grade}
              </div>
            )}
            <div>
              <div
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  letterSpacing: 0.8,
                  textTransform: 'uppercase',
                  color: C.inkSoft,
                }}
              >
                {grade ? `Run grade · ${GRADE_FLAVOR[grade]}` : 'Run title'}
              </div>
              <div
                style={{
                  fontFamily: font.display,
                  fontSize: '1.1875rem',
                  letterSpacing: 0.4,
                  marginTop: 2,
                }}
              >
                “{title}”
              </div>
            </div>
          </div>
          <div
            className="rp-end-stats"
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 8,
              margin: '12px 0',
            }}
          >
            <Stat label="Final MRR" value={fmt(mrr)} color={C.green} />
            <Stat label="Users" value={s.users.toLocaleString()} />
            <Stat label="Launches" value={s.ships} />
            <Stat label="Pivots" value={s.pivots} />
          </div>
          <h2
            style={{
              fontSize: '0.6875rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: 0.8,
              color: C.inkSoft,
              marginBottom: 4,
            }}
          >
            Post-mortem
          </h2>
          {lessons.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static or front-only-growing lists that are never reordered in place
            <p key={i} style={{ fontSize: '0.8125rem', lineHeight: 1.5, margin: '0 0 6px' }}>
              · {l}
            </p>
          ))}
          {screen === 'lost' && lossCount >= 2 && (
            <p
              style={{
                fontSize: '0.75rem',
                color: C.inkSoft,
                margin: '12px 0 0',
                paddingTop: 10,
                borderTop: '1.5px dashed #D8C9B4',
              }}
            >
              Stuck? There’s an old cheat code for that…{' '}
              <a
                href={GUIDE_HREF}
                style={{
                  fontFamily: font.mono,
                  fontWeight: 700,
                  color: C.ink,
                }}
              >
                iddqd
              </a>
            </p>
          )}
        </div>

        {newUnlocks.length > 0 && (
          <div
            style={{
              marginTop: 14,
              background: C.goldSoft,
              border: `2px solid ${C.ink}`,
              boxShadow: `3px 3px 0 ${C.ink}`,
              borderRadius: 12,
              padding: '12px 14px',
            }}
          >
            <h2
              style={{
                fontSize: '0.6875rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: 0.8,
                color: C.ink,
                marginBottom: 6,
              }}
            >
              🏆 Achievement{newUnlocks.length > 1 ? 's' : ''} unlocked
            </h2>
            {newUnlocks.map((id) => {
              const a = ACHIEVEMENTS.find((x) => x.id === id)
              if (!a) return null
              return (
                <div key={id} style={{ fontSize: '0.8125rem', lineHeight: 1.5, fontWeight: 600 }}>
                  {a.icon} {a.name} <span style={{ color: C.inkSoft, fontWeight: 400 }}>— {a.desc}</span>
                </div>
              )
            })}
          </div>
        )}

        <div
          style={{
            marginTop: 14,
            background: C.card,
            border: `2px solid ${C.ink}`,
            boxShadow: `3px 3px 0 ${C.ink}`,
            borderRadius: 12,
            padding: 14,
          }}
        >
          <h2
            style={{
              fontSize: '0.6875rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: 0.8,
              color: C.inkSoft,
              marginBottom: 6,
            }}
          >
            Your run card
          </h2>
          <pre
            style={{
              fontFamily: font.mono,
              fontSize: '0.78125rem',
              lineHeight: 1.6,
              margin: 0,
              whiteSpace: 'pre-wrap',
              background: C.broth,
              border: `1.5px solid ${C.ink}`,
              borderRadius: 8,
              padding: '10px 12px',
            }}
          >
            {runCard}
          </pre>
          <button
            type="button"
            onClick={() => {
              void copyCard()
            }}
            style={{
              marginTop: 10,
              width: '100%',
              background: copyState === 'copied' ? C.green : C.ink,
              color: '#fff',
              border: `2px solid ${C.ink}`,
              borderRadius: 10,
              padding: '10px',
              fontFamily: font.display,
              fontSize: '0.8125rem',
              cursor: 'pointer',
            }}
          >
            {copyState === 'copied' ? '✓ COPIED — GO BRAG' : '📋 COPY RUN CARD'}
          </button>
          <p
            role="status"
            style={{ fontSize: '0.8125rem', lineHeight: 1.5, marginTop: copyState === 'failed' ? 8 : 0 }}
          >
            {copyState === 'copied' && <span className="sr-only">Run card copied</span>}
            {copyState === 'failed' && 'Couldn’t copy. Select the card text above and copy it.'}
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
            marginTop: 14,
          }}
        >
          <button
            type="button"
            className="rp-press"
            onClick={() => newRun(mode)}
            style={{
              background: C.gold,
              border: `3px solid ${C.ink}`,
              boxShadow: `4px 4px 0 ${C.ink}`,
              borderRadius: 12,
              padding: '12px 8px',
              fontFamily: font.display,
              fontSize: '0.8125rem',
              cursor: 'pointer',
              color: C.ink,
            }}
          >
            🍜 ONE MORE RUN
          </button>
          <button
            type="button"
            className="rp-press"
            onClick={() => setScreen('start')}
            style={{
              background: C.card,
              border: `3px solid ${C.ink}`,
              boxShadow: `4px 4px 0 ${C.ink}`,
              borderRadius: 12,
              padding: '12px 8px',
              fontFamily: font.display,
              fontSize: '0.8125rem',
              cursor: 'pointer',
              color: C.ink,
            }}
          >
            🔀 SWITCH MODE
          </button>
        </div>
      </>,
      header,
    )
  }

  // ─────────── play screen ───────────
  const visibleActions = ACTIONS.filter((a) => {
    if (a.id === 'pivot') return s.shippedOnce && s.insight >= 20
    if (a.id === 'refactor') return s.debt >= 15
    return true
  })
  return frame(
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 8,
          marginTop: 12,
        }}
      >
        <Stat
          label="Cash"
          value={fmt(s.cash)}
          sub={`−${fmt(mode.burn + s.burnBump)}/wk burn`}
          color={s.cash < (mode.burn + s.burnBump) * 4 ? C.redDark : C.ink}
        />
        <Stat label="MRR" value={fmt(mrr)} sub={`goal ${fmt(mode.goal)} · ${s.paying} paying`} color={C.green} />
      </div>
      <div style={{ marginTop: 8 }}>
        <RamenShelf weeksLeft={weeksLeft} profitable={profitable} />
      </div>
      <div
        style={{
          display: 'flex',
          gap: 10,
          marginTop: 10,
          background: C.card,
          border: `2px solid ${C.ink}`,
          boxShadow: `2px 2px 0 ${C.ink}`,
          borderRadius: 12,
          padding: '10px 12px',
          flexWrap: 'wrap',
        }}
      >
        <Bar
          label={s.energy < 25 ? 'Energy · low' : 'Energy'}
          value={s.energy}
          color={s.energy < 25 ? C.red : C.gold}
        />
        <Bar label="Product" value={s.product} color={C.red} />
        <Bar label="Insight" value={s.insight} color={C.green} />
        <Bar label="Hype" value={s.hype} color="#7A4AE2" />
        {s.debt > 0 && <Bar label="Tech debt" value={s.debt} color="#A2541F" />}
      </div>

      {breakEvenWk > 0 && s.week <= breakEvenWk + 1 && (
        <div
          style={{
            marginTop: 10,
            background: C.gold,
            border: `3px solid ${C.ink}`,
            boxShadow: `4px 4px 0 ${C.ink}`,
            borderRadius: 12,
            padding: '10px 14px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              fontFamily: font.display,
              fontSize: '1rem',
              letterSpacing: 0.5,
            }}
          >
            🔔 BREAK-EVEN 🍜
          </div>
          <div style={{ fontSize: '0.78125rem', fontWeight: 600, marginTop: 2 }}>
            MRR covers the burn. The ramen pays for itself — everything from here is growth.
          </div>
        </div>
      )}

      <div className="rp-play-cols">
        <div className="rp-play-left">
          {/* On phones the feed sits below the moves, so the latest result is repeated here. Also the live region. */}
          <div className="rp-latest" role="status">
            <span>
              W{s.log[0].w} ·{' '}
              {s.log
                .slice(0, latestCount)
                .filter((e) => e.k !== 'money')
                .map((e) => e.t)
                .join(' ')}
            </span>
          </div>
          {pending ? (
            // biome-ignore lint/a11y/useSemanticElements: a focus target for the event, not a form fieldset
            <div
              ref={eventRef}
              tabIndex={-1}
              role="group"
              aria-labelledby="rp-event-title"
              aria-describedby="rp-event-text"
              style={{
                marginTop: 14,
                background: C.card,
                border: `3px solid ${C.red}`,
                boxShadow: `4px 4px 0 ${C.ink}`,
                borderRadius: 14,
                padding: 16,
              }}
            >
              <h1
                id="rp-event-title"
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: 1,
                  color: C.redDark,
                  marginBottom: 6,
                }}
              >
                ⚡ Event — choose
              </h1>
              <p id="rp-event-text" style={{ fontSize: '0.875rem', lineHeight: 1.55, marginTop: 0 }}>
                {pending.ev.choice?.text}
              </p>
              {(['a', 'b'] as const).map((k) => (
                <button
                  type="button"
                  key={k}
                  className="rp-press"
                  onClick={() => resolveChoice(k)}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    marginTop: 8,
                    background: C.broth,
                    border: `2px solid ${C.ink}`,
                    boxShadow: `2px 2px 0 ${C.ink}`,
                    borderRadius: 10,
                    padding: '10px 12px',
                    fontSize: '0.84375rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    color: C.ink,
                    fontFamily: font.body,
                  }}
                >
                  {pending.ev.choice?.[k]?.label}
                </button>
              ))}
            </div>
          ) : (
            <div style={{ marginTop: 14 }}>
              <h1
                ref={headingRef}
                tabIndex={-1}
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: 1,
                  color: C.inkSoft,
                  marginBottom: 6,
                }}
              >
                {startupName.trim() ? `${startupName.trim()} · ` : ''}Week {s.week} — pick your move
              </h1>
              <div style={{ display: 'grid', gap: 8 }}>
                {visibleActions.map((a) => {
                  const disabled = a.id === 'ship' && s.product < 15
                  const isPivot = a.id === 'pivot'
                  return (
                    <button
                      type="button"
                      key={a.id}
                      data-action={a.id}
                      className="rp-press"
                      onClick={() => act(a.id)}
                      disabled={disabled}
                      style={{
                        display: 'flex',
                        gap: 10,
                        alignItems: 'flex-start',
                        textAlign: 'left',
                        width: '100%',
                        background: disabled ? '#EFE7DA' : isPivot ? C.goldSoft : C.card,
                        border: disabled ? `2px dashed ${C.inkSoft}` : `2px solid ${C.ink}`,
                        boxShadow: disabled ? 'none' : `3px 3px 0 ${C.ink}`,
                        borderRadius: 12,
                        padding: '10px 12px',
                        cursor: disabled ? 'not-allowed' : 'pointer',
                        color: disabled ? C.inkSoft : C.ink,
                        fontFamily: font.body,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{ fontSize: '1.375rem', filter: disabled ? 'grayscale(1)' : 'none' }}
                      >
                        {a.icon}
                      </span>
                      <span>
                        <span style={{ fontWeight: 800, fontSize: '0.875rem' }}>{a.name}</span>
                        {a.id === 'refactor' && s.week <= refactorNewUntil && (
                          <span
                            style={{
                              background: C.green,
                              color: '#fff',
                              fontSize: '0.6875rem',
                              fontWeight: 800,
                              letterSpacing: 0.8,
                              borderRadius: 99,
                              padding: '2px 7px',
                              marginLeft: 6,
                              verticalAlign: 'middle',
                            }}
                          >
                            NEW
                          </span>
                        )}
                        <span
                          style={{
                            display: 'block',
                            fontFamily: font.mono,
                            fontSize: '0.6875rem',
                            color: C.inkSoft,
                          }}
                        >
                          {a.cost}
                        </span>
                        <div
                          style={{
                            fontSize: '0.78125rem',
                            color: C.inkSoft,
                            lineHeight: 1.4,
                          }}
                        >
                          {a.desc}
                        </div>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="rp-play-right">
          <div className="rp-feed" style={{ marginTop: 16 }}>
            <h2
              style={{
                fontSize: '0.6875rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: 1,
                color: C.inkSoft,
                marginBottom: 6,
              }}
            >
              The feed
            </h2>
            <div style={{ display: 'grid', gap: 6 }}>
              {s.log.slice(0, 8).map((e, i) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: static or front-only-growing lists that are never reordered in place
                  key={i}
                  style={{
                    background:
                      e.k === 'money' ? C.greenSoft : e.k === 'good' ? C.goldSoft : e.k === 'bad' ? C.badSoft : C.card,
                    border: `1.5px solid ${C.ink}`,
                    borderRadius: 10,
                    padding: '8px 10px',
                    fontSize: '0.78125rem',
                    lineHeight: 1.45,
                  }}
                >
                  <span
                    style={{
                      fontFamily: font.mono,
                      fontSize: '0.6875rem',
                      color: C.inkSoft,
                      marginRight: 6,
                    }}
                  >
                    W{e.w}
                  </span>
                  {e.t}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>,
    header,
  )
}
