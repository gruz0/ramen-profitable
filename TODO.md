# Ramen Profitable — Improvement Backlog

> Concept, audience, and the NON-GOALS live in `README.md` (formerly the
> PRD) — ideas that conflict with the non-goals don't enter this backlog.
>
> Proposals from the 2026-06-10 balance analysis (Monte Carlo sim + live Playwright runs).
> Diagnosis: once a player learns the 2-week ship drumbeat, weeks 10–45 are known-answer
> decisions. Difficulty = not knowing the strategy. Fix: make optimal play situational
> again, and make the run card carry the story of each run.

## Priority 1 — Tech Debt (un-solves the dominant strategy) ✅ DONE

- [x] Each Ship adds +5 tech debt (new 0–100 stat, shown as a bar once > 0)
- [x] Build output scaled by `(1 − debt/150)` — at 60 debt builds are 40% weaker
- [x] Crash-style event (`debtcrash`) fires when debt ≥ 45: outage, lose users + energy
- [x] New action 🧹 Refactor: −15 energy, −25 debt, +2 product (visible once debt ≥ 15)
- [x] Re-run Monte Carlo after adding; retune so skilled play stays ~95% boot / ~90% VC

## Priority 2 — New events incl. Acquired ending ✅ DONE

Choice events (dilemmas):

- [x] 🤝 Acquisition offer (week > 20, paying ≥ 25): sell now → third ending type
      `ACQUIRED` with its own end screen + run card headline, or decline for hype/insight
- [x] 🐳 Whale customer: +$1,500 prepay but next 2 build weeks produce nothing
- [x] 🤖 Platform price hike: permanent +$100/wk burn OR lose 2 build weeks migrating
- [x] 🧨 Save-the-churner call: −10 energy +insight, or lose 3 paying
- [x] 💸 Tax bill (boot, week > 20): $600 now or $250/wk × 3 weeks
- [x] 🦠 Sick week: push through (−15 energy) or properly rest (+15 energy, −5 hype)

Automatic events:

- [x] 🧲 SEO compounds (product ≥ 60, week > 20): permanent +2–4 users/week trickle
- [x] 👯 Copycat ships your feature: product −8
- [x] 💔 Biggest account churns (paying ≥ 30): −8% paying in one hit
- [x] 🦄 Celebrity tweet (weight 0.5, ~1 in 40 runs): +150–350 users, +40 hype — lottery event

## Priority 3 — Run card upgrades (the share artifact) ✅ DONE (2026-06-11)

- [x] MRR sparkline in run card: `▁▁▂▃▅▇🍜` — `sparkline()` in engine.ts, fed by
      per-week `mrrHistory` in state (burnout weeks recorded too); replaces the
      old cup-progress row; won/acquired runs end on the 🍜
- [x] Run title from stats: `runTitle()` in engine.ts — Phoenix, Burnout Collector
      (×N), Lottery Winner, The Machine, Zero-Pivot Purist + loss titles
      (Builder in the Void, The Hermit, So Close, Death by Deadline, …)
- [x] Letter grade S–D: `gradeForWin()` + `GRADES_V2` in engine.ts, calibrated
      2026-06-11 from "Drumbeat + refactor" percentiles (S ≤ p10, A ≤ p25,
      B ≤ p50, C ≤ p75): boot 37/44/53/63, vc 41/45/48/53. Sim now prints the
      grade distribution per scenario — recalibrate after every mechanic change
      (skilled play should land ≈ S 10% / A 15% / B 25% / C 25% / D 25%)
- [x] Grade stamp + run title shown on all end screens (grade on wins only)
- [x] 10 achievements (`ACHIEVEMENTS` in engine.ts), persisted in localStorage
      (`ramen-achievements-v1`, read via useSyncExternalStore for SSR safety) —
      trophy shelf on start screen + "achievement unlocked" banner on end screens

## Priority 4 — 🌶️ Extra Spicy mode (opt-in hardness)

- [ ] Toggle: +20% burn, 60% event rate, +50% churn
- [ ] 🌶️ badge on run card — bragging rights, not imposed difficulty

## Priority 5 — Daily Challenge (highest viral ceiling) ✅ DONE (2026-06-12)

- [x] Swap `Math.random()` for injectable RNG — DONE in the engine extraction
      (2026-06-11): every roll in `engine.ts` goes through an injected
      `Rng = (channel) => number` tagged with a channel (event-pick, event-effect,
      action-variance, end-of-week).
- [x] DESIGN TRAP handled: `makeSeededRng()` in engine.ts derives every roll
      from `hash(seed, week, channel, counter)` (mulberry32 + FNV-1a) — NOT a
      consumed stream — with a per-channel counter that resets via `setWeek()`.
      Guarded by `bun run test`
      (`src/lib/engine.test.ts`): path independence, replay
      determinism, seed sensitivity, RNG uniformity, date plumbing. The UI
      calls `setWeek(s.week)` at the top of `act()`; `resolveChoice()`
      deliberately does NOT call it (same week's counters continue).
- [x] Seed from local date — Daily #1 = 2026-06-12 (`DAILY_EPOCH` in
      engine.ts), seed `DAILY-<n>`, rolls over at local midnight. Soft
      one-attempt lock in `ramen-daily-v1` localStorage (written with
      outcome:null at start, result at end — refresh mid-run = attempt spent).
      Every 3rd daily is a VC "hard mode day" (`dailyModeId`).
- [x] Run card: `📅 Daily #1 · ✅ week 44` line + "Beat my run →
      alexkadyrov.com/games/ramen?seed=DAILY-1" replaces "Think you can do
      better?" on daily/seeded runs.
- [x] Replayable seed codes: `?seed=DAILY-142` shows a 🎲 CHALLENGE RUN card
      (lock-free, doesn't touch the daily attempt; today's own seed routes to
      the daily card unless already played). Only DAILY-n codes exist — free
      runs are unseeded — so mode is derived via `dailyModeId`.
- [x] GA4: run_started/run_ended carry `daily`, `daily_number`, `seed`;
      run_card_copied carries `daily` — daily vs free-play retention is
      directly comparable.
- No retune needed: engine mechanics untouched (additions only), so grades
  and the iddqd guide stay valid.
- Launch metric (from Priority 0): runs-per-user/day + card copies, before
  vs after.

## Priority 0 — GA4 instrumentation ✅ DONE (2026-06-12)

> Historical: these were GA4 events on alexkadyrov.com. In this repo the game sends four fixed,
> property-free Umami events (`run_started`, `run_ended`, `run_card_copied`,
> `achievement_unlocked`) from `src/analytics.ts`; the parameters below no longer leave the browser.

Baseline measurement before shipping retention features. Events (via
`trackEvent` in `src/lib/analytics/track-event.ts`, names in
`src/lib/analytics/events.ts`):

- [x] `ramen_run_started` — { mode }
- [x] `ramen_run_ended` — { mode, outcome: won|acquired|cash|board, week, mrr, grade (wins only) }
- [x] `ramen_run_card_copied` — { mode, outcome } (the share signal)
- [x] `ramen_achievement_unlocked` — { achievement, mode }
- Return visits + iddqd guide reach: use plain GA4 page views on
  /games/ramen and /games/ramen/iddqd — no custom event needed
- Daily-mode launch metric: runs-per-user/day + run_card copies before vs after

## Priority 6 — 2026-06-12 ideation batch

Quick wins (no balance impact) ✅ DONE (2026-06-12):

- [x] Renamed the "Debt" bar to "Tech debt" — it sat next to Cash in a game
      about money, so bare "Debt" read as financial debt
- [x] Refactor discoverability: the action only renders at debt ≥ 15
      (`visibleActions`), i.e. after the 3rd ship, and nothing announced it.
      Now: one-time log line the week debt crosses 15 + a NEW chip on the
      button for 2 weeks (`refactorNewUntil` state). The gate itself stays —
      progressive disclosure is good, silent disclosure isn't. UI-only, no
      rng consumed → daily determinism unaffected.
- [x] Splash widget animated: `HeroDemoCard` cycles 5 scripted frames every
      4 s (week/MRR/shelf/bars/log; ship → churn → talk → podcast story arc).
      Frame 0 matches the old static markup (SSR-safe); respects
      prefers-reduced-motion; pure theatre, engine untouched.

Bigger:

- [ ] Consultant CTA after 2 lifetime losses (reuse the `lossCount >= 2`
      gate that shows the iddqd hint): one in-voice line on the lost screen —
      "Your virtual startup died. Your real one doesn't have to…" — linking
      to the booking page. Must stay a quiet one-liner, not a banner: the
      game's charm is the share engine, don't sell against it. Track with a
      `ramen_consultant_cta_clicked` GA4 event.
- [x] `/games/ramen/changelog` ✅ DONE (2026-06-12) — public, indexable,
      iddqd-styled page. Entries are HAND-WRITTEN (not read from this file)
      in `changelog/Changelog.tsx` (`CHANGELOG` array, newest first,
      player-facing voice). DISCIPLINE: every time we ship a game change, add
      a day entry there + bump the changelog lastModified in
      `src/app/sitemap.ts`. Linked from the splash footer (next to the
      copyright). Also added /games/ramen + changelog to sitemap.xml and a
      Games section to /llms.txt — both were missing entirely.

## Priority 7 — Game-design ideation (2026-06-12, from Level Up! / The Art of Game Design / id Software)

Filtered for THIS game: 15-min turn-based browser roguelite with a daily.
Every idea below is judged on one axis — does it make someone remember a
specific run and tell a friend about it. Sorted: tasks first (high
conviction), then a parking lot (good, not yet).

### Tasks

- [x] **Name your startup** ✅ DONE (2026-06-12) (Schell: Lens of Character).
      Optional input + 🎲 generator (prefix×suffix lists, plain Math.random —
      UI-only, never the seeded rng) on the start screen. Threads through the
      start log, the play-screen week label and all four run-card headlines.
      Persisted in `ramen-name-v1`; `named` flag on ramen_run_started.
- [x] **Break-even bell + milestone toasts** ✅ DONE (2026-06-12) (Schell:
      peak-end rule). One-shot per-run milestones in `finishWeek`, escalating
      order: first paying 🎉, $100 MRR 💵, halfway ⛰️, BREAK-EVEN 🔔 (mrr/4.33
      ≥ burn + burnBump → gold banner on the play screen for 2 weeks + log
      line). If one week crosses several, only the biggest gets the fanfare.
      Fires on the FIRST flip only — slipping back below break-even doesn't
      retract it. UI-only (`firedMilestones`/`breakEvenWk` state), no rng,
      no engine change, no balance impact.
- [x] **Daily streak** ✅ DONE (2026-06-12) (the Wordle/Duolingo retention
      core). `ramen-streak-v1` { lastN, streak }, bumped when a daily STARTS
      (same semantics as the attempt lock). 🔥 chip on the daily card
      (shown while alive: played today or yesterday), `· 🔥 N-day streak`
      on daily run cards when ≥ 2, `streak` param on ramen_run_started.
      Soft like everything else — clearing storage resets it.
- [ ] **Loss autopsy** (Schell: people share stories, not scores; the
      run card sparkline shows WHAT, not WHY). On the lost screen, a 3-line
      "cause of death" timeline derived from history: "W19 whale detour →
      W24 server meltdown → W31 the tax office". Needs a small event-history
      array in state (id + week per fired event). Makes every loss a
      tellable story and feeds the run card a `☠️ Cause of death:` line.

### Parking lot (good ideas, wrong week)

- **Telegraphed storms** (Level Up!: telegraph the boss; Schell: Lens of
  Anticipation). Some weeks, the log warns one week ahead: "🌩️ The platform
  status page looks shaky…" → next week's event pool is weighted toward the
  telegraphed category. Turns pure dice into dread + planning ("do I refactor
  NOW?"). Touches the engine + daily determinism (extra rng channel) and
  needs a Monte Carlo retune pass — do it in a dedicated balance session.
- **Ghost run overlay** (DOOM deathmatch DNA: competition without servers).
  Encode the challenger's weekly MRR history (compressed) into the
  ?seed=&ghost= URL; the recipient sees a faint second sparkline tracking
  the friend's pace week by week. Pure client-side multiplayer. Pairs
  perfectly with seed challenges; needs careful URL-length budget.
- **Post-win endless mode** (id's "push forward" + mastery ceiling; Schell:
  Lens of the Toy). After a win: "keep playing?" — same run continues, goal
  becomes a high score ("ARR when you finally stopped"). Win stays canonical
  for grades; the number gives S-rank players a reason to keep a run alive.
  Needs churn/event scaling past goal or it's a free idle climber — balance
  work.
- **Founder career page** (Level Up!: meta-progression). Local lifetime
  stats screen: runs, win rate by mode, best week, grade collection,
  longest streak, total (virtual) MRR earned. Cheap, but only pays off once
  there ARE retained players — ship after streaks.
- **Secret achievements** (Schell: Lens of Curiosity). 3–4 hidden trophies
  with ??? slots on the shelf (win without ever resting; decline the
  acquisition AND the whale in one run; survive two meltdowns). Curiosity
  gap drives "how did you get that one?" conversations.
- **Weekly mutation** (DOOM's new-episode cadence, Extra Spicy reframed).
  Fold Priority 4 into the daily instead of a standalone toggle: Saturdays
  are 🌶️ (+20% burn, more events). One rule for everyone keeps the shared
  story; kills two backlog items with one mechanic.

Explicitly rejected from the books: cutscenes/narrative arcs (wrong length),
lives/energy gating à la mobile (the daily IS the scarcity), global
leaderboards (needs backend + anti-cheat for a seeded game; ghost runs give
80% of the value serverless).

## Explicitly deprioritized (from PRD v3 list)

- Co-founder mechanic, niche selection — add balance surface, not per-turn dilemmas;
  niche selection ×4s the tuning work
- Sound design — polish, not retention

## Balance reference

- Game logic lives in `src/lib/engine.ts` (pure, no React) —
  `src/components/RamenProfitable.tsx` is UI only. Make mechanic changes in the engine.
- Strategy guide is PUBLISHED at `/iddqd/` (noindex; hinted on the
  lost screen after 2 lifetime losses). Its numbers are public claims about
  the live game — after ANY retune, update `src/components/StrategyGuide.tsx` (win
  rates, percentiles, thresholds, grade table), same discipline as grade
  recalibration. The old `ramen_profitable_strategy_guide.html` was deleted
  in favour of the page (2026-06-11).
- Sim harness: `scripts/ramen-sim.mjs` imports the real engine (no hand-ported
  copy — mechanic changes are reflected automatically). Run `bun run sim`
  (env: REFACTOR_AT / CHURN_DEBT / DRAG_DIV)
- Current v2 tuning (2026-06-10, with tech debt + new events):
  boot ≈ 99% skilled / 95% casual, median win W53 ·
  VC ≈ 91% skilled (86.6% if never refactoring) / 54% casual, median win W48 ·
  old 4-week "build big" cycle in VC ≈ 19% — guide says "loses 4 of 5"
- Target after any mechanic change: boot skilled ≥ 93%, VC skilled ≥ 88%, VC casual ≥ 55%
