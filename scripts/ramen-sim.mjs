// Monte Carlo balance harness for the Ramen Profitable game.
//
// Imports the REAL game engine (src/lib/engine.ts) — no hand-ported
// copy. Any mechanic change in engine.ts is automatically reflected here; this
// file only contains player policies and the scenario runner.
//
// Run:  bun run sim
//       (or: node --experimental-strip-types scripts/ramen-sim.mjs)
// Env:  REFACTOR_AT=40 CHURN_DEBT=0.0004 DRAG_DIV=150  (defaults = shipped tuning)
//
// Tuning targets (see TODO.md):
//   boot skilled >= 93%, VC skilled >= 88%, VC casual >= 55%
import {
  defaultRng,
  doActionEffects,
  endOfWeek,
  gradeForWin,
  MODES,
  PRICE,
  pickEvent,
  START,
  TUNING,
} from '../src/lib/engine.ts'

const REFACTOR_AT = +process.env.REFACTOR_AT || 40
if (process.env.CHURN_DEBT) TUNING.churnDebt = +process.env.CHURN_DEBT
if (process.env.DRAG_DIV) TUNING.dragDiv = +process.env.DRAG_DIV

// ───── choice-event heuristics (what a sensible player picks) ─────
function chooseBranch(id, s, mode, accepts) {
  if (id === 'crash') return s.cash >= 700 ? 'a' : 'b'
  if (id === 'consulting') return s.cash < 4000 && s.energy >= 35 ? 'a' : 'b'
  if (id === 'wedding') return s.cash >= 1200 && s.energy <= 75 ? 'a' : 'b'
  if (id === 'acquire') return accepts?.acquire ? 'a' : 'b'
  if (id === 'whale') return mode.id === 'boot' && s.cash < 2500 ? 'a' : 'b'
  if (id === 'platform') return mode.id === 'vc' ? 'a' : 'b'
  if (id === 'churner') return s.energy >= 35 ? 'a' : 'b'
  if (id === 'tax') return s.cash >= 1800 ? 'a' : 'b'
  if (id === 'sick') return s.energy < 60 ? 'b' : 'a'
  return 'a'
}

function playWeek(s, mode, action, accepts, stats) {
  if (action === 'ship' && s.product < 15) action = 'build'
  if (action === 'pivot' && (s.insight < 20 || !s.shippedOnce)) action = 'talk'
  let n = doActionEffects(s, action, defaultRng)
  delete n._log
  const ev = pickEvent(n, mode, defaultRng)
  if (ev) {
    let res
    if (ev.choice) {
      if (ev.id === 'acquire') stats.offered++
      const which = chooseBranch(ev.id, n, mode, accepts)
      res = ev.choice[which].run(n, defaultRng)
    } else {
      res = ev.run(n, defaultRng)
    }
    const changes = { ...res }
    delete changes.log
    delete changes.k
    n = { ...n, ...changes }
  }
  n = endOfWeek(n, mode, defaultRng)
  if (n._burnout) {
    stats.burnouts++
    delete n._burnout
  }
  let result = null
  if (n.acquired) result = 'acquired'
  else if (n.paying * PRICE >= mode.goal) result = 'won'
  else if (n.cash <= 0) result = 'cash'
  else if (mode.deadline && n.week > mode.deadline) result = 'board'
  return { result, s: n }
}

// ───── policies ─────
function drumbeatRefactor(s, mode) {
  if (s.energy < 25) return 'rest'
  if (mode.id === 'boot' && s.cash < 1500) return 'freelance'
  if (!s.shippedOnce) {
    if (s.talks < 3) return 'talk'
    if (s.product < 40) return s.energy < 30 ? 'rest' : 'build'
    return s.energy < 35 ? 'rest' : 'ship'
  }
  if (s.debt >= REFACTOR_AT) return 'refactor'
  if (s.insight < 60 && s.ships % 2 === 1 && s.talks < 10) return 'talk'
  if (s.product < 50) return s.energy < 30 ? 'rest' : 'build'
  if (s.energy < 45) return 'rest'
  return 'ship'
}

function drumbeatNoRefactor(s, mode) {
  if (s.energy < 25) return 'rest'
  if (mode.id === 'boot' && s.cash < 1500) return 'freelance'
  if (!s.shippedOnce) {
    if (s.talks < 3) return 'talk'
    if (s.product < 40) return s.energy < 30 ? 'rest' : 'build'
    return s.energy < 35 ? 'rest' : 'ship'
  }
  if (s.insight < 60 && s.ships % 2 === 1 && s.talks < 10) return 'talk'
  if (s.product < 50) return s.energy < 30 ? 'rest' : 'build'
  if (s.energy < 45) return 'rest'
  return 'ship'
}

function casual(s, mode, mem) {
  if (s.energy < 35) return 'rest'
  if (mode.id === 'boot' && s.cash < 1200) return 'freelance'
  if (!s.shippedOnce) {
    if (s.talks < 2) return 'talk'
    if (s.product < 30) return 'build'
    return 'ship'
  }
  if (s.debt >= 65) return 'refactor'
  if (s.product < 35) return 'build'
  const seq = ['ship', 'rest', 'build']
  return seq[mem.i++ % 3]
}

function fastCadence(s, mode) {
  if (s.energy < 25) return 'rest'
  if (mode.id === 'boot' && s.cash < 1500) return 'freelance'
  if (!s.shippedOnce) {
    if (s.product < 15) return 'build'
    return 'ship'
  }
  if (s.talks < 4) return 'talk'
  if (s.debt >= REFACTOR_AT) return 'refactor'
  if (s.insight < 60 && s.ships % 2 === 1 && s.talks < 10) return 'talk'
  if (s.product < 50) return s.energy < 30 ? 'rest' : 'build'
  if (s.energy < 45) return 'rest'
  return 'ship'
}

// old-guide 4-week cycle, no refactor (the "build big" rhythm the guide warns about)
function oldSprint(s, _mode, mem) {
  if (!s.shippedOnce) {
    if (s.talks < 3) return 'talk'
    if (s.energy < 35) return 'rest'
    if (s.product < 55) return 'build'
    return 'ship'
  }
  if (mem.talked === undefined) {
    mem.talked = true
    return 'talk'
  }
  if (s.energy < 30) return 'rest'
  const seq = ['build', 'rest', 'build', 'ship']
  const a = seq[mem.i % 4]
  mem.i++
  if (a === 'ship' && s.product < 15) return 'build'
  return a
}

// ───── runner ─────
function simulate(modeId, policy, accepts, maxWeeks = 200) {
  const mode = MODES[modeId]
  let s = { ...START, cash: mode.cash, log: [] }
  const stats = { offered: 0, burnouts: 0 }
  const mem = { i: 0 }
  while (s.week <= maxWeeks) {
    const step = playWeek(s, mode, policy(s, mode, mem), accepts, stats)
    s = step.s
    if (step.result) return { result: step.result, s, stats }
  }
  return { result: 'timeout', s, stats }
}

const N = 5000
const scenarios = [
  ['vc', 'OLD 4-week cycle (v2 rules)', oldSprint, {}],
  ['boot', 'Fast launch + refactor', fastCadence, {}],
  ['vc', 'Fast launch + refactor', fastCadence, {}],
  ['boot', 'Drumbeat + refactor', drumbeatRefactor, {}],
  ['boot', 'Drumbeat, NEVER refactor', drumbeatNoRefactor, {}],
  ['boot', 'Casual player', casual, {}],
  ['boot', 'Drumbeat + accept acquisition', drumbeatRefactor, { acquire: true }],
  ['vc', 'Drumbeat + refactor', drumbeatRefactor, {}],
  ['vc', 'Drumbeat, NEVER refactor', drumbeatNoRefactor, {}],
  ['vc', 'Casual player', casual, {}],
]

console.log(`refactor at debt>=${REFACTOR_AT}, churn+=debt*${TUNING.churnDebt}, drag /${TUNING.dragDiv}`)
for (const [modeId, name, policy, accepts] of scenarios) {
  const outcomes = { won: 0, acquired: 0, cash: 0, board: 0, timeout: 0 }
  const winWeeks = []
  let offeredRuns = 0,
    debtSum = 0
  for (let i = 0; i < N; i++) {
    const { result, s, stats } = simulate(modeId, policy, accepts)
    outcomes[result]++
    if (result === 'won' || result === 'acquired') winWeeks.push(s.week)
    if (stats.offered > 0) offeredRuns++
    debtSum += s.debt
  }
  winWeeks.sort((a, b) => a - b)
  const pct = (p) => (winWeeks.length ? winWeeks[Math.floor(winWeeks.length * p)] : '-')
  const grades = { S: 0, A: 0, B: 0, C: 0, D: 0 }
  for (const w of winWeeks) grades[gradeForWin(modeId, w)]++
  const gradeStr = winWeeks.length
    ? Object.entries(grades)
        .map(([g, c]) => `${g} ${((100 * c) / winWeeks.length).toFixed(0)}%`)
        .join(' ')
    : '-'
  console.log(
    `${modeId.toUpperCase().padEnd(4)} ${name.padEnd(30)} win ${((100 * outcomes.won) / N).toFixed(1).padStart(5)}%  acq ${((100 * outcomes.acquired) / N).toFixed(1).padStart(4)}%  ` +
      `died(cash ${((100 * outcomes.cash) / N).toFixed(1)}% board ${((100 * outcomes.board) / N).toFixed(1)}% t/o ${((100 * outcomes.timeout) / N).toFixed(1)}%)  ` +
      `wk p10/p25/med/p75/p90: ${pct(0.1)}/${pct(0.25)}/${pct(0.5)}/${pct(0.75)}/${pct(0.9)}  ` +
      `grades: ${gradeStr}  offer seen: ${((100 * offeredRuns) / N).toFixed(0)}%  avg end debt: ${(debtSum / N).toFixed(0)}`,
  )
}
