import { describe, expect, it } from 'vitest'
import {
  dailyModeId,
  dailyNumber,
  dailySeed,
  doActionEffects,
  endOfWeek,
  type GameState,
  MODES,
  type Mode,
  makeSeededRng,
  PRICE,
  pickEvent,
  type Rng,
  START,
  type WorkingState,
} from './engine'

// Guards the design trap called out in TODO.md (Priority 5): a single consumed RNG stream does NOT give
// everyone the same chaos, because different action choices consume different numbers of rolls. The seeded
// RNG derives every roll from hash(seed, week, channel, counter), so week 31's event roll is identical for
// every player regardless of the path they took to week 31.

type Policy = (s: GameState) => string
type Channel = Parameters<Rng>[0]

// Wraps a SeededRng so every roll is recorded as week:channel:index → value.
function recordingRng(seed: string) {
  const seeded = makeSeededRng(seed)
  const rolls = new Map<string, number>()
  let week = 0
  const counters: Record<string, number> = {}
  return {
    rolls,
    setWeek: (w: number) => {
      if (w !== week) {
        week = w
        for (const key of Object.keys(counters)) counters[key] = 0
      }
      seeded.setWeek(w)
    },
    rng: (channel: Channel) => {
      const index = counters[channel] ?? 0
      counters[channel] = index + 1
      const value = seeded.rng(channel)
      rolls.set(`${week}:${channel}:${index}`, value)
      return value
    },
  }
}

// Mirrors the UI turn flow: setWeek → action → pickEvent → event/choice → endOfWeek.
// `policy(state)` returns an action id; `choicePick` selects a or b on choice events.
function playRun(seed: string, mode: Mode, policy: Policy, choicePick: 'a' | 'b' = 'a', maxWeeks = 200) {
  const rec = recordingRng(seed)
  let s: GameState = { ...START, cash: mode.cash, log: [] }
  while (s.week <= maxWeeks) {
    rec.setWeek(s.week)
    let n: WorkingState = doActionEffects(s, policy(s), rec.rng)
    delete n._log
    const ev = pickEvent(n, mode, rec.rng)
    if (ev?.choice) {
      const { log: _log, ...changes } = ev.choice[choicePick].run(n, rec.rng)
      n = { ...n, ...changes }
    } else if (ev?.run) {
      const { log: _log, k: _k, ...changes } = ev.run(n, rec.rng)
      n = { ...n, ...changes }
    }
    n = endOfWeek(n, mode, rec.rng)
    delete n._burnout
    s = n
    if (s.acquired || s.paying * PRICE >= mode.goal || s.cash <= 0) break
    if (mode.deadline && s.week > mode.deadline) break
  }
  return { state: s, rolls: rec.rolls }
}

// Two deliberately different play styles: they consume different numbers of rolls per week
// (talk makes 3–4 action-variance rolls, rest makes 1–2).
const builder: Policy = (s) =>
  s.energy <= 20
    ? 'rest'
    : s.cash < 2500
      ? 'freelance'
      : s.debt >= 40
        ? 'refactor'
        : s.product >= 15 && s.week % 2 === 0
          ? 'ship'
          : 'build'
const talker: Policy = (s) =>
  s.energy <= 30
    ? 'rest'
    : s.cash < 2000 || s.week % 3 === 0
      ? 'freelance'
      : s.talks < 6
        ? 'talk'
        : s.product >= 15
          ? 'ship'
          : 'build'

describe('Daily Challenge determinism', () => {
  it('rolls the same (week, channel, index) on any play path', () => {
    const a = playRun('DAILY-1', MODES.boot, builder, 'a')
    const b = playRun('DAILY-1', MODES.boot, talker, 'b')

    let compared = 0
    for (const [key, valueA] of a.rolls) {
      const valueB = b.rolls.get(key)
      if (valueB === undefined) continue // the other run ended earlier or rolled less
      compared += 1
      expect(valueB, `roll ${key}`).toBe(valueA)
    }
    expect(compared).toBeGreaterThanOrEqual(30)

    // The event-pick gate roll (index 0) is THE shared-story roll: it must match for every week both runs reached.
    const weeks = Math.min(a.state.week, b.state.week)
    for (let w = 1; w < weeks; w += 1) {
      const gateA = a.rolls.get(`${w}:event-pick:0`)
      const gateB = b.rolls.get(`${w}:event-pick:0`)
      if (gateA !== undefined && gateB !== undefined) expect(gateB, `week ${w} event gate`).toBe(gateA)
    }
  })

  it('replays the same seed and the same choices as an identical run', () => {
    const a = playRun('DAILY-7', MODES.boot, builder, 'a')
    const b = playRun('DAILY-7', MODES.boot, builder, 'a')
    expect(b.state).toEqual(a.state)
  })

  it('gives different seeds different runs', () => {
    const a = playRun('DAILY-7', MODES.boot, builder, 'a')
    const b = playRun('DAILY-8', MODES.boot, builder, 'a')
    expect(b.state).not.toEqual(a.state)
  })

  it('returns rolls that are uniform-ish in [0, 1)', () => {
    const { rng, setWeek } = makeSeededRng('SHAPE-TEST')
    const channels: Channel[] = ['event-pick', 'event-effect', 'action-variance', 'end-of-week']
    const rolls = 10000
    let min = 1
    let max = 0
    let sum = 0
    for (let w = 1; w <= rolls / channels.length; w += 1) {
      setWeek(w)
      for (const channel of channels) {
        const value = rng(channel)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThan(1)
        min = Math.min(min, value)
        max = Math.max(max, value)
        sum += value
      }
    }
    const mean = sum / rolls
    expect(mean).toBeGreaterThan(0.47)
    expect(mean).toBeLessThan(0.53)
    expect(min).toBeLessThan(0.01)
    expect(max).toBeGreaterThan(0.99)
  })
})

describe('Daily number, seed and mode', () => {
  it('counts from the launch day', () => {
    expect(dailyNumber('2026-06-12')).toBe(1)
    expect(dailyNumber('2026-06-13')).toBe(2)
    expect(dailyNumber('2027-06-12')).toBe(366)
  })

  it('formats the seed code', () => {
    expect(dailySeed(142)).toBe('DAILY-142')
  })

  it('makes every third daily a VC run', () => {
    expect(dailyModeId(3)).toBe('vc')
    expect(dailyModeId(4)).toBe('boot')
  })
})
