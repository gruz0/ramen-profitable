# Ramen Profitable

> A browser game about building a startup, live at
> [gruz0.github.io/ramen-profitable](https://gruz0.github.io/ramen-profitable/).
>
> This README is the source of truth for the **concept, the why, and the
> non-goals**. The living backlog is `TODO.md`; the mechanics truth is
> `src/lib/engine.ts`, verified by the Monte Carlo harness in `scripts/ramen-sim.mjs`.
> Anything anywhere that conflicts with the non-goals below loses.

---

## 1. Why This Exists

Most people who dream of building a startup never start — not because they lack skills, but because they lack a mental model for how the game is actually played. Blog posts don't stick. Advice doesn't land until you've felt the pain.

**Ramen Profitable** makes the pain fun, fast, and repeatable.

Each run is one startup attempt compressed into 15–20 minutes. The player feels every real founder mistake — building without talking to users, launching too late, burning out, ignoring churn — with immediate, honest consequences. The game is secretly a curriculum: the only winning strategy maps directly to what great founders actually do (ship early, talk to users, iterate, manage energy).

### Why it is a public project

- It demonstrates product thinking and execution — two things a portfolio should show, not just claim.
- It gives visitors a reason to stay, share, and return. A tool or game converts passive readers into active participants.
- It's a conversation starter. The Threads post alone can drive traffic; the shareable run-card mechanic (built in) gives every player a reason to post about it.
- It is the kind of project that gets bookmarked, shared in Slack channels, and linked from Hacker News — the exact audiences worth reaching.

---

## 2. Non-Goals — What This Game Will Never Be

Every idea gets judged on one axis: _does it make someone remember a specific
run and tell a friend about it._ These are the things that fail that test by
design, with the reasoning — so they don't get re-litigated every ideation
session.

- **No backend, no accounts, no global leaderboard.** The entire game is
  client-side. Daily seeds + shareable text run cards give the competitive
  layer without auth, servers, or anti-cheat — and a seeded, deterministic
  game can never have a trustworthy global leaderboard anyway (cheating is
  one `localStorage.clear()` away, by design). Ghost-run overlays encoded in
  the challenge URL are the ceiling of serverless competition, and that's
  the ceiling we accept.
- **No hard locks, no punishing the player.** The daily attempt lock, the
  streak, the trophies — all soft, all localStorage. Wordle model: the
  shared story matters more than enforced fairness. If someone wants to
  cheat a free browser game, they were never going to share a run card
  honestly anyway.
- **No monetization pressure, ever.** The game's job is reach and proof of
  product thinking. At most, a quiet one-line consultant CTA on the lost
  screen — never banners, paywalls, email gates, or anything that sells
  against the share engine. The moment sharing a run card feels like
  forwarding an ad, the loop dies.
- **No narrative campaign, no cutscenes.** Wrong shape for a 15-minute
  roguelite. The story must emerge from the systems — run titles, the
  sparkline, the post-mortem — not from authored arcs.
- **No mobile-game retention mechanics.** No lives, no energy timers, no
  push notifications, no FOMO meters. The daily IS the scarcity; one a day
  is the whole point.
- **No mechanics that multiply the balance surface without adding per-turn
  dilemmas.** Co-founder mechanic, niche selection at start — each one ×4s
  the Monte Carlo tuning work while the player's weekly decision stays the
  same. Every new mechanic must survive the sim-retune-regrade discipline
  (see Architecture) or it doesn't ship.

---

## 3. Target Audience

- **Primary:** Indie hackers, first-time founders, people thinking about building a side project. Lives on Hacker News, Indie Hackers, X/Threads, r/SideProject.
- **Secondary:** Hiring managers and collaborators who find the portfolio — the game signals builder mentality better than a resume line.
- **Tertiary:** Anyone who's had a job they wanted to quit. The fantasy is universally accessible.

---

## 4. The Game — Full Concept

### Core loop

The player starts with a cash balance, a laptop, and weekly burn. Each week (one turn) they pick exactly one action. Random events fire roughly every other week. The goal is to reach the MRR target before cash hits zero (or the board deadline passes).

### Win condition

Reach the MRR goal for the chosen mode. Called "ramen profitability" — the internet pays your rent.

### Lose conditions

- Cash hits zero
- (VC mode only) Week deadline passes without hitting the MRR goal — the board pulls the plug

### Third ending: Acquired

After week 20 with 25+ paying customers, an acquisition offer can appear (~25–40% of runs). Accepting ends the run immediately with its own gold end screen and run-card headline (`🤝 Acquired for $X — week N`). Price scales with traction: $8,000 + $400 per paying customer. Neither a win nor a loss — a conversation starter by design.

### The Daily Challenge

One shared seeded run per local day (Wordle model): same seed for everyone, so week 31's chaos hits every founder alike. One soft attempt per day, streak counter, every 3rd daily is a VC "hard mode day". Run cards from dailies carry a `?seed=DAILY-N` challenge link so friends can replay your exact run lock-free — only real `DAILY-n` codes are accepted, free runs are unseeded. This is the retention core; see `TODO.md` Priority 5 for the determinism design.

---

## 5. Game Mechanics

### Modes

| Mode             | Starting Cash | Weekly Burn | MRR Goal | Deadline |
| ---------------- | ------------- | ----------- | -------- | -------- |
| 🌱 Bootstrapped  | $5,000        | $375        | $2,000   | None     |
| 💰 Took VC Money | $50,000       | $1,150      | $8,000   | Week 60  |

VC mode is intentionally harder under the hood: higher burn, bigger goal, board-meeting events, growth clock pressure. The two modes teach different strategic mindsets in the same system.

### Actions

| Action                  | Energy Cost | Effect                                                                                                                                                                                     |
| ----------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 🔨 Build                | −15         | Grows `product`. Multiplied by `insight`. Low energy = sloppy work.                                                                                                                        |
| 💬 Talk to users        | −10         | Grows `insight`, which multiplies all future builds. Occasionally converts listeners to signups.                                                                                           |
| 🚀 Launch / Ship update | −20         | Requires `product ≥ 15`. Converts product + hype into users and paying customers. First launch gives extra hype. Adds +5 tech debt.                                                        |
| 🧹 Refactor             | −15         | −25 tech debt, +2 product. Appears once debt ≥ 15. High debt weakens builds, raises churn, and triggers outage events.                                                                     |
| 🔄 Pivot                | −25         | Unlocks after first launch + `insight ≥ 20`. Resets product to 40%, most users leave, half of paying customers stay. Adds +18 insight and a permanent 25% build multiplier (stacks twice). |
| 💼 Freelance gig        | −20         | +$900–1,400 cash. Extends runway. Builds nothing.                                                                                                                                          |
| 😴 Rest                 | —           | +30 energy. Low energy debuffs all productive actions. Burnout at 0 energy wastes 2 weeks.                                                                                                 |

### Stats

- **Energy** — degrades with work. Collapses to 0 = forced 2-week burnout
- **Product** — quality of what you've built. Caps at 100. Insight multiplies how fast it grows
- **Insight** — earned by talking to users. The master multiplier: it improves build efficiency, launch conversion, and pivot value
- **Hype** — organic reach. Decays each week. Spikes from launches, viral events, HN, podcasts
- **Tech debt** — rises +5 per ship. Drags build output (`×(1 − debt/150)`), adds churn (`+debt×0.0004/wk`), and unlocks outage events: 🍝 pipeline crash at 45+, 🔥🍝 full meltdown at 70+ (costs paying customers). Paid down by Refactor; pivot keeps only 40% of it

### The Pivot Mechanic

The pivot is the highest-risk, highest-reward move in the game. It only unlocks when the player has already launched (so they have real feedback) and has accumulated enough insight to make a confident call.

On pivot:

- Product resets to 40% (you salvage the core, ditch the rest)
- Tech debt resets to 40% (most of the spaghetti goes in the bin)
- 70% of free users leave
- 50% of paying customers follow you to the new direction
- Insight jumps +18
- Every future build week is 25% more effective (stacks up to 2 pivots = +50%)

This teaches the real lesson: a well-timed pivot with high insight is often the fastest path to PMF. A pivot with low insight is just thrashing.

### Random Events (~45% chance per week)

**Choice events** (player must decide):

- 🔥 Server crash: pay $250 for fast fix, or fix yourself (free, lose energy + some users)
- 📩 Consulting offer: take $2,000 / 2 weeks of distraction, or decline for insight
- 💒 Friend's wedding: go (−$350, +energy) or skip (build, but feel it)
- 🤝 Acquisition offer (week > 20, paying ≥ 25): sell now (Acquired ending) or decline for hype + insight
- 🐳 Whale customer: +$1,500 prepaid, but the next 2 build weeks produce nothing
- 🤖 Platform price hike: absorb +$100/wk burn forever, or lose 2 build weeks migrating
- 🧨 Churners ask for a call: −10 energy +4 insight, or lose 2 paying
- 💸 Tax bill (boot, week > 20): $600 now or $250/wk × 3 weeks
- 🦠 Sick week: push through (−15 energy) or properly rest (+15 energy, −5 hype)

**Automatic events:**

- 🟠 HN front page (needs high product + hype)
- 🐦 Build-in-public thread goes viral
- 📉 Churn wave
- 😬 Funded competitor launches with your tagline
- 💻 Laptop dies ($700)
- 💌 Fan email (+energy)
- 🎙️ Podcast appearance
- 🌧️ Imposter syndrome spiral (costs energy when already low)
- 🏛️ Board check-in with awkward silence (VC mode)
- 📰 TechCrunch puff piece via investor intro (VC mode)
- 🍝 Deploy pipeline crash (debt 45–69): lose users + energy
- 🔥🍝 Full tech-debt meltdown (debt ≥ 70): lose users, paying customers, and energy
- 👯 Copycat ships your flagship feature: product −8
- 💔 Biggest account churns (paying ≥ 30): −8% paying in one hit
- 🦄 Celebrity tweet (rare, ~1 in 40 runs): +150–350 users, +40 hype
- 🧲 SEO kicks in (product ≥ 60, week > 20, once): permanent +2–4 users/week

### Shareable Run Card

Every end screen (win or lose) generates a text run card:

```
🍜 RAMEN PROFITABLE
🌱 Bootstrapped run
✅ TacoStack: ramen profitable in 31 weeks!
🏆 Grade S · “Zero-Pivot Purist”
📈 MRR $2,001 / $2,000 goal
▁▁▁▁▁▂▄▄▄▆█🍜
🚀 7 launches · 💬 5 convos · 🔄 0 pivots
Think you can do better?
```

One-tap copy. Designed for pasting into Threads, X, Slack, or a group chat.
Daily runs add a `📅 Daily #N · ✅ week W · 🔥 streak` line and replace the
closing taunt with a `Beat my run → …?seed=DAILY-N` challenge link.

---

## 6. Strategy Layer (What the Game Secretly Teaches)

The game is won by the player who internalises these truths — the same ones in every great startup playbook:

1. **Talk to users first.** Insight multiplies everything. Building without it is half-speed.
2. **Launch embarrassingly early.** You can't earn MRR from something nobody's seen.
3. **Ship updates, not just the first launch.** Each ship converts waiting users.
4. **Manage your energy.** Burnout wastes more time than rest costs.
5. **Pivot with conviction, not desperation.** The mechanic only unlocks when you have the insight to do it right.
6. **Freelancing is oxygen, not fuel.** It keeps you alive but doesn't move the needle.

The post-mortem on every run names exactly which of these the player got wrong.

---

## 7. Architecture

### Where things live

| Path                           | Role                                                                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/engine.ts`            | Pure game engine — no React, no DOM, no browser APIs. **All mechanic changes happen here.** Exports modes, actions, events, RNG, grading.     |
| `src/lib/engine.test.ts`       | Daily-seed determinism suite: path independence, replay, seed sensitivity, RNG uniformity, date plumbing.                                      |
| `src/components/RamenProfitable.tsx` | UI only. Screens (splash → start → play → end), localStorage persistence, analytics calls. Never holds game math.                        |
| `src/components/StrategyGuide.tsx`   | The published strategy guide at `/iddqd/` (noindex; hinted on the lost screen after 2 lifetime losses). Its numbers are public claims about the live game. |
| `src/components/Changelog.tsx`       | Public, hand-written, player-voice changelog at `/changelog/`.                                                                           |
| `src/analytics.ts`             | Umami loader and the four fixed, property-free events.                                                                                        |
| `index.html`, `changelog/`, `iddqd/` | The three pages, each its own Vite entry, so every page keeps a real path on GitHub Pages.                                               |
| `scripts/ramen-sim.mjs`        | Monte Carlo balance harness (`bun run sim`). Imports the real engine — no hand-ported copy.                                                   |
| `scripts/capture-og.ts`        | Recreates `public/og-image.png` (1200×630) from the running game (`bun run capture:og`).                                                      |

### State & persistence

Run state is in-memory (`useState`); nothing about an active run survives a
refresh. localStorage is used only for soft meta-state — name (`ramen-name-v1`),
achievements (`ramen-achievements-v1`), daily lock (`ramen-daily-v1`), streak
(`ramen-streak-v1`), lifetime losses (`ramen-losses-v1`). **Every storage
access is try/catch-guarded: the game must boot and play with storage fully
blocked** (Safari "Block all cookies" crashed the whole page once — never
again).

### Determinism

Every roll flows through an injected `Rng` tagged with a channel. Daily runs
derive each roll from `hash(seed, week, channel, counter)` — not a consumed
stream — so two players making different choices still share the same week-31
chaos. UI-only randomness (the name generator) uses plain `Math.random` and
must never touch the seeded rng.

### The discipline (in order, after ANY mechanic change)

1. Change `engine.ts` only
2. Re-run `bun run sim` — targets: boot skilled ≥ 93%, VC skilled ≥ 88%, VC casual ≥ 55%
3. Recalibrate `GRADES_V2` from the new percentiles
4. Update the numbers in `src/components/StrategyGuide.tsx` — they're public claims
5. Run `bun run test`
6. Add a changelog entry in `src/components/Changelog.tsx`

### Design tokens

```ts
const C = {
  red: '#E63312', // ramen packet red — primary brand colour
  gold: '#FFB81C', // noodle gold — CTAs and highlights
  ink: '#2B1D14', // soy brown — primary text
  broth: '#FFF8EE', // warm off-white — background
  green: '#1A7A4C', // scallion green — money/positive
  vc: '#3D2FA0', // VC purple — mode accent
}
```

Display font: **Archivo Black** (self-hosted from `public/fonts/`, SIL Open Font License, not covered by this repo's MIT license).  
Body font: system-ui stack.  
Mono font: ui-monospace stack (used for numbers and log timestamps).

Visual signature: comic-book-style `box-shadow: 3px 3px 0 ink` on all cards — thick, offset, no blur. Pairs with the ramen-packet red header.

---

## 8. Marketing

### Positioning

> "The only startup simulator that punishes you for the same mistakes real founders make."

It's not a tycoon game. It's not an idle clicker. It's a decision-training tool with a roguelike loop — and that specificity is the pitch.

### Threads launch copy (two variants, both ~350 chars)

**Story-first (recommended):**

```
I made a browser game where you try not to run out of ramen money 🍜

Every week: build, ship, or talk to users. Random events hit — server crashes at 2am, churn waves, HN front page.

Two modes: bootstrapped ($5k, survive) or VC-backed ($50k, hit $8k MRR before the board fires you).

It's secretly a YC curriculum disguised as a game. Free to play 👇
```

**Pain-point opener:**

```
Every startup mistake has a consequence in this game:

🔨 Build without talking to users → wasted weeks
🚀 Launch too late → out of cash
😴 Ignore energy → burnout collapses two weeks

Win by hitting ramen profitability before the money runs out.

Free browser game. No install. Runs in 15 min 🍜👇
```

### Distribution channels

- **Hacker News Show HN** — "Show HN: I built a browser game that teaches startup fundamentals" — ideal posting time Tuesday/Wednesday 9am PT
- **Indie Hackers** — post in #projects with the run card mechanic as the hook
- **r/SideProject** and **r/webgames** — the roguelike structure and permadeath are genuine genre credentials
- **Threads / X** — the shareable run card is the organic loop; each player who shares it brings 2–5 more
- **Build-in-public** — document the making of the game itself (this conversation is the content)

### Why the shareable run card matters

Viral loops in games are usually cosmetic (share your score). The run card here is narrative — it tells a story (won in 34 weeks, 1 pivot, 5 launches) that makes other players want to compare. It's designed for pasting into any text field, no screenshot required.

---

## 9. Roadmap

The living backlog is **`TODO.md`** — prioritized tasks, a parking lot of
good-but-not-yet ideas (telegraphed storms, ghost runs, post-win endless
mode, secret achievements), and an explicitly-deprioritized list. Ideas
graduate parking lot → task → shipped changelog entry, and anything that
conflicts with the Non-Goals above doesn't enter the funnel. (This section
used to hold a v3 wishlist; most of it was either shipped, deprioritized, or
promoted into the Non-Goals.)

---

## 8. Data and privacy

The game has no backend and no accounts. Everything runs in the browser and
the only things stored are the five `localStorage` values listed above. Page
views and four property-free events (`run_started`, `run_ended`,
`run_card_copied`, `achievement_unlocked`) go to Umami, and only on
`gruz0.github.io`; no mode, seed, name or result is sent.

## 9. Run locally

```bash
bun install
bun run dev        # http://localhost:5173/
bun run test       # engine determinism checks
bun run sim        # Monte Carlo balance harness
bun run check      # Biome + knip
bun run build
```

See `CONTRIBUTING.md` for the scripts, layout and release flow.

## 10. Author

I'm [Alexander Kadyrov](https://alexkadyrov.com/), a founding engineer based in Dubai with 20+ years of shipping software. I take a product from the first user conversation to production, without a manager. Ramen Profitable is a game about what they don't teach in YC; the source is on [GitHub](https://github.com/gruz0/ramen-profitable).

**I'm open to founding engineer roles.** I'm looking for an early startup with a problem worth solving, where I own a part of the product end to end. If that's you, [email me](mailto:hi@alexkadyrov.com?subject=Founding%20engineer%20role) or message me on [LinkedIn](https://www.linkedin.com/in/alexanderkadyrov/). In the meantime I take on short projects: [book a call](https://cal.com/alexkadyrov/startups).

I'm also building [Say42](https://say42.com/?utm_source=ramen-profitable&utm_medium=readme), which helps you post on social media every day, even when your week gets busy.

---

_Built in collaboration with Claude (Anthropic). UI lives in
`src/components/RamenProfitable.tsx`; every game rule lives in
`src/lib/engine.ts`._
