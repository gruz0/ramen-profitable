import type React from 'react'
import { AUTHOR_URL, GAME_HREF, SAY42_URL } from '../lib/site'

// Hand-written, player-facing notes — one card per day we shipped something.
// Add new days to the TOP. Keep the voice of the game: honest, a little
// self-deprecating, zero corporate.
interface ChangeDay {
  date: string // YYYY-MM-DD
  dateLabel: string
  title: string
  emoji: string
  items: React.ReactNode[]
}

const CHANGELOG: ChangeDay[] = [
  {
    date: '2026-12-20',
    dateLabel: 'December 20, 2026',
    title: 'Readable, at last',
    emoji: '👓',
    items: [
      <>
        🩹 Fixed: on narrow phones the ramen shelf pushed the page sideways and the week badge sat on top of the logo.
        Both now stay in their lane.
      </>,
      <>
        📱 On phones, the latest week’s news now sits <b>above your moves</b>. No more scrolling down to learn your
        server caught fire.
      </>,
      <>
        ⌨️ <b>Keyboard players:</b> you keep your place between screens and events, and you can actually see where you
        are. Screen readers now get told what each week did.
      </>,
      <>
        🔆 Darker reds behind small text, darker colors in the strategy guide, and an <b>S grade</b> you can read. You
        earned it; you should be able to see it.
      </>,
      <>
        ⏸️ The landing page demo has a pause button, and waits for you to press play if your device asks for less motion.
      </>,
      <>🔤 Text now grows when you make your browser’s font bigger.</>,
      <>
        📋 If copying your run card fails, the game now admits it and tells you to copy it by hand, instead of saying
        nothing.
      </>,
    ],
  },
  {
    date: '2026-06-12',
    dateLabel: 'June 12, 2026',
    title: 'The Daily Challenge',
    emoji: '📅',
    items: [
      <>
        📅 <b>The Daily Challenge.</b> One shared run per day — same seed, same chaos, for every founder on the planet.
        If your week 31 server fire felt personal, it wasn’t: everyone got it. One attempt, new run at local midnight.
      </>,
      <>
        🌶️ Every third daily is a <b>💰 VC day</b> — hard mode, board deadline and all. Same rule for everyone, so the
        bragging stays fair.
      </>,
      <>
        🎲 <b>Challenge links.</b> Daily run cards now end with a “beat my run” link. Friends play your exact seed —
        same events, their choices — without spending their own daily attempt.
      </>,
      <>
        🧹 The <b>Refactor</b> move now announces itself the week tech debt first piles up, instead of quietly appearing
        and hoping you’d notice. (Many of you never did. That one’s on us.)
      </>,
      <>
        🏷️ The “Debt” bar is now <b>“Tech debt”</b> — it sat right next to your cash and scared people about the wrong
        thing.
      </>,
      <>
        🎬 The landing page widget now plays an actual little run — ship, churn wave, podcast bump — instead of being a
        screenshot pretending to be a game.
      </>,
      <>
        📊 Added anonymous play stats (runs started, endings reached) so we balance the game on data instead of vibes.
      </>,
      <>
        🏠 The <b>RAMENPROFITABLE</b> logo is now a way home from every page — and it asks before abandoning a run in
        progress, because we know how that cursor slips.
      </>,
      <>
        🔥 <b>Daily streaks.</b> Consecutive dailies now count, show on the daily card, and brag on your run card (“🔥
        7-day streak”). Miss a day and it’s back to one — you know how this works.
      </>,
      <>
        🏷️ <b>Name your startup.</b> An optional name field (with a 🎲 generator for the uninspired) threads through the
        whole run — “💀 TacoStack: out of cash, week 13” is a much better story than an anonymous bankruptcy.
      </>,
      <>
        🔔 <b>The break-even bell.</b> The week your MRR first covers the burn used to pass in silence — the single best
        moment of the whole journey, and the game just… kept going. Now it rings: banner, log line, the works. Plus
        smaller milestone moments for your first paying customer, $100 MRR, and the halfway mark.
      </>,
      <>
        🩹 Fixed: the game now loads even when your browser blocks storage entirely (looking at you, &quot;Block all
        cookies&quot;). Trophies and streaks can’t persist there, but the ramen still cooks.
      </>,
      <>
        🩹 Fixed: flawless wins were getting consoled with “sometimes the dice just hate you.” The post-mortem now knows
        when you actually won.
      </>,
      <>
        🔔 The break-even bell now rings on the win screen too. Most winning runs blow through break-even and the goal
        in the same week, and the single best moment of the journey was getting skipped — right at the moment you’d
        earned it.
      </>,
      <>
        🎲 Challenge links are now real <b>DAILY-n</b> seeds only — hand-typed ?seed= URLs (including suspiciously
        future-dated ones, nice try) no longer render a challenge card.
      </>,
      <>📜 This changelog. Hello.</>,
    ],
  },
  {
    date: '2026-06-11',
    dateLabel: 'June 11, 2026',
    title: 'Grades, titles & trophies',
    emoji: '🏅',
    items: [
      <>
        🏅 <b>Letter grades on every win</b>, S through D, calibrated against thousands of simulated optimal runs. Only
        about 1 perfectly-played run in 10 earns the S — if you got one, frame it.
      </>,
      <>
        📛 <b>Run titles.</b> Every run now ends with the story it earned: Phoenix, Burnout Collector, Zero-Pivot
        Purist, Builder in the Void, So Close…
      </>,
      <>
        📈 The run card grew an <b>MRR sparkline</b> — your whole arc in twelve characters, ending in a 🍜 if you made
        it.
      </>,
      <>
        🏆 <b>10 achievements</b> and a trophy shelf on the start screen. Some are skill. One is pure luck. You’ll know
        it when it hits.
      </>,
      <>
        🤫 A full <b>strategy guide</b> exists now… behind an old cheat code. Losing twice tends to jog the memory.
      </>,
      <>
        🔬 Under the hood: the game logic moved into a pure engine wired to a Monte Carlo simulator — every balance
        claim above is tested on thousands of runs, not guessed.
      </>,
    ],
  },
  {
    date: '2026-06-10',
    dateLabel: 'June 10, 2026',
    title: 'The game is born',
    emoji: '🍜',
    items: [
      <>
        🍜 <b>Ramen Profitable launches.</b> One move per week, two modes — 🌱 Bootstrapped ($5k, no deadline, no mercy)
        and 💰 VC-backed ($50k, week-60 board review) — and one goal: get the internet to pay your rent before the money
        runs out.
      </>,
      <>
        🍝 <b>Tech debt.</b> Every ship leaves spaghetti behind. Let it pile up and builds slow down, deploys collapse,
        servers melt at 2am. Refactor exists for a reason.
      </>,
      <>
        🤝 <b>A third ending.</b> Around week 20, with real customers, a bigger competitor might email. Selling is a
        real ending — whether it’s a win is between you and your run card.
      </>,
      <>
        🃏 A deck of dilemmas: the whale customer, the platform price hike, the tax office (it finds everyone), the sick
        week, the save-the-churner call, your best friend’s wedding.
      </>,
      <>
        🦄 A <b>celebrity tweet</b> event exists. Roughly 1 run in 40. It cannot be farmed, only received.
      </>,
      <>
        📋 Every ending produces a <b>shareable run card</b> — wins and faceplants alike. Especially the faceplants.
      </>,
    ],
  },
]

export default function Changelog() {
  return (
    <div style={{ minHeight: '100vh' }}>
      <style>{`
  .cl-body {
    --red: #E63312;
    --red-dark: #B22409;
    --gold: #FFB81C;
    --gold-soft: #FFE3A1;
    --ink: #2B1D14;
    --ink-soft: #6E5B4E;
    --broth: #FFF8EE;
    --card: #FFFFFF;
    --green: #1A7A4C;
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
  .cl-body *, .cl-body *::before, .cl-body *::after { box-sizing: border-box; }
  .cl-wrap { max-width: 720px; margin: 0 auto; padding: 0 16px 64px; }
  .cl-hero { background: var(--red); border-bottom: 3px solid var(--ink); padding: 26px 16px 22px; text-align: center; margin-bottom: 28px; }
  .cl-hero-title { font-family: var(--display); font-size: min(clamp(1.625rem, 6vw, 2.375rem), 7.8vw); color: #fff; letter-spacing: .5px; line-height: 1; text-shadow: 2px 2px 0 var(--ink); }
  .cl-hero-title span { color: var(--gold); }
  .cl-hero-sub { margin-top: 10px; font-size: 0.75rem; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; }
  .cl-hero-sub span { display: inline-block; padding: 4px 10px; border-radius: 8px; background: var(--ink); color: var(--gold-soft); }
  .cl-intro { background: var(--gold-soft); border: 2px solid var(--ink); box-shadow: 3px 3px 0 var(--ink); border-radius: 12px; padding: 14px 16px; margin-bottom: 26px; font-size: 0.875rem; line-height: 1.6; }
  .cl-day { background: var(--card); border: 2px solid var(--ink); box-shadow: 4px 4px 0 var(--ink); border-radius: 14px; padding: 18px 20px; margin-bottom: 24px; }
  .cl-day-header { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
  .cl-date { font-family: var(--mono); font-size: 0.6875rem; font-weight: 700; background: var(--gold); border: 2px solid var(--ink); border-radius: 99px; padding: 3px 12px; transform: rotate(-2deg); box-shadow: 2px 2px 0 var(--ink); white-space: nowrap; }
  .cl-day-title { font-family: var(--display); font-size: 1.1875rem; letter-spacing: .3px; }
  .cl-day ul { margin: 0; padding: 0; list-style: none; }
  .cl-day li { font-size: 0.84375rem; line-height: 1.6; padding: 9px 0; border-top: 1.5px dashed #EFE4D4; }
  .cl-day li:first-child { border-top: none; padding-top: 0; }
  .cl-day li:last-child { padding-bottom: 0; }
  .cl-day b { color: var(--ink); font-weight: 800; }
  .cl-footer-cta { display: block; text-align: center; margin-top: 32px; background: var(--gold); color: var(--ink); border: 3px solid var(--ink); box-shadow: 5px 5px 0 var(--ink); border-radius: 14px; padding: 14px; font-family: var(--display); font-size: 1rem; letter-spacing: .5px; text-decoration: none; }
  .cl-footer-note { text-align: center; margin-top: 18px; padding-top: 14px; border-top: 1.5px solid #EFE4D4; font-size: 0.75rem; color: var(--ink-soft); }
  .cl-footer-note a { color: var(--ink); font-weight: 700; text-decoration: none; border-bottom: 1.5px solid var(--ink); }
  @media (max-width: 480px) {
    .cl-day { padding: 14px; }
  }`}</style>
      <div className="cl-body">
        <div className="cl-hero">
          <a href={GAME_HREF} className="cl-hero-title" style={{ display: 'inline-block', textDecoration: 'none' }}>
            RAMEN<span>PROFITABLE</span>
          </a>
          <h1 className="cl-hero-sub">
            <span>Changelog · shipped every day · just like the game tells you to</span>
          </h1>
        </div>

        <main className="cl-wrap">
          <div className="cl-intro">
            🚀 The game says <b>ship every two weeks</b>. We try to hold ourselves to a harder drumbeat — here’s
            everything that shipped, day by day, since the first cup of ramen.
          </div>

          {CHANGELOG.map((day) => (
            <section className="cl-day" key={day.date}>
              <div className="cl-day-header">
                <span className="cl-date">{day.dateLabel}</span>
                <h2 className="cl-day-title" style={{ margin: 0 }}>
                  {day.emoji} {day.title}
                </h2>
              </div>
              <ul>
                {day.items.map((item, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a day's items are a fixed list
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          ))}

          <a href={GAME_HREF} className="cl-footer-cta">
            🍜 PLAY THE LATEST VERSION
          </a>
          <div className="cl-footer-note">
            Built by <a href={AUTHOR_URL}>Alex Kadyrov</a> — new entries land here the day they ship.
            <br />
            Also by Alex: <a href={SAY42_URL}>Say42</a>, post on social media every day, even when your week gets busy.
          </div>
        </main>
      </div>
    </div>
  )
}
