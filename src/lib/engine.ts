// Pure game engine for Ramen Profitable — no React, no DOM.
// Imported by both the UI (RamenProfitable.tsx) and the Monte Carlo balance
// harness (scripts/ramen-sim.mjs), so a mechanic change here is automatically
// reflected in the sim numbers. Keep this file free of browser/React APIs.

// ───────────────────────── helpers ─────────────────────────
export const fmt = (n: number) => `$${Math.round(n).toLocaleString()}`
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// ───────────────────────── rng ─────────────────────────
// All randomness flows through an injected Rng tagged with a channel, so the
// daily-challenge seeded RNG (TODO.md Priority 5) can derive rolls from
// hash(dateSeed, week, channel) without another sweep through game logic.
type RngChannel = 'event-pick' | 'event-effect' | 'action-variance' | 'end-of-week'
export type Rng = (channel: RngChannel) => number
export const defaultRng: Rng = () => Math.random()

// Seeded RNG for the Daily Challenge. Every roll is derived from
// hash(seed, week, channel, counter) — NOT a single consumed stream — so two
// players who make different choices still see the same week-31 celebrity
// tweet. The per-channel counter exists because one week can roll the same
// channel several times (talk makes 3–4 action-variance rolls); it resets
// when the week changes via setWeek().
export interface SeededRng {
  rng: Rng
  setWeek: (w: number) => void
}

function mulberry32(a: number): () => number {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// FNV-1a, good enough for seeding mulberry32
function hashString(str: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

export function makeSeededRng(seed: string): SeededRng {
  let week = 0
  let counters: Partial<Record<RngChannel, number>> = {}
  return {
    setWeek: (w: number) => {
      if (w !== week) {
        week = w
        counters = {}
      }
    },
    rng: (channel: RngChannel) => {
      const i = counters[channel] ?? 0
      counters[channel] = i + 1
      return mulberry32(hashString(`${seed}:${week}:${channel}:${i}`))()
    },
  }
}

// ───────────────────────── daily challenge ─────────────────────────
// Daily #1 = 2026-06-12 (launch day). dateStr is the player's LOCAL date as
// YYYY-MM-DD (Wordle-style: the day rolls over at local midnight).
const DAILY_EPOCH = '2026-06-12'

export function dailyNumber(dateStr: string): number {
  const ms = Date.parse(dateStr) - Date.parse(DAILY_EPOCH)
  return Math.floor(ms / 86_400_000) + 1
}

export const dailySeed = (n: number) => `DAILY-${n}`

// Every 3rd daily is a VC run — "hard mode day". Same rule for everyone, so
// the shared story holds.
export const dailyModeId = (n: number) => (n % 3 === 0 ? 'vc' : 'boot')

const rnd = (rng: Rng, ch: RngChannel, a: number, b: number) => a + rng(ch) * (b - a)
const ri = (rng: Rng, ch: RngChannel, a: number, b: number) => Math.round(rnd(rng, ch, a, b))

// ───────────────────────── tuning ─────────────────────────
// Mutable on purpose: the sim harness overrides these via env vars to explore
// retunes. The game itself never writes to it.
export const TUNING = {
  churnDebt: 0.0004, // weekly churn rate added per point of tech debt
  dragDiv: 150, // build output scaled by (1 − debt/dragDiv)
}

// ───────────────────────── types ─────────────────────────
export interface Mode {
  id: string
  name: string
  icon: string
  cash: number
  burn: number
  goal: number
  deadline: number | null
  blurb: string
}

export interface LogEntry {
  w: number
  t: string
  k?: string
}

export interface GameState {
  week: number
  energy: number
  product: number
  insight: number
  users: number
  paying: number
  hype: number
  debt: number
  burnBump: number
  distracted: number
  taxOwed: number
  taxed: boolean
  seo: boolean
  acquired: boolean
  exitPrice: number
  shippedOnce: boolean
  talks: number
  builds: number
  ships: number
  freelances: number
  pivots: number
  burnouts: number
  minCash: number
  firstShipWeek: number
  celeb: boolean
  mrrHistory: number[]
  cash: number
  log: LogEntry[]
}

export type WorkingState = GameState & { _log?: string; _burnout?: boolean }

type StateUpdate = Partial<Omit<GameState, 'log' | 'week'>>
type EventRunResult = StateUpdate & { log: string; k?: string }
type ChoiceRunResult = StateUpdate & { log: string }

interface EventChoice {
  text: string
  a: { label: string; run: (s: WorkingState, rng: Rng) => ChoiceRunResult }
  b: { label: string; run: (s: WorkingState, rng: Rng) => ChoiceRunResult }
}

export interface GameEvent {
  id: string
  weight: number
  cond: (s: GameState, mode: Mode) => boolean
  run?: (s: WorkingState, rng: Rng) => EventRunResult
  choice?: EventChoice
}

export interface ActionDef {
  id: string
  icon: string
  name: string
  desc: string
  cost: string
}

// ───────────────────────── modes ─────────────────────────
export const MODES: Record<string, Mode> = {
  boot: {
    id: 'boot',
    name: 'Bootstrapped',
    icon: '🌱',
    cash: 5000,
    burn: 375,
    goal: 2000,
    deadline: null,
    blurb: '$5,000 savings · $375/wk burn · reach $2,000 MRR. No deadline, but the math is merciless.',
  },
  vc: {
    id: 'vc',
    name: 'Took VC Money',
    icon: '💰',
    cash: 50000,
    burn: 1150,
    goal: 8000,
    deadline: 60,
    blurb:
      '$50,000 in the bank · $1,150/wk burn (you got an office, oops) · hit $8,000 MRR by week 60 or the board pulls the plug.',
  },
}

export const PRICE = 29
export const START: Omit<GameState, 'cash' | 'log'> = {
  week: 1,
  energy: 80,
  product: 0,
  insight: 0,
  users: 0,
  paying: 0,
  hype: 0,
  debt: 0,
  burnBump: 0,
  distracted: 0,
  taxOwed: 0,
  taxed: false,
  seo: false,
  acquired: false,
  exitPrice: 0,
  shippedOnce: false,
  talks: 0,
  builds: 0,
  ships: 0,
  freelances: 0,
  pivots: 0,
  burnouts: 0,
  minCash: Infinity,
  firstShipWeek: 0, // 0 = never launched
  celeb: false,
  mrrHistory: [], // never mutated in place — endOfWeek always replaces it
}

// ───────────────────────── actions ─────────────────────────
export const ACTIONS: ActionDef[] = [
  {
    id: 'build',
    icon: '🔨',
    name: 'Build',
    desc: 'Write code. Ship features. More effective when you know what users want.',
    cost: '−15 energy',
  },
  {
    id: 'talk',
    icon: '💬',
    name: 'Talk to users',
    desc: 'DMs, calls, coffee chats. Gains insight — the multiplier on everything else.',
    cost: '−10 energy',
  },
  {
    id: 'ship',
    icon: '🚀',
    name: 'Launch / Ship update',
    desc: 'Put it in front of people. Converts product + hype into users and MRR. Every ship adds a little tech debt.',
    cost: '−20 energy · needs product ≥ 15 · +5 tech debt',
  },
  {
    id: 'refactor',
    icon: '🧹',
    name: 'Refactor',
    desc: 'Pay down tech debt before it slows your builds and breaks your servers.',
    cost: '−15 energy · −25 tech debt',
  },
  {
    id: 'pivot',
    icon: '🔄',
    name: 'Pivot',
    desc: 'Burn the boats. Keep the lessons, lose most users — but every future build hits harder.',
    cost: '−25 energy · needs insight ≥ 20',
  },
  {
    id: 'freelance',
    icon: '💼',
    name: 'Freelance gig',
    desc: 'Trade a week for cash. Extends runway, builds nothing.',
    cost: '−20 energy · ≈ +$1,100',
  },
  {
    id: 'rest',
    icon: '😴',
    name: 'Rest',
    desc: 'Sleep. Walk. See humans. Low energy makes everything worse.',
    cost: '+30 energy',
  },
]

// ───────────────────────── events ─────────────────────────
const EVENTS: GameEvent[] = [
  {
    id: 'crash',
    weight: 3,
    cond: (s) => s.users > 40,
    choice: {
      text: '🔥 Your server falls over at 2am. Users are tweeting screenshots of the error page.',
      a: {
        label: 'Pay $250 for emergency help — fixed fast',
        run: (s) => ({
          cash: s.cash - 250,
          log: 'Crisis averted for $250. Users barely noticed.',
        }),
      },
      b: {
        label: 'Fix it yourself overnight (free, lose some users)',
        run: (s) => ({
          energy: s.energy - 15,
          users: Math.round(s.users * 0.88),
          paying: Math.round(s.paying * 0.94),
          log: 'You fixed it at 6am. Lost some users and most of your soul.',
        }),
      },
    },
  },
  {
    id: 'hn',
    weight: 2,
    cond: (s) => s.product >= 35 && s.hype >= 15 && s.shippedOnce,
    run: (s, rng) => {
      const newU = ri(rng, 'event-effect', 40, 120)
      return {
        users: s.users + newU,
        hype: clamp(s.hype + 20, 0, 100),
        log: `🔶 You hit the Hacker News front page! +${newU} signups. The comments are 50% praise, 50% “I could build this in a weekend.”`,
        k: 'good',
      }
    },
  },
  {
    id: 'viral',
    weight: 3,
    cond: (s) => s.shippedOnce,
    run: (s, rng) => ({
      hype: clamp(s.hype + 15, 0, 100),
      users: s.users + ri(rng, 'event-effect', 5, 20),
      log: '🐦 Your build-in-public thread goes mini-viral. Hype is up.',
      k: 'good',
    }),
  },
  {
    id: 'churnwave',
    weight: 3,
    cond: (s) => s.paying >= 4,
    run: (s, rng) => {
      const lost = Math.max(1, Math.round(s.paying * rnd(rng, 'event-effect', 0.1, 0.2)))
      return {
        paying: s.paying - lost,
        log: `📉 Churn wave: ${lost} customer${lost > 1 ? 's' : ''} cancelled. One left feedback: “cool but I forgot it existed.”`,
        k: 'bad',
      }
    },
  },
  {
    id: 'competitor',
    weight: 3,
    cond: (s) => s.shippedOnce,
    run: (s) => ({
      hype: clamp(s.hype - 12, 0, 100),
      log: '😬 A VC-funded competitor launches with your exact tagline. Their landing page is better. Their product isn’t.',
      k: 'bad',
    }),
  },
  {
    id: 'consulting',
    weight: 2,
    cond: (s) => s.talks >= 2,
    choice: {
      text: '📩 A cold DM: a founder you talked to wants to pay you $2,000 for a two-week consulting sprint.',
      a: {
        label: 'Take it — runway is oxygen',
        run: (s) => ({
          cash: s.cash + 2000,
          energy: s.energy - 25,
          log: '+$2,000 banked. Two weeks of someone else’s roadmap.',
        }),
      },
      b: {
        label: 'Decline — stay focused',
        run: (s) => ({
          insight: s.insight + 4,
          log: 'You said no. It hurt. But the focus felt right.',
        }),
      },
    },
  },
  {
    id: 'laptop',
    weight: 2,
    cond: () => true,
    run: (s) => ({
      cash: s.cash - 700,
      log: '💻 Your laptop screen dies. $700 you didn’t budget for.',
      k: 'bad',
    }),
  },
  {
    id: 'fanmail',
    weight: 3,
    cond: (s) => s.users > 10,
    run: (s) => ({
      energy: clamp(s.energy + 15, 0, 100),
      log: '💌 A user emails: “this saved my week, please never shut down.” You read it four times.',
      k: 'good',
    }),
  },
  {
    id: 'wedding',
    weight: 1,
    cond: (s) => s.week > 8,
    choice: {
      text: '💒 Your best friend’s wedding is this weekend. Flights are $350 and you’re behind on everything.',
      a: {
        label: 'Go ($350) — you need this',
        run: (s) => ({
          cash: s.cash - 350,
          energy: clamp(s.energy + 25, 0, 100),
          log: 'You went. You danced. You remembered you’re a person.',
        }),
      },
      b: {
        label: 'Skip it and grind',
        run: (s) => ({
          energy: s.energy - 10,
          product: s.product + 4,
          log: 'You shipped a feature. The group chat photos hurt more than expected.',
        }),
      },
    },
  },
  {
    id: 'imposter',
    weight: 2,
    cond: (s) => s.energy < 40,
    run: (s) => ({
      energy: clamp(s.energy - 10, 0, 100),
      log: '🌧️ 1am spiral: everyone on Twitter is doing better than you. (They’re not. But it costs energy anyway.)',
      k: 'bad',
    }),
  },
  {
    id: 'domain',
    weight: 1,
    cond: (s) => s.shippedOnce,
    run: (_s) => ({
      log: '“Acquisition offer”: someone offers $500… for your domain name. You screenshot it for the memoir.',
      k: 'info',
    }),
  },
  {
    id: 'toolcredit',
    weight: 2,
    cond: () => true,
    run: (s) => ({
      product: s.product + 3,
      log: '🎁 A dev tool gives you free startup credits. Small boost to the product.',
      k: 'good',
    }),
  },
  {
    id: 'podcast',
    weight: 1,
    cond: (s) => s.paying >= 10,
    run: (s, rng) => ({
      hype: clamp(s.hype + 18, 0, 100),
      users: s.users + ri(rng, 'event-effect', 10, 30),
      log: '🎙️ A niche podcast has you on to talk about your journey. Signups trickle in for days.',
      k: 'good',
    }),
  },
  {
    id: 'pivotnudge',
    weight: 2,
    cond: (s) => s.shippedOnce && s.insight >= 20 && s.paying < 8 && s.week > 12,
    run: (_s) => ({
      log: '🤔 A user says: “honestly I’d pay for the OTHER thing you mentioned.” Hmm. (Pivot is on the table.)',
      k: 'info',
    }),
  },
  {
    id: 'board',
    weight: 4,
    cond: (s, mode) => mode.id === 'vc' && s.week > 6,
    run: (s) => ({
      energy: clamp(s.energy - 8, 0, 100),
      log: '🏛️ Board check-in. Someone says “what does the hockey stick look like?” You show a graph. There is silence.',
      k: 'bad',
    }),
  },
  {
    id: 'presspass',
    weight: 2,
    cond: (s, mode) => mode.id === 'vc' && s.shippedOnce,
    run: (s, rng) => ({
      hype: clamp(s.hype + 12, 0, 100),
      users: s.users + ri(rng, 'event-effect', 15, 40),
      log: '📰 Your investor intros you to a TechCrunch writer. A small puff piece runs. Signups bump.',
      k: 'good',
    }),
  },
  {
    id: 'debtcrash',
    weight: 2,
    cond: (s) => s.debt >= 45 && s.debt < 70,
    run: (s) => ({
      users: Math.round(s.users * 0.92),
      energy: clamp(s.energy - 10, 0, 100),
      log: '🍝 The deploy pipeline collapsed under tech debt. An outage, a scramble, some angry users. (Refactor, maybe?)',
      k: 'bad',
    }),
  },
  {
    id: 'debtmelt',
    weight: 6,
    cond: (s) => s.debt >= 70,
    run: (s) => ({
      users: Math.round(s.users * 0.88),
      paying: Math.round(s.paying * 0.9),
      energy: clamp(s.energy - 12, 0, 100),
      log: '🔥🍝 Full meltdown: data loss, six-hour outage, refund requests. The codebase is held together with prayers. Paying customers are leaving.',
      k: 'bad',
    }),
  },
  {
    id: 'copycat',
    weight: 1,
    cond: (s) => s.shippedOnce && s.product >= 25,
    run: (s) => ({
      product: Math.max(0, s.product - 8),
      log: '👯 A copycat ships your flagship feature, pixel for pixel. Your edge just got duller.',
      k: 'bad',
    }),
  },
  {
    id: 'bigaccount',
    weight: 1,
    cond: (s) => s.paying >= 30,
    run: (s) => {
      const lost = Math.max(3, Math.round(s.paying * 0.08))
      return {
        paying: s.paying - lost,
        hype: clamp(s.hype - 5, 0, 100),
        log: `💔 Your biggest account churned — ${lost} seats gone with one email. “Budget cuts. Nothing personal.”`,
        k: 'bad',
      }
    },
  },
  {
    id: 'celebrity',
    weight: 0.5,
    cond: (s) => s.shippedOnce && s.users > 20,
    run: (s, rng) => {
      const u = ri(rng, 'event-effect', 150, 350)
      return {
        users: s.users + u,
        hype: clamp(s.hype + 40, 0, 100),
        celeb: true,
        log: `🦄 A celebrity you’ve never met tweets your product unprompted. +${u} users overnight. You refresh the dashboard 50 times.`,
        k: 'good',
      }
    },
  },
  {
    id: 'seo',
    weight: 2,
    cond: (s) => !s.seo && s.product >= 60 && s.week > 20 && s.shippedOnce,
    run: (_s) => ({
      seo: true,
      log: '🧲 Your docs start ranking on Google. A steady trickle of new users begins — and it compounds.',
      k: 'good',
    }),
  },
  {
    id: 'acquire',
    weight: 2,
    cond: (s) => s.week > 20 && s.paying >= 25,
    choice: {
      text: '🤝 A bigger competitor emails: “We’d like to acquire you.” The number on the term sheet is real money — but the journey would be over.',
      a: {
        label: 'Take the money — sell the company',
        run: (s) => ({
          acquired: true,
          exitPrice: 8000 + s.paying * 400,
          log: 'You signed. Wire received. It’s over — and it’s real.',
        }),
      },
      b: {
        label: 'Decline — this thing is just getting started',
        run: (s) => ({
          hype: clamp(s.hype + 10, 0, 100),
          insight: clamp(s.insight + 3, 0, 100),
          log: 'You said no and slept terribly. The roadmap is yours again — and the story is spreading.',
        }),
      },
    },
  },
  {
    id: 'whale',
    weight: 2,
    cond: (s) => s.shippedOnce && s.paying >= 5,
    choice: {
      text: '🐳 A whale customer offers $1,500 prepaid for the year — if you build their custom feature first.',
      a: {
        label: 'Take it — the next 2 build weeks are theirs',
        run: (s) => ({
          cash: s.cash + 1500,
          distracted: s.distracted + 2,
          log: '+$1,500 banked. Your roadmap now has a whale-shaped detour.',
        }),
      },
      b: {
        label: 'Decline — protect the roadmap',
        run: (s) => ({
          insight: clamp(s.insight + 3, 0, 100),
          log: 'You said no to a whale. Now you know exactly what big customers want — and what it costs.',
        }),
      },
    },
  },
  {
    id: 'platform',
    weight: 1,
    cond: (s) => s.week > 10 && s.burnBump === 0 && s.shippedOnce,
    choice: {
      text: '🤖 The platform your product is built on doubles its API prices. Effective immediately.',
      a: {
        label: 'Absorb it — +$100/wk burn, forever',
        run: (_s) => ({
          burnBump: 100,
          log: 'You ate the price hike. The invoice stings every single week now.',
        }),
      },
      b: {
        label: 'Migrate off — next 2 build weeks produce nothing',
        run: (s) => ({
          distracted: s.distracted + 2,
          log: 'Migration started. Two weeks of plumbing nobody will ever see.',
        }),
      },
    },
  },
  {
    id: 'churner',
    weight: 2,
    cond: (s) => s.paying >= 8,
    choice: {
      text: '🧨 Two customers are about to cancel. One of them asks for a call before they go.',
      a: {
        label: 'Take the calls — exhausting but you learn why',
        run: (s) => ({
          energy: s.energy - 10,
          insight: clamp(s.insight + 4, 0, 100),
          log: 'You talked them off the ledge and learned why people leave. Exhausting. Worth it.',
        }),
      },
      b: {
        label: 'Let them go — protect the week',
        run: (s) => ({
          paying: Math.max(0, s.paying - 2),
          log: 'Two cancellations processed quietly. The dashboard dipped.',
        }),
      },
    },
  },
  {
    id: 'tax',
    weight: 1,
    cond: (s, mode) => mode.id === 'boot' && s.week > 20 && !s.taxed,
    choice: {
      text: '💸 The tax office found you. $600 due on your freelance and subscription income.',
      a: {
        label: 'Pay it now ($600)',
        run: (s) => ({
          cash: s.cash - 600,
          taxed: true,
          log: 'Paid in full. The ramen budget weeps.',
        }),
      },
      b: {
        label: 'Payment plan — $250/wk for 3 weeks',
        run: (_s) => ({
          taxOwed: 3,
          taxed: true,
          log: 'Payment plan accepted. Three weeks of $250 instalments start now.',
        }),
      },
    },
  },
  {
    id: 'sick',
    weight: 1,
    cond: (s) => s.week > 5,
    choice: {
      text: '🦠 You wake up with a fever. The kind that has opinions about your roadmap.',
      a: {
        label: 'Push through (−15 energy)',
        run: (s) => ({
          energy: s.energy - 15,
          log: 'You worked through the fever. The commit history shows it.',
        }),
      },
      b: {
        label: 'Actually rest (+15 energy, hype −5)',
        run: (s) => ({
          energy: clamp(s.energy + 15, 0, 100),
          hype: clamp(s.hype - 5, 0, 100),
          log: 'Soup, sleep, zero notifications. You went quiet online for a week.',
        }),
      },
    },
  },
]

// ───────────────────────── core logic ─────────────────────────
export function doActionEffects(s: GameState, id: string, rng: Rng): WorkingState {
  const n: WorkingState = { ...s }
  const lowEnergy = n.energy < 25 ? 0.6 : 1
  const pivotMult = 1 + 0.25 * Math.min(n.pivots, 2)
  if (id === 'build') {
    n.energy -= 15
    n.builds++
    if (n.distracted > 0) {
      n.distracted--
      n._log = '🔨 A full week of work that added nothing to the product — the detour bill came due.'
    } else {
      const debtDrag = 1 - n.debt / TUNING.dragDiv
      const gain = (8 + n.insight * 0.35) * lowEnergy * pivotMult * debtDrag * rnd(rng, 'action-variance', 0.8, 1.2)
      n.product = clamp(n.product + gain, 0, 100)
      n._log =
        n.insight < 8
          ? '🔨 You built features all week. For whom? Unclear. (Talk to users for direction.)'
          : `🔨 Productive week. You built exactly what users asked for. Product +${Math.round(gain)}.${n.debt >= 45 ? ' (Tech debt is slowing you down.)' : n.pivots > 0 ? ' (Pivot focus bonus applied.)' : ''}`
    }
  } else if (id === 'talk') {
    n.energy -= 10
    const gain = ri(rng, 'action-variance', 7, 12)
    n.insight = clamp(n.insight + gain, 0, 100)
    n.talks++
    n._log = `💬 ${ri(rng, 'action-variance', 3, 8)} user conversations. Insight +${gain}. One person described a problem you’d never considered.`
    if (n.shippedOnce && rng('action-variance') < 0.3) {
      const u = ri(rng, 'action-variance', 1, 4)
      n.users += u
      n._log += ` ${u} of them signed up on the spot.`
    }
  } else if (id === 'ship') {
    n.energy -= 20
    n.ships++
    const quality = n.product * (0.5 + n.insight / 100)
    const newU = Math.max(
      1,
      Math.round((quality / 8) * (1 + n.hype / 60) * rnd(rng, 'action-variance', 0.6, 1.6) * lowEnergy),
    )
    const newPaying = Math.round(newU * (0.06 + n.insight * 0.0025)) + Math.round((n.users - n.paying) * 0.03)
    n.users += newU
    n.paying = clamp(n.paying + Math.max(0, newPaying), 0, n.users)
    n.hype = clamp(n.hype + (n.shippedOnce ? 8 : 18), 0, 100)
    n._log = n.shippedOnce
      ? `🚀 Update shipped. +${newU} users, +${Math.max(0, newPaying)} paying. The changelog tweet got 11 likes.`
      : `🚀 YOU LAUNCHED. +${newU} users, +${Math.max(0, newPaying)} paying. It’s embarrassing. It’s live. That’s the point.`
    if (!n.shippedOnce) n.firstShipWeek = n.week
    n.shippedOnce = true
    n.product = clamp(n.product - 5, 0, 100)
    n.debt = clamp(n.debt + 5, 0, 100)
  } else if (id === 'refactor') {
    n.energy -= 15
    n.debt = Math.max(0, n.debt - 25)
    n.product = clamp(n.product + 2, 0, 100)
    n._log = '🧹 You refactored the spaghetti. Deploys are boring again. (Tech debt −25.)'
  } else if (id === 'pivot') {
    n.energy -= 25
    n.pivots++
    n.product = Math.round(n.product * 0.4)
    n.debt = Math.round(n.debt * 0.4)
    n.users = Math.round(n.users * 0.3)
    n.paying = Math.round(n.paying * 0.5)
    n.hype = 5
    n.insight = clamp(n.insight + 18, 0, 100)
    n._log = `🔄 PIVOT #${n.pivots}. You killed the roadmap and rebuilt around what users actually said. Most users left — but ${n.paying} paying customers followed you. Future builds are sharper now.`
  } else if (id === 'freelance') {
    n.energy -= 20
    const pay = ri(rng, 'action-variance', 900, 1400)
    n.cash += pay
    n.freelances++
    n._log = `💼 Freelance week: +${fmt(pay)}. Runway extended. Roadmap untouched.`
  } else if (id === 'rest') {
    n.energy = clamp(n.energy + 30, 0, 100)
    n._log = '😴 You rested. Slept 9 hours. Had one shower idea.'
    if (rng('action-variance') < 0.35) {
      n.insight = clamp(n.insight + 3, 0, 100)
      n._log += ' (Insight +3 — it was a good shower idea.)'
    }
  }
  n.energy = clamp(n.energy, 0, 100)
  return n
}

export function pickEvent(s: GameState, mode: Mode, rng: Rng): GameEvent | null {
  if (rng('event-pick') > 0.45) return null
  const pool = EVENTS.filter((e) => e.cond(s, mode))
  if (!pool.length) return null
  const total = pool.reduce((a, e) => a + e.weight, 0)
  let r = rng('event-pick') * total
  for (const e of pool) {
    r -= e.weight
    if (r <= 0) return e
  }
  return pool[pool.length - 1]
}

export function endOfWeek(s: WorkingState, mode: Mode, rng: Rng): WorkingState {
  const n: WorkingState = { ...s }
  delete n._burnout
  if (n.paying > 0) {
    const churnRate = clamp(0.06 - n.product * 0.0005 + n.debt * TUNING.churnDebt, 0.01, 0.1)
    const lost = rng('end-of-week') < churnRate * n.paying ? Math.max(0, Math.round(n.paying * churnRate)) : 0
    n.paying -= lost
  }
  if (n.hype > 5 && n.users > 0) {
    n.users += Math.round(n.users * (n.hype / 400) * rng('end-of-week'))
    n.hype = clamp(n.hype - 2, 0, 100)
  }
  if (n.seo && n.shippedOnce) n.users += ri(rng, 'end-of-week', 2, 4)
  const burn = mode.burn + n.burnBump
  const mrr = n.paying * PRICE
  n.cash += mrr / 4.33 - burn
  if (n.taxOwed > 0) {
    n.cash -= 250
    n.taxOwed--
  }
  n.week += 1
  let weeksElapsed = 1
  if (n.energy <= 0) {
    n.energy = 45
    n.week += 2
    n.cash -= burn * 2
    n._burnout = true
    n.burnouts++
    weeksElapsed = 3
  }
  n.minCash = Math.min(n.minCash, n.cash)
  n.mrrHistory = [...n.mrrHistory, ...Array.from({ length: weeksElapsed }, () => mrr)]
  return n
}

// ───────────────────────── run summary (card / grades / titles) ─────────────────────────
export type RunOutcome = 'won' | 'acquired' | 'cash' | 'board'

// MRR-over-time sparkline for the run card, scaled against the mode goal.
// Won/acquired runs end on the 🍜 instead of a 12th block.
export function sparkline(history: number[], goal: number, ate: boolean): string {
  const blocks = '▁▂▃▄▅▆▇█'
  const slots = ate ? 11 : 12
  if (!history.length) return ate ? `${'▁'.repeat(slots)}🍜` : '▁'.repeat(slots)
  const out: string[] = []
  for (let i = 0; i < slots; i++) {
    const idx = Math.min(history.length - 1, Math.ceil(((i + 1) * history.length) / slots) - 1)
    const lvl = Math.min(blocks.length - 1, Math.floor((history[idx] / goal) * blocks.length))
    out.push(blocks[Math.max(0, lvl)])
  }
  return out.join('') + (ate ? '🍜' : '')
}

// GRADES_V2 — calibrated 2026-06-11 against scripts/ramen-sim.mjs
// "Drumbeat + refactor" win-week percentiles (S ≤ p10, A ≤ p25, B ≤ p50,
// C ≤ p75, else D). RECALIBRATE after ANY mechanic change — see TODO.md.
const GRADES_V2: Record<string, { S: number; A: number; B: number; C: number }> = {
  boot: { S: 37, A: 44, B: 53, C: 63 },
  vc: { S: 41, A: 45, B: 48, C: 53 },
}

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D'

export function gradeForWin(modeId: string, winWeek: number): Grade {
  const g = GRADES_V2[modeId]
  if (!g) return 'B'
  if (winWeek <= g.S) return 'S'
  if (winWeek <= g.A) return 'A'
  if (winWeek <= g.B) return 'B'
  if (winWeek <= g.C) return 'C'
  return 'D'
}

// One title per run, first match wins — rarest stories first.
export function runTitle(s: GameState, outcome: RunOutcome, mode: Mode): string {
  const won = outcome === 'won'
  if (outcome === 'acquired') return s.minCash < 300 ? 'Sold From the Brink' : 'The Exit'
  if (won && s.minCash < 300) return 'Phoenix'
  if (s.burnouts >= 3) return `Burnout Collector (×${s.burnouts})`
  if (won && s.celeb) return 'Lottery Winner'
  if (won && s.week >= 80) return 'The Long Game'
  if (won && s.ships >= 20) return 'The Machine'
  if (won && s.pivots >= 2) return 'Serial Pivoter'
  if (won && s.pivots === 0 && s.burnouts === 0) return 'Zero-Pivot Purist'
  if (won) return 'Ramen Profitable'
  if (!s.shippedOnce) return 'Builder in the Void'
  if (s.talks === 0) return 'The Hermit'
  if (s.paying * PRICE >= mode.goal * 0.8) return 'So Close'
  if (s.freelances >= 8) return 'The Consultant'
  return outcome === 'board' ? 'Death by Deadline' : 'Out of Ramen'
}

// ───────────────────────── achievements ─────────────────────────
export interface Achievement {
  id: string
  icon: string
  name: string
  desc: string
  test: (s: GameState, outcome: RunOutcome, mode: Mode) => boolean
}

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'early',
    icon: '🚢',
    name: 'Embarrassingly Early',
    desc: 'Launch by week 3.',
    test: (s) => s.firstShipWeek > 0 && s.firstShipWeek <= 3,
  },
  {
    id: 'nosleep',
    icon: '☕',
    name: 'Never Slept',
    desc: 'Win without a single burnout.',
    test: (s, o) => o === 'won' && s.burnouts === 0,
  },
  {
    id: 'necromancer',
    icon: '🧟',
    name: 'Necromancer',
    desc: 'Win after your cash dips below $200.',
    test: (s, o) => o === 'won' && s.minCash < 200,
  },
  {
    id: 'bootwin',
    icon: '🌱',
    name: 'Ramen Profitable',
    desc: 'Win a bootstrapped run.',
    test: (_s, o, m) => o === 'won' && m.id === 'boot',
  },
  {
    id: 'vcwin',
    icon: '🏛️',
    name: 'Board Slayer',
    desc: 'Hit the VC target before week 60.',
    test: (_s, o, m) => o === 'won' && m.id === 'vc',
  },
  {
    id: 'exit',
    icon: '🤝',
    name: 'Cashed Out',
    desc: 'Sell the company.',
    test: (_s, o) => o === 'acquired',
  },
  {
    id: 'machine',
    icon: '⚙️',
    name: 'The Machine',
    desc: 'Ship 20 times in one run.',
    test: (s) => s.ships >= 20,
  },
  {
    id: 'pivoter',
    icon: '🔄',
    name: 'Serial Pivoter',
    desc: 'Win with two or more pivots.',
    test: (s, o) => o === 'won' && s.pivots >= 2,
  },
  {
    id: 'lottery',
    icon: '🦄',
    name: 'Lottery Winner',
    desc: 'Get the celebrity tweet.',
    test: (s) => s.celeb,
  },
  {
    id: 'longgame',
    icon: '🐢',
    name: 'The Long Game',
    desc: 'Win at week 80 or later.',
    test: (s, o) => o === 'won' && s.week >= 80,
  },
]
