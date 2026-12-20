import type React from 'react'
import { useState } from 'react'
import { AUTHOR_URL, GAME_HREF, SAY42_URL } from '../lib/site'

// Numbers in this guide are claims about the live game. After ANY retune in
// engine.ts, re-verify them against scripts/ramen-sim.mjs (see TODO.md).

interface Step {
  week: string
  dot: 'talk' | 'build' | 'rest' | 'ship' | 'loop' | 'pivot'
  action: React.ReactNode
  actionClass?: string
  note?: React.ReactNode
  energy?: string
}

interface Strategy {
  badge: string
  badgeClass: 'badge-safe' | 'badge-risky' | 'badge-ceiling'
  title: string
  sub: React.ReactNode
  steps: Step[]
  legend?: boolean
  warn: React.ReactNode
}

const LEGEND: { dot: Step['dot']; label: string }[] = [
  { dot: 'talk', label: 'Talk' },
  { dot: 'build', label: 'Build' },
  { dot: 'rest', label: 'Rest' },
  { dot: 'ship', label: 'Ship' },
  { dot: 'loop', label: 'Drumbeat loop' },
]

const BOOT_STRATS: Strategy[] = [
  {
    badge: 'Safest',
    badgeClass: 'badge-safe',
    title: 'The YC Method',
    sub: 'Talk before you build, then ship on a 2-week drumbeat. Wins ~95% of runs, usually in 35–70 weeks (median ~53).',
    legend: true,
    steps: [
      {
        week: 'W1–3',
        dot: 'talk',
        actionClass: 'act-talk',
        action: 'Talk to users × 3',
        note: (
          <>
            Reach <b>~28 insight</b>. Insight is the build multiplier — at 28 every build week hits ~2.2× harder than at
            zero.
          </>
        ),
        energy: '⚡ 80 → 50',
      },
      {
        week: 'W4–5',
        dot: 'build',
        actionClass: 'act-build',
        action: 'Build × 2',
        note: (
          <>
            Product reaches <b>~36</b>. Stop here — acting below 25 energy cuts output by 40%, and one more push risks
            burnout (3 lost weeks, ~$1,125).
          </>
        ),
        energy: '⚡ 50 → 20',
      },
      {
        week: 'W6',
        dot: 'rest',
        actionClass: 'act-rest',
        action: 'Rest — required',
        energy: '⚡ 20 → 50',
      },
      {
        week: 'W7',
        dot: 'build',
        actionClass: 'act-build',
        action: 'Build',
        note: (
          <>
            Product hits <b>~55</b>.
          </>
        ),
        energy: '⚡ 50 → 35',
      },
      {
        week: 'W8',
        dot: 'ship',
        actionClass: 'act-ship',
        action: 'Launch 🚀',
        note: (
          <>
            Expect <b>0–1 paying customers</b>. That is normal — the real payoff is hype (+18) and starting the
            free-user pool that every future ship converts. Rest next week.
          </>
        ),
        energy: '⚡ 35 → 15',
      },
      {
        week: 'W10+',
        dot: 'loop',
        actionClass: 'act-loop',
        action: 'The drumbeat: Ship → Rest → Ship → Rest…',
        note: (
          <>
            Swap in a <b>Build</b> whenever product &lt; 50 · <b>Refactor</b> when debt ≥ 40 — every ship adds +5 tech
            debt, and high debt means weaker builds, extra churn and outages · <b>Talk</b> after every other ship until
            insight ≥ 60 · <b>Rest</b> before shipping if energy &lt; 45 · Never act below 25 energy (Rest is always
            safe).
          </>
        ),
      },
    ],
    warn: (
      <>
        ⚠️ <b>MRR will sit under $200 until around week 20.</b> The curve is exponential, not linear — the user pool
        compounds quietly while the bank account drains. Freelance only when cash &lt; $1,500 <b>and</b> energy ≥ 25: a
        freelance week at energy 20 or below ends in burnout, which costs more than the gig pays.
      </>
    ),
  },
  {
    badge: 'Risky',
    badgeClass: 'badge-risky',
    title: 'The Fast Launcher',
    sub: 'Launch by week 3–4 and learn in public. Same drumbeat, earlier hype. Median win ~57 weeks.',
    steps: [
      {
        week: 'W1–2',
        dot: 'build',
        actionClass: 'act-build',
        action: 'Build × 2',
        note: (
          <>
            Product <b>~16</b> on average. Launch unlocks at 15, and about 1 run in 4 lands below it — if so, add a
            third build week.
          </>
        ),
        energy: '⚡ 80 → 50',
      },
      {
        week: 'W3',
        dot: 'ship',
        actionClass: 'act-ship',
        action: 'Launch the embarrassing thing 🚀',
        note: (
          <>
            Usually <b>0 paying</b>. You’re buying hype (+18) and a user pool, not revenue.
          </>
        ),
        energy: '⚡ 50 → 30',
      },
      {
        week: 'W4–8',
        dot: 'talk',
        actionClass: 'act-talk',
        action: (
          <>
            Talk × 4 <span style={{ fontWeight: 600, color: 'var(--ink-soft)' }}>(rest when energy &lt; 25)</span>
          </>
        ),
        note: (
          <>
            Insight <b>~38</b> — builds now hit ~2.6× harder than at zero insight, and some interviewees sign up on the
            spot.
          </>
        ),
      },
      {
        week: 'W9+',
        dot: 'loop',
        actionClass: 'act-loop',
        action: 'Same drumbeat as the YC Method',
        note: (
          <>
            Ship → Rest, Build when product &lt; 50, Refactor when debt ≥ 40, Talk until insight ≥ 60. Freelance only
            when cash &lt; $1,500 and energy ≥ 25.
          </>
        ),
      },
    ],
    warn: (
      <>
        ⚠️ Low insight at launch means <b>near-zero conversion on the first few ships</b>. If week 12 arrives with paying
        &lt; 3 but users &gt; 30, you’re still on track — keep shipping. The pool is the asset.
      </>
    ),
  },
  {
    badge: 'Rescue only',
    badgeClass: 'badge-risky',
    title: 'The Rescue Pivot',
    sub: 'Pivot is a rescue move for a dead start, not a growth hack. Used correctly it still wins ~95% of runs; used on a healthy product it’s a trap.',
    steps: [
      {
        week: 'Check',
        dot: 'pivot',
        actionClass: 'act-pivot',
        action: 'Pivot only if ALL of these are true',
        note: (
          <>
            week &gt; 12 · paying &lt; 5 · users &lt; 30 · insight ≥ 20 · energy ≥ 30. In other words: the start is dead
            and there’s almost nothing to lose.
          </>
        ),
      },
      {
        week: 'Cost',
        dot: 'pivot',
        actionClass: 'act-pivot',
        action: 'What it does',
        note: (
          <>
            <b>+18 insight</b>, every future build hits <b>1.25×</b>, and 60% of your tech debt goes in the bin — but
            you keep only 30% of users, 50% of paying, and hype resets to 5. The build multiplier never compensates for
            a lost user pool.
          </>
        ),
      },
      {
        week: 'After',
        dot: 'loop',
        actionClass: 'act-loop',
        action: 'Rebuild, then back to the drumbeat',
        note: (
          <>
            Rebuild product to ~50 (the pivot insight bonus makes it fast), then straight back to shipping every 2
            weeks.
          </>
        ),
      },
    ],
    warn: (
      <>
        ⚠️ <b>Never pivot with a real user base, and never pivot twice.</b> Paying growth comes from converting your free
        users — cutting the pool to 30% sets you back 10+ weeks that the 1.25× build bonus cannot repay.
      </>
    ),
  },
]

const VC_STRATS: Strategy[] = [
  {
    badge: 'Most reliable',
    badgeClass: 'badge-safe',
    title: 'The Sprint',
    sub: 'Front-load insight, launch by week 8, then ship every 2 weeks without exception. Wins ~90% of tightly-played runs, weeks 40–56 (median ~48).',
    legend: true,
    steps: [
      {
        week: 'W1–3',
        dot: 'talk',
        actionClass: 'act-talk',
        action: 'Talk × 3',
        note: (
          <>
            Reach <b>~28 insight</b>.
          </>
        ),
        energy: '⚡ 80 → 50',
      },
      {
        week: 'W4–5',
        dot: 'build',
        actionClass: 'act-build',
        action: 'Build × 2',
        note: (
          <>
            Product <b>~36</b>. Rest before continuing.
          </>
        ),
        energy: '⚡ 50 → 20',
      },
      {
        week: 'W6–7',
        dot: 'rest',
        action: (
          <>
            <span className="act-rest">Rest</span>, then <span className="act-build">Build</span>
          </>
        ),
        note: (
          <>
            Product <b>~55</b>.
          </>
        ),
        energy: '⚡ 20 → 50 → 35',
      },
      {
        week: 'W8',
        dot: 'ship',
        actionClass: 'act-ship',
        action: 'Launch 🚀',
        note: (
          <>
            Expect <b>0–2 paying</b>. The pool and the hype are the point. Rest next week.
          </>
        ),
        energy: '⚡ 35 → 15',
      },
      {
        week: 'W10+',
        dot: 'loop',
        actionClass: 'act-loop',
        action: 'Drumbeat: Ship → Rest → Ship → Rest…',
        note: (
          <>
            Build when product &lt; 50 · Refactor when debt ≥ 40 — at this ship rate debt piles up fast, and a 🔥🍝
            meltdown costs paying customers · Talk after every other ship until insight ≥ 60 · Board check-ins drain{' '}
            <b>8 energy</b> after week 6 — budget one extra Rest per month · Never act below 25 energy.
          </>
        ),
      },
    ],
    warn: (
      <>
        ⚠️ <b>Never freelance in VC mode</b> — at $1,150/wk burn a ~$1,100 gig is a net-zero week on a hard clock. And{' '}
        <b>never pivot</b>: keeping only 30% of your users with a week-60 deadline is unrecoverable.
      </>
    ),
  },
  {
    badge: 'Highest ceiling',
    badgeClass: 'badge-ceiling',
    title: 'The Fast Launcher',
    sub: 'Launch by week 3, let investor press compound the early hype, and out-pool everyone. Slightly riskier than the Sprint, biggest user counts.',
    steps: [
      {
        week: 'W1–2',
        dot: 'build',
        actionClass: 'act-build',
        action: 'Build × 2',
        note: (
          <>
            Product <b>~16</b>. 1 run in 4 needs a third build week to clear the launch threshold of 15.
          </>
        ),
        energy: '⚡ 80 → 50',
      },
      {
        week: 'W3',
        dot: 'ship',
        actionClass: 'act-ship',
        action: 'Launch 🚀',
        note: (
          <>
            <b>0 paying expected.</b> From now on your investor’s press intros can fire: +15–40 users a pop. The earlier
            you’re live, the more of them you collect.
          </>
        ),
        energy: '⚡ 50 → 30',
      },
      {
        week: 'W4–8',
        dot: 'talk',
        actionClass: 'act-talk',
        action: (
          <>
            Talk × 4 <span style={{ fontWeight: 600, color: 'var(--ink-soft)' }}>(rest as needed)</span>
          </>
        ),
        note: (
          <>
            Insight <b>~38</b>, then build product back above 50.
          </>
        ),
      },
      {
        week: 'W9+',
        dot: 'loop',
        actionClass: 'act-loop',
        action: 'Drumbeat: Ship every 2 weeks',
        note: (
          <>
            Build when product &lt; 50, Refactor when debt ≥ 40, Talk until insight ≥ 60. High hype makes the user pool
            compound ~2–5% weekly — that pool is what converts to 276 paying.
          </>
        ),
      },
    ],
    warn: (
      <>
        ⚠️ <b>The deadline kills more runs than the bank balance here.</b> If week 40 arrives below $4,000 MRR, tighten
        the drumbeat — ship every other week with zero idle weeks. Each skipped ship near the end costs ~8–15 paying
        users you won’t get back.
      </>
    ),
  },
]

function Timeline({ strat }: { strat: Strategy }) {
  return (
    <div className="sg-strat">
      <div className="sg-strat-header">
        <span className={`sg-badge ${strat.badgeClass}`}>{strat.badge}</span>
        <span className="sg-title">{strat.title}</span>
      </div>
      <div className="sg-sub">{strat.sub}</div>
      <div className="sg-timeline">
        {strat.steps.map((step, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static content lists that are never reordered
          <div className="sg-row" key={i}>
            <div className="sg-week">{step.week}</div>
            <div className="sg-dot-col">
              <div className="sg-dot" style={{ background: `var(--${step.dot})` }} />
              <div className="sg-line" />
            </div>
            <div className="sg-step">
              <div className={`sg-step-action ${step.actionClass ?? ''}`}>{step.action}</div>
              {step.note && <div className="sg-step-note">{step.note}</div>}
              {step.energy && <span className="sg-energy">{step.energy}</span>}
            </div>
          </div>
        ))}
      </div>
      {strat.legend && (
        <div className="sg-key">
          {LEGEND.map((k) => (
            <div className="sg-key-item" key={k.dot}>
              <div className="sg-key-dot" style={{ background: `var(--${k.dot})` }} />
              {k.label}
            </div>
          ))}
        </div>
      )}
      <div className="sg-warn">{strat.warn}</div>
    </div>
  )
}

function Cheats({ title, items }: { title: string; items: React.ReactNode[] }) {
  return (
    <div className="sg-cheats">
      <div className="sg-cheats-title">{title}</div>
      <ul>
        {items.map((item, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static content lists that are never reordered
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

export default function StrategyGuide() {
  const [tab, setTab] = useState<'boot' | 'vc'>('boot')

  return (
    <div style={{ minHeight: '100vh' }}>
      <style>{`
  .sg-body {
    --red: #E63312;
    --red-dark: #B22409;
    --gold: #FFB81C;
    --gold-soft: #FFE3A1;
    --ink: #2B1D14;
    --ink-soft: #6E5B4E;
    --broth: #FFF8EE;
    --card: #FFFFFF;
    --green: #1A7A4C;
    --green-soft: #E2F3E9;
    --bad-soft: #FCE5E0;
    --vc: #3D2FA0;
    --vc-soft: #E8E5FA;
    --talk: #137555;
    --build: #B8302F;
    --rest: #686868;
    --ship: #5B52C2;
    --loop: #8A560E;
    --pivot: #533AB7;
    --display: 'Archivo Black', 'Arial Black', system-ui, sans-serif;
    --body: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    --mono: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
    background: var(--broth);
    color: var(--ink);
    font-family: var(--body);
    font-size: 0.9375rem;
    line-height: 1.55;
    -webkit-font-smoothing: antialiased;
    min-height: 100vh;
    overflow-wrap: break-word;
  }
  .sg-body *, .sg-body *::before, .sg-body *::after { box-sizing: border-box; }
  .sg-wrap { max-width: 720px; margin: 0 auto; padding: 0 16px 64px; }
  .sg-hero { background: var(--red); border-bottom: 3px solid var(--ink); padding: 26px 16px 22px; text-align: center; margin-bottom: 28px; }
  .sg-hero-title { font-family: var(--display); font-size: min(clamp(1.625rem, 6vw, 2.375rem), 7.8vw); color: #fff; letter-spacing: .5px; line-height: 1; text-shadow: 2px 2px 0 var(--ink); }
  .sg-hero-title span { color: var(--gold); }
  .sg-hero-sub { margin-top: 10px; font-size: 0.75rem; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; }
  .sg-hero-sub span { display: inline-block; padding: 4px 10px; border-radius: 8px; background: var(--ink); color: var(--gold-soft); }
  .sg-tabs { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 22px; }
  .sg-tab { flex: 1; padding: 12px 10px; text-align: center; border-radius: 12px; border: 2px solid var(--ink); background: var(--card); font-family: var(--display); font-size: 0.875rem; cursor: pointer; color: var(--ink-soft); box-shadow: 3px 3px 0 var(--ink); transition: transform .06s; user-select: none; }
  .sg-tab:active { transform: translate(2px, 2px); box-shadow: 1px 1px 0 var(--ink); }
  .sg-tab.active { color: var(--ink); text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 5px; }
  .sg-tab-boot.active { background: var(--gold); }
  .sg-tab-vc.active { background: var(--vc-soft); }
  .sg-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 14px; }
  .sg-stat { background: var(--card); border: 2px solid var(--ink); box-shadow: 2px 2px 0 var(--ink); border-radius: 10px; padding: 9px 12px; }
  .sg-stat-label { font-size: 0.6875rem; font-weight: 700; letter-spacing: .8px; text-transform: uppercase; color: var(--ink-soft); }
  .sg-stat-value { font-family: var(--mono); font-size: 1.0625rem; font-weight: 700; line-height: 1.3; }
  .sg-rule { background: var(--gold-soft); border: 2px solid var(--ink); box-shadow: 3px 3px 0 var(--ink); border-radius: 12px; padding: 14px 16px; margin-bottom: 26px; font-size: 0.875rem; line-height: 1.6; }
  .sg-rule-title { font-family: var(--display); font-size: 0.8125rem; letter-spacing: .5px; text-transform: uppercase; margin-bottom: 6px; display: flex; align-items: center; gap: 8px; }
  .sg-strat { background: var(--card); border: 2px solid var(--ink); box-shadow: 4px 4px 0 var(--ink); border-radius: 14px; padding: 18px 20px; margin-bottom: 24px; }
  .sg-strat-header { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; flex-wrap: wrap; }
  .sg-title { font-family: var(--display); font-size: 1.125rem; letter-spacing: .3px; }
  .sg-badge { font-size: 0.6875rem; font-weight: 700; letter-spacing: .5px; text-transform: uppercase; padding: 4px 10px; border-radius: 99px; border: 1.5px solid var(--ink); }
  .badge-safe { background: var(--green-soft); color: var(--green); }
  .badge-risky { background: var(--bad-soft); color: var(--red-dark); }
  .badge-ceiling { background: var(--vc-soft); color: var(--vc); }
  .sg-sub { font-size: 0.84375rem; color: var(--ink-soft); margin-bottom: 16px; line-height: 1.55; }
  .sg-timeline { display: flex; flex-direction: column; }
  .sg-row { display: grid; grid-template-columns: 58px 16px 1fr; gap: 10px; align-items: stretch; }
  .sg-week { font-size: 0.6875rem; font-weight: 700; color: var(--ink); font-family: var(--mono); white-space: nowrap; background: var(--broth); border: 1.5px solid var(--ink); border-radius: 8px; padding: 2px 0; text-align: center; height: fit-content; margin-top: 1px; }
  .sg-dot-col { display: flex; flex-direction: column; align-items: center; }
  .sg-dot { width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--ink); flex-shrink: 0; margin-top: 5px; }
  .sg-line { width: 2px; flex: 1; background: #EFE4D4; margin: 3px 0; }
  .sg-row:last-child .sg-line { display: none; }
  .sg-step { padding-bottom: 18px; min-width: 0; }
  .sg-step-action { font-size: 0.90625rem; font-weight: 800; line-height: 1.4; }
  .sg-step-note { font-size: 0.8125rem; color: var(--ink-soft); line-height: 1.55; margin-top: 3px; }
  .sg-step-note b { color: var(--ink); font-weight: 700; }
  .sg-energy { display: inline-block; font-family: var(--mono); font-size: 0.6875rem; font-weight: 700; background: var(--broth); border: 1px solid #E5D5BE; border-radius: 6px; padding: 1px 7px; margin-top: 6px; color: var(--ink-soft); }
  .act-talk { color: var(--talk); }
  .act-build { color: var(--build); }
  .act-rest { color: var(--rest); }
  .act-ship { color: var(--ship); }
  .act-loop { color: var(--loop); }
  .act-pivot { color: var(--pivot); }
  .sg-key { margin-top: 4px; border-top: 2px dashed #EFE4D4; padding-top: 12px; display: flex; flex-wrap: wrap; gap: 12px; }
  .sg-key-item { font-size: 0.75rem; font-weight: 600; color: var(--ink-soft); display: flex; align-items: center; gap: 6px; }
  .sg-key-dot { width: 10px; height: 10px; border-radius: 50%; border: 1.5px solid var(--ink); flex-shrink: 0; }
  .sg-warn { background: var(--bad-soft); border: 2px solid var(--ink); border-radius: 10px; padding: 11px 14px; font-size: 0.8125rem; margin-top: 16px; line-height: 1.6; }
  .sg-warn b { color: var(--red-dark); }
  .sg-cheats { background: var(--card); border: 2px solid var(--ink); box-shadow: 4px 4px 0 var(--ink); border-radius: 14px; padding: 16px 20px; }
  .sg-cheats-title { font-family: var(--display); font-size: 0.875rem; letter-spacing: .4px; text-transform: uppercase; margin-bottom: 10px; }
  .sg-cheats ul { margin: 0; padding-left: 20px; }
  .sg-cheats li { font-size: 0.84375rem; margin-bottom: 7px; line-height: 1.55; }
  .sg-cheats li:last-child { margin-bottom: 0; }
  .sg-cheats b { font-family: var(--mono); font-size: 0.78125rem; background: var(--broth); border: 1px solid #E5D5BE; border-radius: 5px; padding: 1px 6px; font-weight: 700; }
  .sg-section-label { font-size: 0.6875rem; font-weight: 700; text-transform: uppercase; letter-spacing: 1.2px; color: var(--ink-soft); margin: 26px 0 10px; }
  .sg-grades-table { width: 100%; border-collapse: collapse; margin: 10px 0 12px; font-size: 0.8125rem; }
  .sg-grades-table th, .sg-grades-table td { border: 1.5px solid var(--ink); padding: 6px; text-align: center; overflow-wrap: anywhere; }
  .sg-grades-table th { background: var(--broth); font-size: 0.6875rem; text-transform: uppercase; letter-spacing: .6px; }
  .sg-grades-table td { font-family: var(--mono); font-weight: 700; }
  .sg-grades-table td:first-child { font-family: var(--display); font-size: 0.9375rem; font-weight: 400; }
  .sg-footer-cta { display: block; text-align: center; margin-top: 32px; background: var(--gold); color: var(--ink); border: 3px solid var(--ink); box-shadow: 5px 5px 0 var(--ink); border-radius: 14px; padding: 14px; font-family: var(--display); font-size: 1rem; letter-spacing: .5px; text-decoration: none; }
  .sg-footer-note { text-align: center; margin-top: 18px; padding-top: 14px; border-top: 1.5px solid #EFE4D4; font-size: 0.75rem; color: var(--ink-soft); }
  .sg-footer-note a { color: var(--ink); font-weight: 700; text-decoration: none; border-bottom: 1.5px solid var(--ink); }
  @media (max-width: 480px) {
    .sg-row { grid-template-columns: 48px 14px 1fr; gap: 8px; }
    .sg-strat { padding: 14px; }
  }`}</style>
      <div className="sg-body">
        <div className="sg-hero">
          <a href={GAME_HREF} className="sg-hero-title" style={{ display: 'inline-block', textDecoration: 'none' }}>
            RAMEN<span>PROFITABLE</span>
          </a>
          <div className="sg-hero-sub">
            <span>Strategy guide · spoilers ahead · you typed the cheat code</span>
          </div>
        </div>

        <main className="sg-wrap">
          <h1 className="sr-only">Ramen Profitable strategy guide for bootstrapped and VC modes</h1>

          <div className="sg-tabs">
            <button
              type="button"
              className={`sg-tab sg-tab-boot ${tab === 'boot' ? 'active' : ''}`}
              onClick={() => setTab('boot')}
              aria-pressed={tab === 'boot'}
            >
              🌱 BOOTSTRAPPED
            </button>
            <button
              type="button"
              className={`sg-tab sg-tab-vc ${tab === 'vc' ? 'active' : ''}`}
              onClick={() => setTab('vc')}
              aria-pressed={tab === 'vc'}
            >
              💰 VC-BACKED
            </button>
          </div>

          {tab === 'boot' && (
            <div>
              <div className="sg-stats">
                <div className="sg-stat">
                  <div className="sg-stat-label">Goal</div>
                  <div className="sg-stat-value">69 paying</div>
                </div>
                <div className="sg-stat">
                  <div className="sg-stat-label">Runway (no income)</div>
                  <div className="sg-stat-value">~13 wks</div>
                </div>
                <div className="sg-stat">
                  <div className="sg-stat-label">Break-even MRR</div>
                  <div className="sg-stat-value">~$1,624</div>
                </div>
              </div>

              <div className="sg-rule">
                <div className="sg-rule-title">🍜 The one rule that decides every run</div>
                Churn eats paying users <b>every single week</b> — but you only gain paying users when you ship, and
                each ship converts roughly 3% of your free-user pool. The winning lever is <b>ship cadence</b>: a launch
                every 2 weeks roughly doubles your growth vs the classic 4–6 week build cycle.
              </div>

              {BOOT_STRATS.map((strat) => (
                <Timeline key={strat.title} strat={strat} />
              ))}

              <div className="sg-section-label">Cheat sheet</div>
              <Cheats
                title="🌱 Bootstrapped rules of thumb"
                items={[
                  <>
                    Ship every <b>2 weeks</b> once launched — cadence beats polish.
                  </>,
                  <>
                    Never act below <b>25 energy</b>; Rest is always safe. Rest before a ship if energy &lt; <b>45</b>.
                  </>,
                  <>
                    Freelance only when cash &lt; <b>$1,500</b> and energy ≥ <b>25</b>.
                  </>,
                  <>
                    Talk until insight ≥ <b>60</b>, then let the drumbeat carry you.
                  </>,
                  <>
                    Refactor when debt ≥ <b>40</b> — high debt means weaker builds, extra churn, and 🍝 outages.
                  </>,
                  <>
                    Don’t panic at low MRR before week <b>20</b> — the curve is exponential.
                  </>,
                  <>
                    After week 20 with 25+ paying users, an 🤝 acquisition offer can appear. Selling is a real ending —
                    your call.
                  </>,
                ]}
              />

              <div className="sg-section-label">Event plays</div>
              <Cheats
                title="🃏 When the dice show up"
                items={[
                  <>
                    💸 The tax office finds everyone after week 20 — keep a <b>~$600</b> buffer, or take the instalment
                    plan when cash is tight.
                  </>,
                  <>
                    🐳 The whale’s $1,500 costs <b>2 dead build weeks</b> — take it only when cash-desperate.
                  </>,
                  <>
                    🤖 Platform price hike: migrate (2 dead weeks). Absorbing +$100/wk forever is a <b>27%</b> burn
                    increase on a bootstrapped budget.
                  </>,
                  <>
                    🧲 Keep product ≥ <b>60</b> after week 20 — SEO can kick in: permanent free signups every week, once
                    per run.
                  </>,
                ]}
              />
            </div>
          )}

          {tab === 'vc' && (
            <div>
              <div className="sg-stats">
                <div className="sg-stat">
                  <div className="sg-stat-label">Goal</div>
                  <div className="sg-stat-value">276 paying</div>
                </div>
                <div className="sg-stat">
                  <div className="sg-stat-label">Runway (no income)</div>
                  <div className="sg-stat-value">~43 wks</div>
                </div>
                <div className="sg-stat">
                  <div className="sg-stat-label">Deadline</div>
                  <div className="sg-stat-value">week 60</div>
                </div>
                <div className="sg-stat">
                  <div className="sg-stat-label">Break-even MRR</div>
                  <div className="sg-stat-value">~$4,980</div>
                </div>
              </div>

              <div className="sg-rule">
                <div className="sg-rule-title">💰 Same game, 4× the stakes</div>
                The goal is 4× bigger but the deadline is fixed — so the 2-week ship drumbeat isn’t just optimal here,
                it’s <b>mandatory</b>. The classic “build big, launch big” 4-week rhythm reaches roughly $5–6k MRR by
                week 60 and loses.
              </div>

              {VC_STRATS.map((strat) => (
                <Timeline key={strat.title} strat={strat} />
              ))}

              <div className="sg-section-label">Cheat sheet</div>
              <Cheats
                title="💰 VC rules of thumb"
                items={[
                  <>
                    Ship every <b>2 weeks</b> — the 4-week “build big” rhythm loses 4 runs out of 5.
                  </>,
                  <>
                    <b>Never freelance.</b> A gig is a net-zero week against $1,150 burn.
                  </>,
                  <>
                    <b>Never pivot.</b> Losing 70% of users on a hard clock is unrecoverable.
                  </>,
                  <>Budget one extra Rest per month for board check-ins (−8 energy each).</>,
                  <>
                    Refactor when debt ≥ <b>40</b> — at 70+ debt, meltdowns start eating paying customers.
                  </>,
                  <>
                    Below <b>$4,000 MRR at week 40</b>? Zero idle weeks from here.
                  </>,
                ]}
              />

              <div className="sg-section-label">Event plays</div>
              <Cheats
                title="🃏 When the dice show up"
                items={[
                  <>
                    🤖 Platform price hike: absorb it. $100/wk barely dents a $1,150 burn, but it does lift break-even
                    to <b>~$5,412</b> — while 2 dead build weeks on a hard clock hurt more.
                  </>,
                  <>🐳 Decline the whale — $1,500 is nothing next to the deadline; 2 dead build weeks are not.</>,
                  <>
                    🧲 Keep product ≥ <b>60</b> after week 20 — the SEO trickle compounds with your hype-driven pool.
                  </>,
                  <>
                    🤝 Acquisition offers appear here too (week 20+, 25+ paying). If week 50 looks grim, selling beats a
                    board shutdown.
                  </>,
                ]}
              />
            </div>
          )}

          <div className="sg-section-label">Chasing the S</div>
          <div className="sg-cheats">
            <div className="sg-cheats-title">🏅 Grades &amp; trophies</div>
            <p style={{ fontSize: '0.84375rem', lineHeight: 1.6, margin: '0 0 4px' }}>
              Every win gets a letter grade based on the week you finish, calibrated against thousands of optimal-play
              simulations. Only ~1 in 10 perfectly-played runs earns the S — it takes an early launch, zero idle weeks,
              and dice that like you.
            </p>
            <table className="sg-grades-table">
              <thead>
                <tr>
                  <th>Grade</th>
                  <th>🌱 Bootstrapped</th>
                  <th>💰 VC-backed</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>S</td>
                  <td>≤ W37</td>
                  <td>≤ W41</td>
                </tr>
                <tr>
                  <td>A</td>
                  <td>≤ W44</td>
                  <td>≤ W45</td>
                </tr>
                <tr>
                  <td>B</td>
                  <td>≤ W53</td>
                  <td>≤ W48</td>
                </tr>
                <tr>
                  <td>C</td>
                  <td>≤ W63</td>
                  <td>≤ W53</td>
                </tr>
                <tr>
                  <td>D</td>
                  <td>any win</td>
                  <td>any win</td>
                </tr>
              </tbody>
            </table>
            <ul>
              <li>
                🚢 <b>Embarrassingly Early</b> (launch by W3) is literally the Fast Launcher opening above.
              </li>
              <li>
                ☕ <b>Never Slept</b> (win, zero burnouts) is the 25-energy rule followed religiously.
              </li>
              <li>
                🧟 <b>Necromancer</b> (win after dipping below $200) — the emergency freelance week exists for a reason.
              </li>
              <li>
                ⚙️ <b>The Machine</b> (20 ships in one run) — the drumbeat earns this on its own by around week 50.
              </li>
              <li>
                🦄 <b>Lottery Winner</b> can’t be farmed, only received.
              </li>
              <li>…plus five more to find on your own. The shelf has room.</li>
            </ul>
          </div>

          <a href={GAME_HREF} className="sg-footer-cta">
            🍜 NOW GO BEAT IT
          </a>
          <div className="sg-footer-note">
            Built by <a href={AUTHOR_URL}>Alex Kadyrov</a> — the guide is honest; the dice are not.
            <br />
            Also by Alex: <a href={SAY42_URL}>Say42</a>, post on social media every day, even when your week gets busy.
          </div>
        </main>
      </div>
    </div>
  )
}
