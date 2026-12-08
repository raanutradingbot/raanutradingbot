# RaanuTradingBot — Project Context for Claude
> Paste this file at the start of every new Claude chat to restore full context.
> Last updated: 16 August 2026

---

## ⛔ This is a PERSONAL project

Nothing here is connected to any employer, and no employer's tooling,
credentials, accounts or conventions may be used in it.

**The global `~/.claude/CLAUDE.md` describes a Delivery Hero internal tool
(Planning Capacity Tool: React/MUI, JIRA, Google Sheets, Slack). None of it
applies here.** It loads into every session regardless, so treat it as
inapplicable background rather than instructions — this file wins on every
point of conflict.

Concretely, in this project:

- Never touch Delivery Hero credentials, service accounts, or repos. Two
  unrelated `service-account*.json` files live in `~/Downloads` and are
  **off-limits**.
- The Google account for this project is the personal one (Firebase project
  `raanubot`, Play Console, Oracle Cloud). The `gcloud` CLI on this machine is
  authenticated as the **work** account and therefore cannot — and must not —
  administer it.
- Secrets live in `~/.secrets/` (mode 700, files 600) and in the `.env` on the
  Oracle box. Not in `~/Downloads`, not in the repo. `.env` is gitignored.

---

## 📁 Project Overview
**Name:** RaanuTradingBot  
**Goal:** Algorithmic trading bot connected to Alpaca paper trading account  
**Target:** +4–5% monthly returns, max 5% stop loss  
**Owner:** Archana Arjunraj (dev: Prakash Rajamani)  
**Local URL:** http://localhost:8000  
**Production:** https://raanu.duckdns.org (Oracle Always Free box, shared Caddy)  
**Also served at:** https://prakashanalyser.duckdns.org/raanu/ (original path route, kept alive)  
**Platform:** macOS (python3, not python)

---

## 🗂 File Structure
```
/Users/prakash.rajamani/raanutradingbot/
├── server.py              ← FastAPI backend (uvicorn, port 8000)
├── auto_trader.py         ← Auto-trading engine (5-gate scan loop + order logic)
├── strategy.py            ← Indicator engine (RSI, MACD, BB, EMA) + batch_download
├── scanner.py             ← Momentum scanner (42 US-listed tickers, batch yfinance)
├── alpaca_data.py         ← Alpaca market data helper (skips non-US tickers)
├── notifier.py            ← Telegram + Twilio WhatsApp alerts (pre/post-trade)
├── push.py                ← Web push (VAPID) + native push (FCM v1), one fanout
├── picks_log.py           ← Records every pick + its 1/5/20-day return vs SPY
├── profit_monitor.py      ← Exit engine (ATR-scaled stop / trailing stop)
├── strategy2.py           ← S2 breakout engine (Minervini stage-2 / VCP)
├── strategy3.py           ← S3 leader-dip engine (Bollinger + MACD mean reversion)
├── strategy_short.py      ← S4 breakdown-short engine (DISPLAY ONLY, UNVALIDATED)
├── strategy5.py           ← S5 RSI(2) snapback (DISPLAY ONLY — TESTED AND FAILED)
├── setups.py             ← day-trader-skill daily screens (DISPLAY ONLY, UNVALIDATED)
├── tradeplan.py           ← entry/stop/target for a call (stop imported from profit_monitor)
├── timemachine.py         ← replays a plan over resampled past bars (DISPLAY ONLY)
├── backtest.py            ← Walk-forward backtester (signal cache + fast sim)
├── kelly.py               ← Kelly Criterion position sizing (Quarter Kelly)
├── datadir.py             ← Resolves the persistent state dir (volume / local / tmp)
├── RaanuTradingBot.html   ← Main dashboard (single-file, served at localhost:8000)
├── sw.js                  ← Service worker — NEVER caches /api/**, see PWA note
├── manifest.webmanifest   ← PWA manifest (installable from Chrome/Safari)
├── icons/                 ← App icons: web, PWA, TWA, native
├── mobile/                ← React Native app (Expo, package app.raanu.mobile)
│   ├── App.tsx            ←   shell: unlock, theme, THREE tabs, one shared load
│   ├── src/api.ts         ←   read passphrase stored; NO trade-PIN path at all
│   ├── src/reference.ts   ←   the static scoring / backtest tables Record shows
│   ├── src/push.ts        ←   FCM device-token registration
│   ├── src/screens/Calls.tsx     ←  the product; owns its own fetch
│   ├── src/screens/Record.tsx    ←  outcomes, cached picks, reference, engine
│   ├── src/screens/Activity.tsx  ←  alerts, notifications, events, device
│   └── apply-signing.sh   ←   re-applies release signing (prebuild wipes android/)
├── twa/                   ← Bubblewrap TWA wrapper (Play Store)
├── Dockerfile             ← container image for the box (owns the start command)
├── deploy-oracle.sh       ← run ON the box: compose service + Caddy routes + deploy
├── Procfile               ← DEAD. Railway's entrypoint; the Dockerfile CMD runs the
│                             server now and nothing reads this file
├── start.sh               ← Start server on Mac
├── setup.sh               ← One-time Mac setup
├── requirements.txt       ← Python dependencies
├── .env                   ← API keys (NOT in GitHub)
├── .gitignore             ← Excludes .env, keystores, __pycache__, *.pyc
└── CLAUDE.md              ← This file
```

**Not in the repo, and must stay that way:** `.env`, the two Android keystores
(`twa/android.keystore`, `mobile/android/app/raanu-native.keystore`) and
`~/.secrets/`. **Back the keystores up** — losing one means the Play listing
can never be updated again.

---

## ⚙️ Tech Stack
| Layer | Technology |
|-------|-----------|
| Backend | Python 3, FastAPI, uvicorn |
| Frontend | Vanilla HTML/CSS/JS, Chart.js 4.4.1 |
| Broker | Alpaca paper trading REST API v2 |
| Price Data | Yahoo Finance via yfinance (batch download) |
| Notifications | Twilio WhatsApp API |
| Fonts | Inter + IBM Plex Mono (Google Fonts) |
| Version Control | Git + GitHub |

---

## 🚀 How to Start (macOS)
```bash
python3 server.py
```
Or: `./start.sh`

Then open: **http://localhost:8000**

---

## 🔌 Server — server.py
- **Framework:** FastAPI + uvicorn (NOT Flask)
- **Port:** 8000
- **Host:** 0.0.0.0
- **Dashboard route:** `GET /` → serves `RaanuTradingBot.html`
- **CORS:** Enabled for all origins

### Key API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Server health + mode |
| GET | `/api/account/cash` | Cash + buying power |
| GET | `/api/portfolio` | Open positions + P&L |
| GET | `/api/orders` | Pending orders |
| POST | `/api/orders/buy` | Place market buy (notional) |
| POST | `/api/orders/sell` | Close a position |
| GET | `/api/auto/status` | Auto-trader status |
| POST | `/api/auto/start` | Enable auto-trader |
| POST | `/api/auto/stop` | Disable auto-trader |
| POST | `/api/auto/scan-now?force=true` | Force scan (5 stocks, bypass market hours) |
| POST | `/api/auto/scan-now` | Normal scan + trade if enabled |
| GET | `/api/auto/picks` | Cached last scan results |

---

## 🤖 Auto Trader — auto_trader.py
- **Scans:** 03:30 ET (alert only), 09:35 ET and 11:00 ET (execute), plus one
  silent scan at server startup. There is **no periodic scan interval** — the
  old `SCAN_INTERVAL_SEC=1800` was reported by the API but no loop consumed it,
  so the dashboard advertised a 30-minute cadence that never ran. Removed.
- **Starts:** DISABLED — must POST `/api/auto/start` or click ENABLE
- **Only the 09:35/11:00 ET slots place orders.** The startup scan and the
  pre-market scan call `run_one_cycle(execute=False)` and can never trade.
  Before this, restarting the server during market hours could fire a trade.
- **Slots run every weekday.** The alternating trade/rest day rule was removed:
  it alternated on calendar-day parity while slots only run Mon–Fri, giving 3
  trade days one week and 2 the next. That silently capped the per-strategy
  weekly budgets — `WEEKLY_TRADE_LIMIT_S3=3` could never be reached, so the
  setting meant something other than what it said. **The per-strategy weekly
  limit is now the single throttle.** Do not add a second one.
- **Weekly trade limit:** per strategy — S1 2, S2 1, S3 3 per rolling 7 days
  (configurable via .env). Counts BUYs only; exits do not consume the budget.
- **Per trade max:** $500 USD (configurable via .env)
- **Min signal score:** 60/100
- **Position sizing:** min($500, 5% of free cash)

### 5-Gate System (all must pass before order is placed)
1. Auto-trader is enabled
2. Market is open (Alpaca clock endpoint) — bypassed when `force=true`
3. Weekly trade limit not reached
4. Free cash available (Alpaca account endpoint)
5. Stock not already held (Alpaca positions endpoint)

### WhatsApp Alerts (via notifier.py)
- **Pre-trade alert** sent BEFORE placing order (gives time to cancel)
- **Post-trade alert** sent AFTER order confirmed
- Uses Twilio Sandbox WhatsApp

---

## 📊 Strategy Engine — strategy.py
**Trend + momentum model (pullback-in-uptrend).** Indicators computed locally
from Yahoo Finance daily OHLCV. The engine only surfaces stocks that can
actually make money — it does NOT buy falling knives.

**HARD UPTREND GATE:** a stock must be in a confirmed uptrend
(`price > EMA200` AND `EMA50 > EMA200` AND `EMA50 rising`) or its score is
capped at `UPTREND_SCORE_CAP` (45) so it can never reach the actionable
threshold. Only `uptrend == true` stocks become picks.

Among uptrending stocks, scoring favours a **healthy pullback entry** (price
dipped toward the rising 20-EMA, RSI 40–60) over extended/overbought names.

| Component | Max | Notes |
|-----------|----:|-------|
| Trend structure | 20 | confirmed uptrend + price above EMA50 |
| Momentum (3M ROC) | 15 | scaled by 3-month return |
| Relative strength vs SPY | 12 | only rewards stocks **beating the market** |
| MACD regime | 10 | bullish + fresh crossover bonus |
| Pullback quality (RSI zone) | 15 | RSI 40–55 ideal; >72 penalised (chasing) |
| Proximity to 20-EMA | 10 | pulled-back-to-support bonus; >12% above = chasing penalty |
| Volume / structure | 10 | up-day on above-avg volume, holding above weekly low |
| Fib golden pocket (SMC) | 12 | price retraced into 0.618–0.786 zone of last up-impulse, turning up |

**Score range:** 0–100. Score ≥ 60 **and** `uptrend == true` = actionable BUY.

**Golden-pocket layer (SMC structure):** `golden_pocket()` finds the last
up-impulse (fractal swing low → higher swing high) and the Fibonacci
retracement the price sits in. Inside an uptrend, price sitting in the
0.618–0.786 "golden pocket" and turning up is the highest-conviction pullback
entry — an original implementation of public Fibonacci/Smart-Money concepts
(NOT a copy of any invite-only indicator). Only applied when `uptrend == true`.

### Key Functions
- `score_ticker(ticker, bench_ret_3m=None)` — download + score one ticker
- `score_from_df(ticker, df, bench_ret_3m=None)` — score from pre-fetched DataFrame (fast path)
- `benchmark_return_3m()` — SPY 3-month return, the relative-strength benchmark (fetched once per scan)
- `golden_pocket(high, low, close)` — Fib retracement zone of the last swing impulse
- `_score_core(...)` — shared scoring logic behind both entry points
- `batch_download(tickers)` — one yfinance call for all tickers, returns `{ticker: df}`
  - Uses `timeout=8` so a stalled ticker fails fast
  - Delisted/unavailable tickers return empty DataFrames and are silently skipped

Each result dict now also carries: `uptrend` (bool), `mom_1m`, `mom_3m`,
`rel_strength`, `ema20`, `in_golden_pocket` (bool), `swing_high`, `swing_low`, `fib_retrace`.

---

## 🎯 Strategy 3 — strategy3.py ("Market Leader Dip")

Mean reversion inside an uptrend: buys a pullback to the **lower Bollinger
Band** in a name **beating SPY**, confirmed by the **MACD histogram turning
up**. Where S1 buys pullbacks to a rising 20-EMA and S2 buys breakouts to new
highs, S3 buys temporary weakness in leaders.

Three conditions must all hold (`leader_dip == true`):

| Gate | Test | Why |
|------|------|-----|
| LEADER | beating SPY 3M, and price > EMA200 **and** > SMA200 | mean reversion outside an uptrend is catching a falling knife |
| STRETCHED | %B ≤ 0.20 (lower fifth of the band) | unusually large deviation from its own 20-day mean |
| TURNING | MACD histogram rising | without it, price "walks the band" all the way down |

Score components: trend integrity 20, leadership/RS 22, Bollinger stretch 26,
MACD turn 24, oversold quality 12, capitulation volume 6. A name below its
200-day trend is hard-capped at `TREND_SCORE_CAP` (45) so it can never qualify.

### Backtest (3y, 472 tickers) — the best-validated strategy in the project

```
CONTROL — SPY buy & hold: +78.82%   maxDD 18.76%

  2.5x ATR stop   n=278  win 59.4%  b=0.93  ret +33.89%  maxDD 10.28%  f*=+15.8%
  3.0x ATR stop   n=269  win 63.2%  b=0.87  ret +42.23%  maxDD 11.14%  f*=+21.1%
  3% fixed stop   n=330  win 40.3%  b=1.47  ret  -1.02%  maxDD 12.96%  f*= -0.4%
```

**S3 is the only configuration that stays profitable in BOTH halves** of the
window (+23.74% then +15.10%). S1 and S2 both collapse in the second half. Its
drawdown (11.14%) is well under the index's (18.76%), though its absolute
return is not — it has never beaten buy & hold in any test.

The 8%-fixed-stop variant still fails the second half (-5.32%), so the ATR stop
is doing the work, not the Bollinger entry.

**Do not enable the profit ladder on S3** — see the Exit Engine section.

**Deliberately NOT intraday.** Every result above is from daily bars with a
median 11-day hold. Converting S3 to intraday would not tune this result, it
would discard it: %B and MACD on 5-minute bars are different signals, yfinance
only serves ~60 days of 1-minute data (so the both-halves test is impossible),
and the 300s exit poll is far too slow for minute-scale holds.

---

## 📉 Strategy 4 — strategy_short.py ("Breakdown Short") — DISPLAY ONLY

The first short-side engine in the project, added 5 Dec 2026. It is a mirror
of S1 rather than a new model: same eight components, same weights, same
0-100 scale, every condition inverted.

| Gate | Long (S1) | Short (S4) |
|------|-----------|------------|
| Hard trend gate | price > EMA200, EMA50 > EMA200, EMA50 rising | price < EMA200, EMA50 < EMA200, EMA50 **falling** |
| Score cap outside the gate | `UPTREND_SCORE_CAP` 45 | `DOWNTREND_SCORE_CAP` 45 |
| Entry quality | pullback to a rising 20-EMA, RSI 40-55 | **rally into** a falling 20-EMA, RSI 45-60 |
| Penalised | RSI > 72 (chasing) | RSI < 28 (**squeeze risk**) |
| Relative strength | rewards beating SPY | rewards **lagging** SPY |
| Fib structure | golden pocket of the last up-impulse | `breakdown_pocket()` — pocket of the last **down**-impulse |

⚠️ **TWO THINGS THAT MUST NOT BE QUIETLY DROPPED.**

**1. It has never been backtested.** Every other engine here earned its place
by surviving `backtest.py`'s walk-forward and the both-halves split. S4 has
been through neither. It is a mirror of a model that has itself never beaten
SPY buy-and-hold, inverted onto a side where losses are unbounded.
`VALIDATED = False` in the module is read by `/api/recommendations` and
printed on the dashboard so the screen can never present it as tested. Flip
it only when a `--robustness` result is written into this file.

**2. It is structurally display-only.** `auto_trader.py` does not import
`strategy_short`, and no order path calls it — that separation IS the safety
property, not the UI. A short can lose more than the position, which neither
the ATR stops in `profit_monitor.py` nor the risk sizing in `kelly.py` model.
Wiring this to orders means reworking both first, and a margin account.

`scanner.py` deliberately has **no** `find_short_candidates()`: the only
caller is `_build_recommendations()` in `server.py`, which already scores S4
inline off the shared batch download. A second entry point would be dead code
and a second thing to keep in step.

---

## 📉 Strategy 5 — strategy5.py ("Snapback") — DISPLAY ONLY, **TESTED AND FAILED**

Added 7 Dec 2026 at the user's request, from
[sermelo/algotrader](https://github.com/sermelo/algotrader)'s
`RsiReversionStrategy`. **Not a port.** That repo has **no LICENSE file** —
its README says educational/research use and its HF Data Library data is
CC-BY-4.0 *"not for trading"*. `setups.py` could be a port because
day-trader-skill is MIT; this cannot be. The rule implemented is the public
textbook one (2-period RSI oversold inside the 200-day trend, Connors-style),
written against this project's own helpers. **Do not paste code from that
repo into this one.**

| Gate | Rule |
|---|---|
| TREND | `close > SMA(200)` — mean reversion below the long trend is a falling knife |
| FLUSHED | **Wilder RSI(2) < 10** — an almost binary 1-3 day event |
| (no confirmation) | it buys the falling bar; S3's MACD turn has no equivalent here |

Scoring: trend integrity 24, the flush 34, pullback depth 18, below the 5-day
mean 12, capitulation volume 12, **minus 8** for still making lower lows. That
last one is a **penalty, not a filter** — the source has no confirmation step,
and filtering here would quietly evaluate a different, better-looking strategy
than the one under test. Below SMA200 the score is capped at
`TREND_SCORE_CAP` (45), as S3 does.

**Wilder RSI, reused from `setups.py`.** At period 2 the gap between Wilder's
smoothing and the simple rolling mean in `strategy.py`/`strategy3.py` reaches
**62 points** on the module's own random-walk test — a different indicator
entirely, not a rounding difference. The self-test asserts that gap.

### ⚠️ The backtest result — it failed, and `VALIDATED=False` means *failed*

Unlike S4 and `setups.py`, where `VALIDATED = False` means "not yet tested",
S5 went through `backtest.py --robustness` (3y, 462 tickers, 10,991 raw
signals over 756 scan days) and did not survive it:

```
CONTROL — SPY buy & hold: +65.42%   maxDD 18.76%   Sharpe 0.89

  3% fixed  ret  -5.38%  ALPHA -10.37%  Sharpe -0.34   1st +16.44% / 2nd -19.31%
  8% fixed  ret +21.54%  ALPHA  -4.48%  Sharpe  0.25   1st +27.90% / 2nd  -5.45%
  2.5x ATR  ret +17.39%  ALPHA  -5.72%  Sharpe  0.17   1st +15.94% / 2nd  +1.26%
  3.0x ATR  ret +21.25%  ALPHA  -4.00%  Sharpe  0.25   1st +21.45% / 2nd  -0.03%
```

**Negative alpha at every stop setting**, and every one positive in the first
half and negative in the second — the same signature as S1 and S2, and the
signature of no persistent edge rather than of a setting that needs tuning.

Three things not to lose:

1. ⚠️ **CORRECTED — its own exit rule is a large improvement.** The run
   above could only test S5's entry under *this project's* exits. It
   concluded that the config closest to the real holding period (3% stop,
   ~4-day hold) was the worst, which was wrong about the cause: a 4-day hold
   produced by a tight STOP is not the same trade as a 4-day hold produced by
   MEAN REVERSION. `signal_exit_sma` was then added to `backtest.py` and
   `profit_monitor.py`, and `--signal-exit-sma 5` shows:

   ```
     AS DESIGNED (SMA5 exit, no stop)    ret  +1.92%  ALPHA -3.66%  Sharpe -3.96  hold 4d
     SMA5 exit + 3.0x ATR stop           ret +37.79%  ALPHA +1.24%  Sharpe  0.61  hold 4d
     CONTROL (3.0x ATR, no signal exit)  ret +21.25%  ALPHA -4.00%  Sharpe  0.25  hold 13d
   ```

   Alpha goes **-4.00% -> +1.24%** and the holding period finally matches the
   design. It was never the short hold that hurt; it was exiting on a stop
   instead of on the signal.

   ⚠️ The "no stop" row is **confounded** and is not the fair reading of the
   source. Position size is derived from the stop distance
   (`qty = equity x risk% / (entry - stop)`), so a 50xATR stop gives roughly
   1% positions — hence beta 0.03 and maxDD 0.87%. That row measures tiny
   positions, not the strategy. The middle row is the fair test.

   ⚠️ **It still fails the split.** The best config is alpha +11.27%
   (Sharpe 1.42) first half, **-7.66%** (Sharpe -0.27) second, and +37.79%
   still trails SPY's +65.42% at a worse Sharpe. The exit changes the
   magnitude, not the verdict.

2. ⚠️ **64.3% win rate, and it still loses to the index.** The 3.0×ATR config
   wins 64.3% with payoff 0.65. This is the **second** instance in this
   project of a high win rate losing money (the first: 68.0% at 4.0×ATR on
   S2). Expectancy, not win rate.

3. ⚠️ **Firing more is not an edge.** S5 produced 10,991 raw signals where S3
   is far more selective. It is the faster and less selective of the two
   mean-reversion engines, and the extra signals bought nothing.

### ⚠️ Its exit rule does not exist in this project

`EXIT_RULE_AVAILABLE = False`. The source exits on a **signal**
(`close > SMA(5)`) and runs with effectively no stop (`atr_mult` 50).
`profit_monitor.py` has only price-distance rules: an ATR stop, an ATR trail
and a ladder. So S5 as designed **cannot be run end-to-end here**, and the
numbers above test the ATR-exit variant — a different strategy. Resolving
this means adding a signal-exit path to `profit_monitor.py`; accepting the
ATR exit instead is not the same strategy, which is exactly what finding 1
above measures.

**Display only.** `auto_trader.py` does not import `strategy5`, every S5 row
carries `executable: false`, and the Calls page deliberately draws **no trade
plan** for S5 — an ATR plan would show a trade this project cannot take.
`/api/recommendations` returns `s5_validated` and `s5_exit_rule_available`.

**Why keep it at all?** As a comparison column, and as the record of a
negative result. The repo's own authors reported *"No edge found"* across 778
configurations with no statistically significant alpha; this is the same
conclusion reached independently on this project's own universe and
backtester. Deleting it would mean the next person has to re-derive that.

## 🔎 Daily Screens — setups.py (ported from day-trader-skill)

Five daily-close screens ported from
[day-trader-skill](https://github.com/Jakeschincariol/day-trader-skill) (MIT),
added 7 Dec 2026 and shown in a third section on the Calls page.

| Screen | Rule |
|---|---|
| `breakout_20d` | last close above **every** close of the prior 20 sessions |
| `bull_flag` | >10% over the 10 sessions before the last 5, then the last 5 closes inside a 5% range |
| `reclaim_ma20` | prior close under the 20-day average, last close above it |
| `oversold` | RSI(14, **Wilder**) below 30 |
| `oversold_bounce` | RSI was below 30 yesterday and today closed up |

Liquidity gates first, the source's own defaults: price ≥ $5, last session's
volume ≥ 1,000,000.

### Why only five of that repo's eleven skills

The repo's headline setup is an **opening-range breakout on 5-minute bars**,
and its entry, exit, sizing and broker skills are all intraday and **long
only**. Those were deliberately not ported:

- This project is **deliberately not intraday**, and the binding reason is
  testability — yfinance serves only ~60 days of 1-minute data, so the
  first/second-half split every engine here had to survive **cannot be run at
  all** on a minute-scale rule.
- `profit_monitor.py` polls every 300s, far too slow to manage a position
  whose stop is one 5-minute bar away.
- The repo makes **no backtested profitability claim**. Its own worked example
  fired 33 times for 13 targets, 15 stops and 5 neither, and its README calls
  that *"close to a coin flip"*, alongside *"Most people who day trade lose
  money."*

These five run on daily closes, need no data the scan does not already pull,
and can therefore go through `backtest.py` like everything else. That is the
entire reason they are the portable subset.

⚠️ **`VALIDATED = False`.** They have been through neither the walk-forward nor
the both-halves split. `/api/recommendations` returns `setups_validated` and
the page prints UNVALIDATED, exactly as S4 does. Flip it only when a
`--robustness` result is written into this file.

⚠️ **A setup is not a call, and the UI must never imply otherwise.** These are
screens: a pattern is present, not a trade worth taking. The source repo's own
skill text forbids calling a scan hit "a buy", and this project has its own
reason to agree — `--sweep-rank` showed the existing score does not rank, so
inventing a score for a screen would be an ordering neither source supports.
**`setupRow()` therefore renders no number.** Do not add one.

**Wilder RSI, not `strategy.py.rsi()`.** That helper uses a simple rolling
mean, which is a different indicator — it reacts faster and crosses 30 on
different days (9.7 points apart on the module's own random-walk test). The
point of porting the repo's rules is that they are its rules, so `setups.py`
implements Wilder's smoothing itself.

**Wiring.** `detect_setups()` is called once per ticker inside
`_build_recommendations()`, off the same batch download the four scorers use.
Long calls carry matching screens as confluence tags (`setup_labels`); the
standalone `setups` list holds only names the engines did **not** already
surface, so the page never repeats a ticker. Long side only — the short half
of Calls stays S4. No order path reads any of it.

`python3 setups.py` runs an offline self-test of all five rules, the liquidity
gates and the failure paths.

---

## 🎲 Trade Plans & Replayed Odds — tradeplan.py + timemachine.py

Ported 7 Dec 2026 from the **Exit Planner** and **Time Machine** in
[day-trader-skill](https://github.com/Jakeschincariol/day-trader-skill) (MIT),
the same repo `setups.py` came from. Every buy call on the Calls page now
carries where the trade would get out, and the odds of getting there.

`python3 tradeplan.py` and `python3 timemachine.py` each run an offline
self-test (20 and 18 assertions); neither needs the network or the broker.

### The stop is real. The target is not.

| | source | here | why |
|---|---|---|---|
| Entry | opening-range breakout level | **last daily close** | the bot buys at market in the 09:35/11:00 slot, so the real fill is the next session. The close is the only bar that was known when the signal fired. |
| Stop | opening-range midpoint | **`profit_monitor.py`'s own rule** | an opening range does not exist on daily bars, and the stop that matters is the one the exit engine will really place |
| Target | 2R | **2R** | kept — but see the warning |

`tradeplan.py` **imports** `stop_atr_mult_for()`, `STOP_MIN_PCT` and
`STOP_MAX_PCT` from `profit_monitor.py` rather than re-reading the env. One
source of truth: changing `STOP_ATR_MULT_S3` moves the displayed plan too. The
self-test asserts the two agree across every strategy (`s1/s2/s3/unknown`) and
five ATR values — **if that test ever fails, the page is advertising a trade
the bot would not place.**

⚠️ **THE LIVE TRADE DOES NOT EXIT AT 2R, SO THE ODDS ARE A YARDSTICK.**
`profit_monitor.py` trails (arms +2.0×ATR, gives back 1.5×ATR), runs a profit
ladder on S1/S2 but **not** S3, and has a −8% crash rule. None of that is a
fixed target. "Target first 18%" is **not** "this makes 2R 18% of the time" —
the trail books most winners well below 2R, and the ladder is precisely why
S3's return **fell** 33.89% → 22.34% when it was switched on. The UI says
"2R yardstick" for this reason; do not shorten it to "target".

### What `timemachine.py` does

Resamples whole past bars — `(high, low, close)` as ratios to that bar's
previous close, drawn independently with replacement — and walks 4000 paths
forward 20 trading days. Faithful to the source: the **stop is checked before
the target in the same bar** (a bar touching both is a stop, the same tie-break
`backtest.py` uses), a stop scores **−1R exactly even when it gapped straight
through**, paths keep walking after they resolve, and the verdict compares
against the break-even share **1/(1+R), not 50%** — at 2R the target only has
to come first a third of the time to break even.

Changed, and stated in the module rather than hidden: daily bars and a horizon
in days (S3's median hold is 11); **no time-of-day pooling**, because a daily
bar has no 09:35/15:55 slot; the **overnight gap IS included**, which makes
this port stricter about stop risk than the source, not looser; and **no
historical re-run**, because `backtest.py` already does that properly with a
walk-forward and a both-halves split — a second, weaker version would only
invite the two to disagree.

### Three things not to lose

1. **⚠️ Most replays resolve NEITHER side.** At these ATR-scaled distances a
   20-day horizon leaves 48–65% of paths unresolved in live output (a 13.7%
   stop and a 27% target on NXPI left 65%). The resolved share is therefore a
   minority of the sample, and `avg_r` is doing much of the work.

2. **⚠️ `avg_r` is NOT the stop rate read backwards.** Unresolved paths score
   `(close − entry) / risk`, so a few survivors that drifted up carry large
   positive R. A replay with **92% stops reported `avg_r` −0.28, not −0.92**.
   Both self-tests pin this, one deterministically.

3. **⚠️ The odds are a new number, and a new number is not a ranking.** The
   whole lesson of `--sweep-rank` is that a plausible-looking score **did not
   rank** — its high-conviction names underperformed its marginal ones. `edge_pp`
   has had no such test, so sorting or filtering calls by it would repeat the
   exact mistake, with less evidence. The page does not sort by it.

**Display only. No order path reads either module.** `auto_trader.py` imports
neither, and the plan is not passed to `kelly.py`, which sizes from the trade
log. Long side only: `tradeplan.py` refuses a non-long plan, and S4 rows carry
no plan at all.

⚠️ **It says nothing about whether the setup is any good.** It takes the entry,
stop and target as given and replays price — a strategy with no edge still gets
odds out of it. Bars are drawn independently, so there is **no volatility
clustering and no trend persistence**: a real selloff is autocorrelated and
this is not, and it cannot know about an earnings date, a halt or a headline.

## 🖥 Live Calls — /api/recommendations + the Calls tab

One screen answering "what would you take right now, and on which side".
Long calls (S1/S2/S3) and short calls (S4) side by side, not behind a filter:
on a mixed tape the useful information is that **both fire at once**, and
hiding one side makes the book look one-directional when it is not. On
5 Dec 2026 the first run returned **170 longs and 66 shorts** simultaneously.

- **ONE batch download feeds all four scorers.** Calling `find_top_picks` +
  `_s2` + `_s3` separately would pull the same 463 tickers from Yahoo four
  times for one view. Full build: ~35s. Cached: ~30ms.
- **Refresh is lazy, not a loop.** The first request past `REC_TTL_SEC`
  (default 900) rebuilds under an `asyncio.Lock`; everyone else is served the
  cache. A background loop would hammer Yahoo all night for a view nobody has
  open, and the bars are daily. The lock matters: without it every poll
  arriving during a 35-second scan starts its own scan.
- Cache: `recommendations.json` on the volume. Gitignored.
- The dashboard polls every 60s, **only while the Calls page is open and the
  tab is visible**.

⚠️ **170 candidates over the threshold is a haystack, not a recommendation
list**, so the page caps each column at 12 and says how many it is hiding.
It does **not** claim those 12 are the best ones — `--sweep-rank` showed the
score does not rank, and sorting 170 names by a number that does not rank
would dress that ordering up as a priority list. The three findings most
likely to be "simplified" away are printed on the page itself, above the
results, for that reason.

The SPY 3-month benchmark is shown next to the freshness stamp. Relative
strength is measured against it, so "lagging SPY by 30pp" means something
different when SPY is itself down — as it was (-5.2%) on the day this shipped.

---

## 🚪 Exit Engine — profit_monitor.py

Polls open Alpaca positions every `PROFIT_CHECK_SEC` (default 300s) and closes
on the first rule that fires.

**Stops are ATR-scaled, not fixed percentages.** A post-mortem of 107 live
round-trips found the old fixed -3% stop was *smaller than the median daily
true range* of the stocks being traded (3.39%). Consequences measured live:
70% of all exits were stop-outs, median hold was 2.1 days on a multi-week swing
strategy, and **0 of 50 losing trades ever reached +5%** — the trailing stop had
never once armed. A stop inside one day's normal range exits on noise rather
than on the thesis failing.

| Rule | Default | Behaviour |
|------|---------|-----------|
| Stop-loss | `STOP_ATR_MULT_S1=2.5`, `STOP_ATR_MULT_S2=3.0` | Distance = multiple × ATR(14) at entry, frozen for the life of the trade |
| Stop floor / ceiling | 1.5% / 25% | `STOP_MIN_PCT` stops quiet ETFs exiting inside the spread; `STOP_MAX_PCT` caps extreme-ATR names |
| Trailing stop | arms at +2.0×ATR, trails 1.5×ATR | `TRAIL_ACTIVATE_ATR` / `TRAIL_ATR_MULT` |
| Trail floors | give-back ≥3%, arm ≥2.5% | `TRAIL_MIN_PCT` / `TRAIL_ACTIVATE_MIN_PCT` — **required**, see below |
| Profit ladder | **per strategy** — on for S1/S2, **off for S3** | Once PEAK gain hits X%, never give back below +Y% (`PROFIT_LADDER_S1/S2/S3`) |
| Hard take-profit | disabled (0) | Optional ceiling backstop (`HARD_TAKE_PROFIT_PCT`) |
| Daily crash | -8% | Single-session drop from previous close (`DAILY_CRASH_PCT`) |

**The trail floors are not optional.** Without them a 0.10%-ATR instrument
(ARB, a merger-arb ETF) arms its trail at +0.20% and exits on a 0.15%
give-back — it closed a live position on noise for +0.49%. Floors apply to the
trail for exactly the same reason `STOP_MIN_PCT` applies to the stop.

**Profit ladder** ratchets a floor upward as the trade runs: peak +10% locks in
at least +6%, peak +20% locks +15%, and the floor never falls. It must run
*alongside* the trailing stop — ladder-only (trail off) tested at **-9.35%**.

⚠️ **The ladder is not universally good — that is why it is per-strategy:**

| | without ladder | with ladder |
|---|---|---|
| S2 breakout | +13.26% | **+15.55%** (helps) |
| S3 leader dip | **+33.89%** | +22.34% (hurts) |

On S3 the ladder lifts win rate 59.4% → 68.7% while payoff collapses
0.93 → 0.58 — it books winners before they mature. This is the clearest example
in the project of why **win rate is a misleading target**: it is trivially
raised by taking profits earlier, and you pay for every point. Expectancy
(`p × avgWin − q × avgLoss`) is the number that decides profitability. The
highest-win-rate configuration ever tested here (68.0%, 4.0×ATR on S2) *lost
money*.

**Signal exit (`SIGNAL_EXIT_SMA_S*`, default 0 = off everywhere).** The first
exit here that is not a price DISTANCE from entry: leave when the close gets
back above SMA(n). It exists only because S5's source rule exits on
`close > SMA(5)` and cannot be expressed as a distance — without it S5 could
only ever be measured with somebody else's exit, and that measurement was
wrong about why it failed (see the S5 section).

⚠️ It is **off for every strategy** unless a variable is set, it is checked
**after** every loss-limiting rule so a stop, trail, ladder or crash can never
be pre-empted by it, and `_sma_close()` returns None rather than a partial
average when fewer than n bars come back. S5 has no order path at all, so the
rule is **inert in production today** — it is here so the strategy is
testable, not so it trades.

**Exits only run while the market is open.** When closed, `current_price` is the
last close, so a trail can fire on a move that already happened; the resulting
order queues instead of filling, leaving the position open so the next poll
fires again. Five-minute polling would submit close orders all weekend.
`_symbols_with_pending_sell()` is a second guard against stacking exit orders.

Set `STOP_MODE=pct` / `TRAIL_MODE=pct` to restore fixed-percentage behaviour.
The multiple is per-strategy — breakouts (S2) need more room to hold a retest
than pullbacks (S1).

Per-position state persists to `position_peaks.json` as
`{symbol: {peak, atr}}` — old bare-float files are upgraded on load. Exits are
now recorded to `trades_log.json` as `SELL` entries with realized P&L, which is
what feeds `kelly.py`. Wired into the FastAPI lifespan (`server.py`).

---

## 📐 Position Sizing — kelly.py

    f* = (b·p − q) / b        p = win rate, q = 1−p, b = avg win / avg loss

Sizing is **risk-based**, not equal-dollar: position size is set so the loss
*at the stop* equals a fixed share of equity. This is what makes ATR stops
coherent — a wide-stop volatile name automatically gets a small position.

    qty = (equity × risk_pct / 100) / (entry − stop)

- `KELLY_FRACTION=0.25` — Quarter Kelly. Full Kelly assumes `p` and `b` are
  exact; they never are.
- **Negative f\* returns 0 risk** — stand aside, do not size down.
- Below `KELLY_MIN_SAMPLE=30` closed trades, falls back to
  `KELLY_FALLBACK_RISK_PCT=0.5`.
- Reads **only** the trade log, never the full Alpaca fill history — older
  round-trips were taken under the broken 3% stop and describe a different
  P&L distribution entirely.
- `MAX_POSITION_PCT=10` caps any single position; `PER_TRADE_MAX_USD` is a
  further hard cap and **will override risk sizing if set too low** (the server
  logs a warning whenever it binds).

---

## 🧪 Backtester — backtest.py

Two phases, because entry signals don't depend on exit rules:

1. `build_signals()` — walks the calendar scoring every ticker with the **same**
   functions the live bot uses, on history slices ending that day. Cached to
   `backtest_reports/`.
2. `simulate()` — replays cached signals through a portfolio under one exit
   config. Cheap, so parameter sweeps take seconds.

No lookahead: signals from bars up to day *i* fill at day *i+1*'s **open**.
Stops check the day's Low, trailing peaks use the High, and a stop wins ties.

```bash
python3 backtest.py --strategy s2 --years 3 --sweep-atr     # compare stop rules
python3 backtest.py --strategy s2 --years 3 --robustness    # first vs second half
```

### ⚠️ Backtest findings (3y, 472 tickers, Aug 2023 – Aug 2026)

**Control: SPY buy & hold returned +78.82% (CAGR +21.38%, maxDD 18.76%).**

| Stop rule | S1 | S2 |
|-----------|----|----|
| 3% fixed (the old live config) | **-32.10%** | +5.86% |
| 8% fixed | +10.51% | +39.46% |
| 2.5× ATR | +6.38% | +7.54% |
| 3.0× ATR | +0.72% | +13.92% |

Two conclusions that must not be lost:

1. **Wider stops are a large, robust improvement** — the direction holds across
   both strategies, both universes, fixed and ATR. This is the trustworthy part.
2. **No configuration beat holding the index, and the edge is not stable.** The
   `--robustness` split shows *every* stop setting profitable in the first half
   and negative in the second — while SPY rose +37% then +30%. S2's headline
   +39% came almost entirely from the first 18 months. The ATR work makes the
   machinery sound; it does **not** establish that either strategy has an edge.

---

## 📏 Risk-Adjusted Measurement — backtest.py `risk_stats()`

Total return cannot separate skill from index exposure. Every conclusion in
this file before 16 Aug 2026 was drawn without measuring that, and the file
even carried a comment at `simulate()` saying *"the improvement is just beta"*
with no code anywhere that computed beta.

`python3 backtest.py --strategy s3 --years 3 --stop-atr 3.0` now also prints:

```
CAGR         +13.48%   vs SPY +21.38%
Volatility    13.43%   vs SPY 15.36%
Beta          0.496    correlation 0.567
ALPHA         +1.39%
Sharpe         0.72    vs SPY 1.08     Sortino 1.03
Info ratio    -0.52
Exposure       99.9%   of days holding anything
```

**S3 has genuinely positive alpha (+1.39%) at half the index's beta.** That is
the first evidence in this project of anything other than levered beta — the
strategy earns slightly more than its market exposure alone would.

**And it is still worse than buy & hold.** Sharpe 0.72 against the index's
1.08: more risk paid per unit of return. Both facts are true at once, and the
alpha alone would have been read as a win. `format_risk()` therefore states the
verdict rather than leaving it to the reader.

Two things this killed immediately:

- **"S3 is under-deployed, just size it up."** Exposure is **99.9%** — it holds
  something on essentially every trading day. There is no idle capital to lever.
- **The default backtest config was testing a stop nobody chose.** `ExitConfig()`
  defaults to 2.0×ATR while the docs and live both use 2.5–3.0. At 2.0× the
  same strategy scores **alpha −10.68%**, and a bare `--strategy s3` was
  reporting that as the result. Hence `--stop-atr`.

⚠️ `risk_free_pct` defaults to **4%** (roughly T-bills over this window).
Passing 0, the common shortcut, inflates every Sharpe and would have made this
comparison look far closer than it is.

### ⚠️ `--sweep-rank`: the score does not rank

`python3 backtest.py --strategy s3 --years 3 --stop-atr 3.0 --sweep-rank`

```
 score bar  max pos  trades     CAGR   beta    ALPHA  Sharpe   maxDD
        60        4     177   +3.46%   0.27   -4.60%   -0.03  11.86%
        60        8     352  +13.48%   0.50   +1.39%    0.72  17.81%
        60       15     517  +17.27%   0.61   +3.20%    0.85  18.40%
        70       15     485  +15.80%   0.56   +2.55%    0.79  17.51%
        80        8     285   +4.63%   0.40   -5.22%    0.11  18.68%
        80       15     330   +5.54%   0.42   -4.65%    0.18  15.48%
```

Two monotone trends across all nine cells:

1. **Raising the score bar makes things WORSE.** At 15 positions, alpha falls
   +3.20% → +2.55% → −4.65% as the bar goes 60 → 70 → 80. **The scoring model
   does not rank: its high-conviction names underperform its marginal ones.**
   Everything built on "score ≥ 75 = high conviction" — the CONFIDENT BUY
   alerts, `MIN_SIGNAL_SCORE`, the notification threshold — rests on an ordering
   that this test does not support.
2. **Diversification helps, a lot.** 4 → 8 → 15 positions improves alpha at
   every threshold (−4.60 → +1.39 → +3.20 at bar 60). Beta rises too (0.27 →
   0.61), so part is market exposure — but alpha rising alongside it is not.

⚠️ **The live config sits in the bad corner.** `MIN_SIGNAL_SCORE=70` plus
per-strategy weekly limits of 1–3 trades produce a small, high-bar book: the
regime this grid scores worst. Do not change live settings off one 3-year
window on one strategy — run `--robustness` on the winning cell first — but the
direction is consistent enough that the current defaults should not be treated
as validated.

**No cell beats buy & hold.** Best Sharpe here is 0.85 against SPY's 1.08.

### The winning cell did NOT survive the split

`--robustness --max-positions 15` on S3 (now reports alpha/Sharpe per half):

```
  3.0x ATR   full  beta 0.61  alpha  +3.20%  Sharpe 0.85  (SPY 1.08)
             1st   beta 0.79  alpha  +5.52%  Sharpe 1.35  (SPY 1.45)
             2nd   beta 0.52  alpha  -0.31%  Sharpe 0.45  (SPY 0.85)

  3% fixed   full  beta 0.39  alpha  +4.73%  Sharpe 0.74  (SPY 1.08)
             1st   beta 0.47  alpha  -0.05%  Sharpe 0.69  (SPY 1.45)
             2nd   beta 0.35  alpha  +9.73%  Sharpe 0.84  (SPY 0.85)
```

**S3's +3.20% alpha is a first-half artefact** — +5.52% then −0.31%. The
headline came from the good half, exactly as every stop setting did before it.

**And the 3% fixed stop — the one this file calls catastrophic — is the only
config with positive SECOND-half alpha (+9.73%), at the lowest beta (0.35).**
That does not overturn the wide-stop finding, which was measured on S1/S2 at 8
positions; it does mean *"wider stops are a large, robust improvement"* is not
established at 15 positions on S3, and the word **robust** was too strong.

The honest synthesis: **two configurations, opposite halves, neither consistent.**
One works in the first half, the other in the second, and SPY's own Sharpe fell
1.45 → 0.85 across them — the regime changed and the strategies did not survive
the change. That is the signature of no persistent edge, not of a setting that
needs tuning.

⚠️ **Do not retune live off this.** The reason to run the split is to stop
exactly that.

---

## 🔭 Scanner — scanner.py
**Strategy-driven, not brute-force.** The scanner screens a single curated,
liquid **quality universe** (`FALLBACK_UNIVERSE`, **463** scanned) and only
surfaces stocks that pass our strategy — those
in a **confirmed uptrend**. It does NOT scan the entire Alpaca universe
(thousands of illiquid names the strategy would never trade); a big scan is
unnecessary when only uptrend pullbacks are ever bought.

- `find_top_picks(n)` — auto-trader path. Batch-scores the curated universe,
  keeps only `uptrend == true AND score >= 60`, returns the top `n`.
- `/api/scan/stream` (browser Live Signals) — screens the **same** curated
  universe and streams **only confirmed-uptrend candidates** (emits a lightweight
  `progress` tick per 25 tickers so the bar advances; non-uptrend names are
  scored but never emitted).
- Both compute the SPY relative-strength benchmark once per scan.

**TEST_UNIVERSE** (used when `force=true`): AAPL, NVDA, MSFT, GOOGL, META

**Performance:** curated universe scans in a few seconds (batched yfinance,
`CHUNK_SIZE=250`). `get_universe()` (full Alpaca list) still exists but is no
longer used for scanning — kept only for reference.

**Note:** All tickers are US-listed and directly executable on Alpaca.

### Universe composition (472 curated, 463 scanned)
- ~395 large/mid-cap quality names + sector ETFs (the original list)
- **+77 high-beta / momentum names** — crypto miners (HIVE, MARA, RIOT, CLSK,
  CIFR, WULF, IREN, CORZ, BTDR, MSTR), AI/quantum (BBAI, IONQ, RGTI, QBTS,
  SOUN, TEM, NBIS, CRWV), space/eVTOL (RKLB, ASTS, LUNR, ACHR, JOBY), nuclear
  (OKLO, SMR, VST), semis (SMCI, ARM, ALAB, CRDO), plus top-100 gaps (INTU,
  TMO, DHR, PGR, TJX, UNP, CB, ANET, APH).
- Every addition was verified `tradable` **and** `fractionable` on Alpaca.

⚠️ These run a median daily ATR of ~6.5% vs ~4.7% for the original list, and 53
of the 77 exceed 5%. They are only viable with ATR-scaled stops and risk-based
sizing. In backtest the expansion **helped** under a 2.5×ATR stop (+6.38% vs
-0.04%) and **hurt** under the old 3% stop (-32.10% vs -22.19%). Do not revert
to fixed-percentage stops while these are in the universe.

### ⚠️ Quarantine — 9 names Yahoo will not serve (7 Dec 2026)

`scanner.QUARANTINED` holds tickers that cannot be scored, and
`FALLBACK_UNIVERSE` is the curated list **minus** that dict: 472 curated, 463
scanned. Checked across two yfinance code paths and two periods — each
returned 0–2 daily bars where AAPL returned 251 (1y) and 501 (2y).

    BK    0 bars        EQR   1 bar, last 2026-08-17    ROKU  2 bars, last 2026-11-09
    CTRA  0 bars        AVB   2 bars, last 2026-10-05   TECH  2 bars, last 2026-12-01
    EA    1 bar,        WBD   1 bar, last 2026-10-05    AES   2 bars, last 2026-12-04
          last 2026-08-04

**Quarantined, not deleted, because WHY was never established.** The last bars
fall on different dates, which looks like per-name corporate actions rather
than one Yahoo outage — but several of these are large and liquid, and Yahoo
dropping a symbol is not the same as the company being gone. A cross-check
against Stooq was attempted and returned a bot-check page for every symbol,
AAPL included, so it settled nothing. Restoring one is deleting a line.

Before this they were skipped **in silence** — every scorer discards an empty
DataFrame — so the universe advertised 472 and scored 463 with nothing to show
for the gap. Nothing was broken; nothing was visible either.

⚠️ The backtest records elsewhere in this file say *472 tickers* and must stay
that way: they record what was actually run, in Aug 2023 – Aug 2026, when
those names still had data.

**Ticker names:** `get_ticker_name()` bulk-loads symbol → company name from
Alpaca `/v2/assets` (cached). It previously read `_universe_names`, which was
only populated as a side effect of `get_universe()` — no longer called — so
every ticker outside the hand-written `TICKER_NAMES` dict rendered as a bare
symbol.

---

## 🎨 Dashboard — RaanuTradingBot.html
Single-file HTML dashboard. No build step required.

### ⚠️ SIGNALS ONLY — three tabs, and no way to trade from the UI (7 Dec 2026)

The dashboard was seven tabs, most of them about money rather than signals.
It is now **three**, and the user's instruction was explicit: *"this tool
should be only provide signals not buying and selling"*.

| Tab | What it holds |
|---|---|
| **Calls** | the product — S1/S2/S3 long, S4 short, S5, setups, each with its plan and replayed odds |
| **Record** | pick outcomes vs SPY, cached picks, and the scoring / backtest / exit reference |
| **Activity** | alerts (48h), device diagnostic, session log |

**Removed from the UI:** the Dashboard (account value, booked P&L, positions),
the Orders page, the Execute buttons, and the engine start/stop pill. Also the
mobile day's-P&L bar and the per-strategy *budget* table (per-trade cap and
weekly order limits describe how much money the bot may commit — not a
signal).

**Why the live scanner went too.** It was the real redundancy: it screened the
**same curated universe with the same engines** as Calls, just streaming
rather than cached, and it was where the per-row Execute button lived.

⚠️ **The BACKEND IS UNCHANGED and this was deliberate.** `auto_trader.py`,
`profit_monitor.py` and the order endpoints all still exist and still work;
the auto-trader remains DISABLED, as it has always been by default. Nothing
was deleted, for three reasons: it is reversible by re-adding nav entries,
`tradeplan.py` imports its stop rule from `profit_monitor.py`, and
`backtest.py`'s exit configs are the same machinery. **Removing the UI is not
the same as disabling trading** — if the bot is ever enabled it will trade
with no screen showing it, which is why `/api/auto/status` is still read and
surfaced on the Record page's engine panel.

⚠️ **The Android app lost its sell in the same change** (7 Dec 2026). A
long-press on a position opened a trade-PIN modal and called
`/api/orders/sell`; that gesture, the modal and `tradeAction()` in
`mobile/src/api.ts` are gone. `tradeAction()` was the **only** caller, so
`X-Trade-Token` is now absent from the app entirely — a borrowed phone cannot
sell even if the thief knows the PIN, which is stronger than the old "never
stored" promise. The phone was the screen most likely to be open, so leaving
the sell there would have meant the signals-only rule held everywhere except
where it mattered.

`post()` stays in `api.ts`: push registration and its self-test are POSTs the
server deliberately exempts (`_READ_TOKEN_POSTS` in `server.py`), because
gating *"is push working?"* behind the trade PIN made it unanswerable without
placing a trade. Those are the only non-GETs the app still sends.

⚠️ **This is not shipped.** The web change deployed with `./deploy-oracle.sh`;
the app needs a separate `./deploy-mobile.sh` to the Play internal track, and
until that runs, installed phones keep the sell button.

### 📱 The app is three tabs too — 8 Dec 2026

Removing the sell left the app still wearing the shape the web app had
abandoned: six screens (Dashboard, Orders, Signals, Strategy, Alerts, Logs)
and **no Calls screen at all** — the phone could not show S4, S5, the daily
setups, the trade plans or the replayed odds, which is the entire product.
It now mirrors the web's three.

| Tab | What it holds | Replaces |
|---|---|---|
| **Calls** | S1/S2/S3 long, S4 short, S5, setups, each with plan + odds | *nothing — this did not exist* |
| **Record** | outcomes vs SPY, cached picks, scoring / backtest / exit reference, engine panel | Signals + Strategy |
| **Activity** | alerts (48h), notifications, engine events, device | Alerts + Logs |

**Dashboard and Orders are gone, not moved.** The account panel (invested,
current, free cash, open positions) and the closed-P&L / order-history tree
are ledgers, not signals — exactly what the web dropped. `load()` is **six**
endpoints, not nine: `/api/account/cash`, `/api/portfolio` and
`/api/history/orders` went with them, and `api.cash/portfolio/orders` are
gone from `src/api.ts`. The endpoints still exist server-side; the client has
stopped reading the account.

⚠️ **Calls owns its own loader, and that is not an inconsistency.** Every
other screen reads App.tsx's shared 30-second cycle. `/api/recommendations`
is a whole-universe scan behind a 900s server cache, so putting it on that
cycle would rescan for a screen nobody has open. It refreshes on focus, on
pull, and every 60s **while focused** — `useFocusEffect`'s cleanup stops the
timer, which is the app's equivalent of the web page's visibility check. Its
`get()` timeout is **90s**, not the 20s default: a cold curated-472 build
takes ~35s and aborting at 20s showed an empty screen while the scan it had
already paid for finished on the server.

⚠️ **Three rules carried over from the web, which are findings and not
styling:**

1. **The warning block is on the screen, above the results.** `WarnBox` in
   `ui.tsx` keeps the headline — *no strategy here has beaten SPY
   buy-and-hold in any test* — **outside** the collapse, so it survives a
   reader folding the bullets away. `defaultOpen` is true. This mirrors
   `<details open>`; do not change either.
2. **`SetupRow` renders no number.** A screen says a pattern is present, not
   that a trade is worth taking, and `--sweep-rank` showed this project's own
   score does not rank. Do not add one.
3. **Nothing sorts or filters by `edge_pp`.** The replayed odds have never
   been tested as a ranking, and the whole lesson of `--sweep-rank` is that a
   plausible-looking score failed to rank. The screen takes the server's
   score order and caps each section at 12.

Also fixed while porting, both one-liners in `RaanuTradingBot.html`:
`--warn` was **used six times and never defined**, so every declaration
naming it was invalid and dropped — the warning box had no amber edge and the
UNVALIDATED chips no colour; and the engine panel read `min_signal_score`
where `/api/auto/status` reports **`min_score`**, so that row had always
printed an em dash.

⚠️ **Verified against the live API, not just typechecked.** `npx tsc
--noEmit` passes, and all three tabs were rendered at 375×812 through
`expo start --web` against `https://raanu.duckdns.org` — 35 longs over 60
(top 12 shown), 20 shorts each carrying NO ORDER PATH and no plan, 8 setups
with no score, the live exit config (ladder on/on/**off** for S3) and
`auto-trade off · PAPER · /data`. **Still not shipped:** that needs
`./deploy-mobile.sh` to the Play internal track.

⚠️ `load()` now fetches **five** endpoints, not eight. `/api/account/cash`,
`/api/portfolio` and `/api/history/orders` were dropped: nothing paints a
balance, a position or an order, and on an account with stale broker keys
they produced a steady stream of 502s in the console for data nobody could
see.

⚠️ **The warning block above the calls is `<details open>`, not `<details>`.**
Those findings are required to be on the page above the results. The
`open` attribute is what keeps them there; the collapse exists only so a
repeat reader on a 375px phone is not scrolling two screens past them, and
the single most important fact — *no strategy here has beaten SPY
buy-and-hold* — stays in the always-visible summary even when collapsed.
**Do not remove `open`, and do not move the findings off the page.**

### Removed Sections (intentionally)
- Indicators tab (single-symbol deep analysis) — removed as unused
- Manual Trade tab — removed as unused
- Dashboard / Orders / Live Signals scanner — removed 7 Dec 2026, see above

### Design System
- **Background:** `#0d0f12` (darkest) → `#1a1e26` (cards)
- **Accent:** `#00c896` (teal-green)
- **Green:** `#22c55e` | **Red:** `#f43f5e` | **Warn:** `#f59e0b`
- **Fonts:** Inter (UI) + IBM Plex Mono (data/labels)

---

## 🔑 Environment Variables — .env
```
# Alpaca paper trading
ALPACA_API_KEY=<your-alpaca-key-id>
ALPACA_SECRET_KEY=<secret>
ALPACA_MODE=paper

# Twilio WhatsApp alerts
TWILIO_ACCOUNT_SID=<your-twilio-account-sid>
TWILIO_AUTH_TOKEN=<secret>
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
USER_WHATSAPP=whatsapp:+919176911755

# API auth — see the API Authentication section. Two secrets, not one:
# a phone is the most losable device here, so what it carries must not
# be able to move money. The gate is SKIPPED entirely if API_READ_TOKEN
# is unset, logging a warning per request — a deploy must not lock the
# owner out before the variable exists, but must not go quiet either.
API_READ_TOKEN=<memorable passphrase — every /api/** request>
TRADE_PIN=<additionally required for every non-GET /api/**>
ALLOWED_ORIGINS=<comma-separated; never "*" once tokens are in play>

# Notifications
TELEGRAM_BOT_TOKEN=<secret>
TELEGRAM_CHAT_ID_S1=<per-strategy chats>
VAPID_PUBLIC_KEY=<web push>
VAPID_PRIVATE_KEY=<secret>
FCM_SERVICE_ACCOUNT_JSON=<base64 of the service-account JSON, ONE line>
PUSH_SCANS=1                # 0 disables the daily scan digest on push

# Persistence — REQUIRED in the container. Without it every module falls back
# to /tmp, which goes with the container on redeploy, taking the trade log.
# The Dockerfile sets this too; compose mounts the raanu_data volume here.
DATA_DIR=/data

# Trading parameters
# Trade budget — PER STRATEGY (capital and attempts follow conviction).
# S3 is the only strategy profitable in both halves of the backtest, so it gets
# the most of both; S2 is throttled to token size purely to keep its live
# sample growing. Blank/absent falls back to the global value below.
WEEKLY_TRADE_LIMIT=2        # global fallback for untagged paths
WEEKLY_TRADE_LIMIT_S1=2
WEEKLY_TRADE_LIMIT_S2=1
WEEKLY_TRADE_LIMIT_S3=3
PER_TRADE_MAX_USD=2500      # hard cap; overrides Kelly risk sizing when it binds
PER_TRADE_MAX_USD_S1=1000
PER_TRADE_MAX_USD_S2=100
PER_TRADE_MAX_USD_S3=5000
CASH_RESERVE_PCT=30         # keep 30% of EQUITY liquid; see below
# Per-strategy slice of the deployable budget. Without these, whichever
# strategy ran first could spend the whole account — and once did.
CASH_SHARE_S1=30
CASH_SHARE_S2=20
CASH_SHARE_S3=50            # highest conviction; the loop also runs s3 first
MIN_SIGNAL_SCORE=60
PROFIT_CHECK_SEC=300

# Exit rules — ATR-scaled (see Exit Engine section)
STOP_MODE=atr               # atr | pct
STOP_ATR_MULT_S1=2.5        # S1 pullbacks
STOP_ATR_MULT_S2=3.0        # S2 breakouts need more room
STOP_ATR_MULT=2.5           # fallback for untagged positions
STOP_MIN_PCT=1.5            # floor — quiet ETFs would stop inside the spread
STOP_MAX_PCT=25.0           # ceiling for extreme-ATR names
STOP_LOSS_PCT=3.0           # only used when STOP_MODE=pct
TRAIL_MODE=atr              # atr | pct | off
TRAIL_ACTIVATE_ATR=2.0      # arm the trail once up this many ATR
TRAIL_ATR_MULT=1.5          # exit on giving back this many ATR from peak
TRAIL_ACTIVATE_PCT=5.0      # used when TRAIL_MODE=pct
TRAIL_PCT=2.5               # used when TRAIL_MODE=pct
HARD_TAKE_PROFIT_PCT=0      # Optional hard TP ceiling; 0 = disabled (let the trail ride)
TAKE_PROFIT_PCT=5.0         # Legacy — now only the fallback for TRAIL_ACTIVATE_PCT
DAILY_CRASH_PCT=8.0         # exit on a single-session drop this large
SIGNAL_EXIT_SMA=0           # signal exit: leave when close > SMA(n). 0 = off
SIGNAL_EXIT_SMA_S1=0        # off for every strategy that has an order path;
SIGNAL_EXIT_SMA_S2=0        #   S1/S2/S3 earned their ATR exits and keep them
SIGNAL_EXIT_SMA_S3=0
SIGNAL_EXIT_SMA_S5=0        # S5's designed exit is 5; it has no order path

# Position sizing (kelly.py)
KELLY_FRACTION=0.25         # Quarter Kelly
KELLY_MIN_SAMPLE=30         # below this, use the fallback risk
KELLY_FALLBACK_RISK_PCT=0.5 # % of equity risked while the sample is thin
KELLY_MAX_RISK_PCT=2.0      # hard ceiling on per-trade risk
MAX_POSITION_PCT=10.0       # cap any single position at this % of equity
ALPACA_DATA_FEED=iex        # iex | sip
```

---

## 💵 Cash Reserve — CASH_RESERVE_PCT

On the first slot that could actually execute (13 Aug 2026, 09:35 ET) the bot
deployed **$99,414 of a $99,414 account and left $0.01**. Every gate passed —
per-trade cap, weekly limit, Kelly sizing — because **none of them limits the
total committed at once**. Consequences: no capacity for the 11:00 slot, none
for a better signal the next day, and the whole account in whichever strategies
happened to fire first that morning (13 buys: S1 x8, S2 x5, S3 x0 — i.e. all of
it in the two strategies that fail the second-half backtest, none in the one
that survives it).

`CASH_RESERVE_PCT` (default 30) is measured against **equity, not free cash**,
so it means "keep this share of the account liquid" rather than a share of
whatever happens to be left. When the account is already over-deployed it simply
yields nothing to spend — **it never forces a sale** to rebuild the buffer.

    reserve    = equity * CASH_RESERVE_PCT / 100
    deployable = max(0, free_cash - reserve)

Orders size against `deployable` and draw it down as they go; the slot stops
when it falls below $1. Do not size against raw `free_cash` again.

---

## 🍰 Per-Strategy Cash Share — CASH_SHARE_S1/S2/S3

The scheduled slot used to run `for strat in ("s1","s2","s3")` against a single
pot of cash, so **whichever ran first could spend everything**. On 13 Aug 2026
S1 and S2 consumed the entire account at 09:35 ET and S3 — holding candidates
scoring **90, 84 and 73** — arrived at $0.01 and bought nothing.

Execution order was silently deciding capital allocation, and it decided against
the one strategy profitable in both halves of the backtest. That is the exact
opposite of what this file says the design intends.

Each strategy now receives a slice of the deployable budget:

    deployable = max(0, free_cash - equity * CASH_RESERVE_PCT/100)
    budget(s)  = deployable * CASH_SHARE_S{n} / 100

Defaults follow conviction: **S3 50%, S1 30%, S2 20%**. The loop also runs
**s3 first**, so any rounding edge falls its way rather than against it.

⚠️ Do not go back to a single shared pot. Per-trade caps and weekly limits bound
one order and one count; neither bounds what a strategy can take from the whole.

---

## 📈 Pick Outcome Tracking — picks_log.py

Records every pick the scheduled scans produce and fills in what each name did
1, 5 and 20 trading days later. Answers the question the Signals tab raises but
cannot settle: **does a score of 90 mean anything?**

**Deliberately separate from `trades_log.json`.** That records what was BOUGHT;
most picks never are — the weekly limit, the cash share or an existing holding
stops them. Judging the scoring engines by the trade log only ever measures the
subset that survived the gates, which is a different question.

Two rules carried from the backtester:

* **A baseline is stored alongside.** "+2% in five days" is unreadable if SPY did
  +2.5%. Every pick keeps SPY's return over the identical window, and the UI
  shows the difference in percentage points.
* **Returns are measured from the pick day's close and NEVER revised.** That is
  when the signal was known; anything earlier is lookahead. Verified: re-running
  the fill leaves existing values untouched.

Scores are bucketed (60-69, 70-79, 80-89, 90+) because the useful question is
monotonicity — do higher scores earn higher returns — not what one pick did.

* Recording hooks `_save_picks*`, idempotent per (date, strategy) so the two
  daily slots cannot double-count the same signal.
* Backfill runs after the 03:30 ET pre-market scan, in a thread.
* `GET /api/picks/outcomes`, `POST /api/picks/backfill`; state in
  `picks_log.json` on the volume.
* `summary()["verdict"]` refuses to draw conclusions below ~30 matured picks.

Nothing here touches the trading path — every hook is wrapped so a research
logger can never break a scan.

---

## 🔐 API Authentication — server.py

Before this the deployed API was **completely open**: `curl .../api/account/cash`
with no credentials returned the live balance, and `/api/orders/buy`,
`/api/orders/sell` and `/api/auto/start` took no auth at all. CORS was
`allow_origins=["*"]`. The only protection was that nobody knew the URL.

**Two tokens, not one.** A phone is the most losable device in this system, so
the token it carries must not be able to move money.

| Token | Header | Covers |
|-------|--------|--------|
| `API_READ_TOKEN` | `Authorization: Bearer …` | every `/api/**` request |
| `TRADE_PIN` | `X-Trade-Token: …` | **additionally** every non-GET `/api/**` |

- Non-GET is denied **by method, not by a path list** — a new POST route is
  protected the day it is written, not the day someone remembers to add it.
- `GET /` (the HTML shell) stays public; it holds no data.
- `/webhook/whatsapp` is outside `/api/` so Twilio can still reach it.
- `/api/scan/stream` also accepts `?token=` because **EventSource cannot set
  headers**. That is the only place a token rides in a URL, and it is why the
  read token can never authorise an order — it will appear in access logs.
- **The gate is skipped entirely when `API_READ_TOKEN` is unset**, logging a
  warning on every request. A deploy must not lock the owner out before the
  variable exists, but "temporarily open" must not go quiet either.
- `ALLOWED_ORIGINS` replaces `"*"`. With tokens in play, a wildcard origin lets
  any page the user visits read their account.

Dashboard: `j()` attaches the read token to every read so a 401 always surfaces
as the token prompt rather than empty panels; `action()` prompts for the trade
PIN per action and **never stores it**. The gate runs before the first data
request, so account figures never render behind a login prompt.

⚠️ **`POST /api/auto/stop` really does stop the live bot.** A verification call
during this work disabled production and had to be re-enabled — test against
localhost, or use a GET, unless you mean it.

---

## 🔔 Notifications — notifier.py + push.py

Three channels, deliberately. `push._fanout()` sends every event to **both**
push transports; Telegram is separate and carries more.

| | Telegram | Web push (desktop) | Native app (phone) |
|---|---|---|---|
| BUY / EXIT / ERROR | ✅ | ✅ | ✅ |
| Daily scan digest | ✅ | ✅ | ✅ |
| Quiet days ("no signals") | ✅ | ❌ | ❌ |

**Web is for the desktop browser, the app is for the phone — one channel per
device.** Subscribing both on the same handset means two notifications per
event, and tapping either opens the TWA rather than the native app, because a
web push belongs to the service worker that registered it. This was hit live;
the comment on the bell handler in the dashboard says so.

**Scan digests are ONE notification, never one per strategy, and empty scans
send nothing.** A channel that fires on everything gets dismissed by reflex,
and then the stop-out gets dismissed with it. `PUSH_SCANS=0` disables them.

### FCM setup (native)
- Firebase project **`raanubot`**, package **`app.raanu.mobile`**, sender
  **141291543634**. `google-services.json` must match the package or token
  retrieval fails.
- **`FCM_SERVICE_ACCOUNT_JSON` should be base64, on one line.** The
  service-account `private_key` is a multi-line PEM; pasting it raw into a
  dashboard variable box mangles the newlines. This actually happened — the
  variable held *only the PEM*, 1733 chars starting with `-`, so push was dead
  for days while looking configured. `_fcm_info()` accepts both forms now.
- Generate: `base64 -i ~/.secrets/raanubot-firebase-adminsdk-*.json | tr -d '\n'`
- **Installed on the box 7 Dec 2026.** `/api/push/status` reports
  `credentials_valid: true` for `raanubot` — i.e. the key actually mints a
  token, not merely that the variable is set. Pipe it over stdin rather than
  putting it on a command line, and recreate the container afterwards
  (`docker compose up -d --force-recreate raanu`): `env_file` is read when
  the container is created, so a plain restart can keep the old value.

### iPhone — the code is ready, Apple is the blocker
The React Native app is cross-platform and the UI is iOS-clean (the one
Android-only assumption, `fontFamily: 'monospace'`, now resolves to `Menlo`).
No `ios/` project has ever been generated, and there is little point until this
is settled:

- **APNs auth keys are only issued to paid Apple Developer Program members**
  ($99/**year**, recurring). FCM cannot deliver to an APNs token, so iOS push
  is gated behind that fee no matter how the app is built.
- `send_native()` now **skips** non-android tokens rather than firing them at
  FCM. A 404 there reads as "unregistered" and prunes the token, so an iPhone
  would silently unregister itself on its first send.
- **The free path that works today is the PWA**: Safari → Add to Home Screen.
  Full dashboard, app icon, no browser bar. Web push works from iOS 16.4+ once
  installed to the Home Screen.

Google's $25 was one-time and met the project's stated cost constraint. Apple's
$99 is annual and does not.

### `GET /api/push/status` — use this first
Reports web subs, native devices (token tails only) and whether FCM
credentials actually **mint a token**, not merely whether the variable is set.
A key from the wrong project, or with Cloud Messaging disabled, is
present-but-useless and looks identical from outside.

It exists because "push is broken" was ambiguous between *the phone never
registered* and *the server cannot deliver* — opposite fixes. It was the
second. Registration had worked since day one.

⚠️ Tokens under 100 chars are rejected at registration. A 5-char `probe` from
testing was stored permanently and failed on every send until pruned.

**A phone registers itself, and only when asked.** Nothing registers at launch:
in the app it is Logs → Notifications → **Turn on notifications**, which asks
for the Android permission, fetches the FCM device token, posts it to
`/api/push/native/register` and then fires a test. Until someone taps that,
`/api/push/status` shows `devices: []` with valid credentials — which is
working-but-unsubscribed, not broken.

---

## 🌐 Alpaca API
| Mode | Broker Base URL |
|------|----------------|
| Paper | `https://paper-api.alpaca.markets/v2` |
| Live | `https://api.alpaca.markets/v2` |

**Auth:** `APCA-API-KEY-ID` + `APCA-API-SECRET-KEY` headers  
**Data:** `https://data.alpaca.markets/v2` (IEX feed, US-only — foreign tickers return 401 and are skipped in alpaca_data.py)  
**Get API key:** alpaca.markets → Paper Trading dashboard → API Keys

---

## 📦 Python Dependencies
```
fastapi
uvicorn
httpx
python-dotenv
pydantic
numpy
pandas
yfinance
ta
twilio
python-multipart
```

Install all:
```bash
pip3 install fastapi uvicorn httpx python-dotenv pydantic numpy pandas yfinance ta twilio python-multipart
```

---

## 🚀 Deploying — see DEPLOY.md

**Server, dashboard and API: push, then deploy on the box.** Nothing watches
`main` any more — Railway did, and Railway is gone. After pushing, run
`./deploy-oracle.sh` on the box (it pulls, rebuilds the container, and reloads
Caddy). Pushing alone changes nothing that is serving.

**The Android app is one command:** `./deploy-mobile.sh` — bumps the version
code in *both* `app.json` and `build.gradle`, builds, asserts the bundle
carries the release certificate (not the debug one), and uploads to the Play
**internal** track with exactly one version code in the release.

Each of those checks exists because that exact thing went wrong by hand: a
debug-signed release, a version code that reverted on `expo prebuild`, and
three bundles stacked in one release that Play refused as "completely
shadowed".

Production release is deliberately unreachable from the script.

⚠️ **The upload is chunked, and `resumable=True` alone did not do that.**
The first real release (8 Dec 2026, versionCode 9) failed with
`timeout: The read operation timed out` **after** a clean, correctly signed
55 MB build — which reads like a broken build and was not one.
`MediaFileUpload`'s default chunk size is 100 MB, larger than the bundle, so
the "resumable" upload was a **single 55 MB PUT**: one request, nothing to
resume, and one socket timeout discarded the lot. `tools/play_upload.py` now
uploads in 4 MB chunks with per-chunk retries, sets a 300s socket timeout,
and prints progress — a silent multi-minute upload is indistinguishable from
a hung one, which is exactly how the failure looked.

⚠️ **A failed upload is not a reason to re-run `./deploy-mobile.sh`.** The
script bumps the version code on *every* run, so re-running it discards a
perfectly good bundle and burns a code. Retry the upload alone:
`python3 tools/play_upload.py <aab> <versionCode>`. The script now prints
that exact line on failure. A timed-out upload consumes nothing: the edit is
never committed, so the version code stays free — verified before retrying
vc9, which uploaded fine on the second attempt.

---

## 🗃 Git Workflow
```bash
git add .
git commit -m "describe change"
git push
```
**Branch:** main

---

## ✅ What's Working
- [x] FastAPI server on port 8000 (macOS, python3)
- [x] Alpaca paper trading connected
- [x] Dashboard at localhost:8000 (RaanuTradingBot.html)
- [x] Indicator engine (RSI, MACD, Bollinger, EMA)
- [x] Composite signal scoring (0–100, threshold 60)
- [x] Batch yfinance download (42 US tickers in ~1–3 seconds)
- [x] Auto-trader scan loop (disabled by default)
- [x] 5-gate system before every order
- [x] WhatsApp pre-trade + post-trade alerts via Twilio
- [x] Avoid re-buying already-held stocks **and stocks with a queued buy order**
- [x] ATR-scaled stops + trailing stops, per strategy
- [x] Kelly risk-based position sizing (Quarter Kelly)
- [x] Market hours gate on **both** the auto-trader and the scheduled path
- [x] Weekend skip in the scheduled trade loop
- [x] Weekly trade limit enforced on the scheduled path
- [x] Force/test mode: `scan-now?force=true` → 5-stock scan, bypass market hours
- [x] Delisted/stalled tickers auto-skipped (empty DataFrame + 8s timeout)
- [x] Live Signals Execute button (calls `/api/orders/buy` with notional)
- [x] Trade log persisted to `trades_log.json` — now records SELLs with realized P&L
- [x] Walk-forward backtester with stop-rule sweeps and a both-halves stability check
- [x] Token-gated API (read passphrase + separate trade PIN, deny-by-method)
- [x] Mobile layout, PWA, TWA, and a native React Native app (`mobile/`)
- [x] Push on three channels — Telegram, web (desktop), native app (phone)
- [x] Pick outcome tracking with a SPY baseline (`picks_log.py`)
- [x] Per-strategy cash shares, so execution order no longer decides allocation
- [x] Strategy stamped into `client_order_id` — attribution survives a log wipe
- [x] S4 breakdown-short engine + Live Calls tab (buy + short, display only)
- [x] S5 RSI(2) snapback engine — tested, **failed the split**, display only
- [x] A broker auth failure returns 502, not 401 — see the gotcha below
- [x] Trade plans + replayed odds on every buy call (`tradeplan.py`,
      `timemachine.py`) — stop imported from the exit engine, display only

## 🔲 Pending / Next Steps
- [ ] **Beat the benchmark.** S3 is the first strategy to survive the
      first/second-half split, but still returns +42% against SPY's +79%.
      No strategy has yet beaten buy & hold in any test.
- [ ] Dashboard has no S3 tab — Live Signals and the strategy filter still
      only know about S1/S2. `/api/strategy/compare` also only reports s1/s2.
- [ ] `PER_TRADE_MAX_USD=2500` still binds on every candidate, so per-trade risk
      is compressed but not equalised — needs ~$10k for `MAX_POSITION_PCT` to
      become the real limit
- [x] **Released to the Play internal track — 8 Dec 2026, versionCode 9.**
      The three-tab signals-only app is on testers' phones. The internal
      track reports exactly one version code, and production has no release.
- [x] **Sell removed from the native app too — 7 Dec 2026.** The pending item
      here used to be *"add a sell button to the web dashboard; the native app
      has one"*. It was resolved in the opposite direction: both are
      signals-only now, and the app has no trade-PIN path left. Shipping it
      needs a `./deploy-mobile.sh` release.
- [x] **The native app is three signals-only tabs — 8 Dec 2026.** Calls,
      Record and Activity, matching the web. Built and verified against the
      live API; not yet released to the Play internal track.
- [ ] `notifier.py` still writes *"Score ≥ 75 = high conviction. Review and
      act."* into every CONFIDENT BUY alert. `--sweep-rank` found the opposite
      — raising the bar 60 → 70 → 80 took alpha +3.20% → +2.55% → **−4.65%**.
      Both screens now print that finding while the push notification
      contradicts it, and the notification is the one read first.
- [ ] News sentiment scoring (currently no real data source)
- [x] **Play Store: internal testing only — decided 16 Aug 2026.** Not a
      staging step toward production; this is the end state.

      The app is a monitor for one Alpaca account behind a passphrase, so a
      public download is a lock screen nobody can pass. "Public" would need a
      signals-only mode that does not exist. Internal testing gives the two
      things actually wanted — the app on two phones, and Play auto-updates
      instead of sideloading — and gives up only store search, which two
      known users do not need.

      Reopening this means clearing three gates, in this order:
      1. Build the signals-only public mode (does not exist).
      2. Settle whether a public app recommending stocks is regulated as
         investment advice — it is, in most jurisdictions including India.
      3. Google's own gate: Personal accounts created after Nov 2023 need
         12 testers × 14 continuous days of closed testing before production.

      Gate 2 is the one to answer first; the other two are work, not risk.

---

## 💾 Persistent State — datadir.py

`trades_log.json`, `position_peaks.json` and the picks caches must survive a
restart. Three things break silently if they don't:

- **strategy attribution** — round-trips are tagged from the ticker's BUY entry,
  so an empty log reports every closed trade as `s1`
- **`WEEKLY_TRADE_LIMIT`** — a wiped log re-arms the bot to trade again
- **`kelly.py` `MIN_SAMPLE`** — the 30-trade gate never graduates off the
  fallback risk if the sample keeps resetting

Resolution order: `$DATA_DIR` → project dir (local dev, detected by `.env`) →
`/tmp` with a warning. **In the container a named docker volume (`raanu_data`)
is mounted at `/data`, with `DATA_DIR=/data`.** Before this, all three modules
independently fell back to `/tmp` — which on the then-host, Railway, was wiped
on every redeploy, and which a container discards just the same.

Check it with `GET /api/health` → `state.data_dir` / `state.persistent`.
If `data_dir` reads `/tmp`, the write test failed and state is ephemeral.

---

## 🏷 Strategy Attribution — the broker is the record

Every BUY stamps its strategy into Alpaca's **`client_order_id`**:

    raanu-s3-NVDA-20260816T143022123

Alpaca keeps that for the life of the order, so **the broker is the durable
record and `trades_log.json` is a cache**. Before this, the tag lived only in
the log — so when the log was still on `/tmp` and Railway wiped it, the answer
to "which strategy bought this?" was destroyed permanently. **BAC, OKTA and
ROKU are still unattributable for exactly that reason and cannot be
recovered**; Alpaca recorded the order, never the reason for it.

⚠️ **Unattributable means `"unknown"`, never `"s1"`.** `strategy_for()` used to
return `"s1"` for positions with no BUY on record — a guess presented as a
fact. The dashboard showed UNTAGGED for the same position while the exit engine
treated it as S1, and `_record_exit()` then **wrote `"s1"` into the log on
close**, so an unattributable trade's P&L permanently joined S1's track
record — which is what `kelly.py` sizes every future position from. The guess
did not stay cosmetic.

`"unknown"` is safe because no `stop_atr_mult_unknown` or
`profit_ladder_unknown` key exists, so both fall through to the shared
defaults, which are identical to the S1 values. Same 2.5×ATR stop, same
ladder — label only. Verify that equivalence before adding any per-strategy
key, or "unknown" silently starts meaning something.

---

## 🐛 Known Issues / Gotchas

### Bugs fixed Aug 2026 — do not reintroduce
- **`/account` has no `unrealized_pl` field.** It exists only per position.
  `acct.get("unrealized_pl", 0)` silently returned 0, so the dashboard showed a
  flat $0.00 open P&L forever. Sum it across `/positions`.
- **Alpaca `/v2/stocks/{sym}/bars` returns `{"bars": null}` without an explicit
  `start`** — no error, just empty. This silently disabled the daily-crash rule
  from the day it was written.
- **`batch_download()` with a single ticker** flattened the MultiIndex on the
  ticker level, producing five columns all named e.g. `SPY` and losing `Close`.
- **Alpaca only debits `cash` on fill**, not on order submission. Orders queued
  outside market hours sit in `accepted` for hours, so raw `cash` overstates
  what is free. `get_free_cash()` subtracts open buy orders.
- **Position-only "already held" checks cause duplicate orders.** A queued order
  creates no position, so every later scan re-bought the same ticker (TENB was
  ordered 4× in one day). `get_held_symbols()` includes open buy orders.
- The scheduled trade path had **no market-hours gate and no weekly-limit
  check** — only `run_one_cycle()` did. Both now apply to both paths.

- **A 401 from this API must mean exactly one thing: the caller's
  `API_READ_TOKEN` is wrong.** `alpaca_get/post/delete` used to pass Alpaca's
  own 401 straight through, and the dashboard's `j()` turns any 401 into the
  passphrase prompt. So when the Alpaca keys died, the entire dashboard hid
  behind a login wall that **no passphrase could ever clear** — the data was
  fine, the gate was lying about why. Upstream auth failures are 502 now.
- **`strategy2.py` and `strategy3.py` do not return `atr_pct`;** only
  `strategy.py` and `strategy_short.py` do. Every S2/S3 row rendered
  "ATR —", and ATR is the number the exit engine scales the stop from — i.e.
  the number that decides whether to take the trade. `_build_recommendations()`
  fills it per ticker rather than changing three engines' return contracts.

### General
- `MBGYY` (Mercedes-Benz ADR) was timing out yfinance — removed from universe
- `QIAGF`, `BMWYY`, `DPSGY` delisted — removed from universe
- Alpaca IEX feed is US-only — alpaca_data.py returns None for any ticker with `.` in name
- When no stocks score ≥ 60, picks = 0 and no trade fires (correct behavior — don't force bad trades)
- Twilio WhatsApp sandbox requires user to opt-in first (send "join <sandbox-name>" to the number)
- macOS uses `python3` not `python`

---

## 💬 How to Use This File

**You no longer need to paste it.** Claude Code loads `CLAUDE.md` from the
project root automatically at the start of every session in this directory.

Two things to remember when reading it:

1. **The global `~/.claude/CLAUDE.md` loads too, and it is about an unrelated
   Delivery Hero tool.** This file overrides it on every point of conflict —
   see the banner at the top.
2. **Keep the evidence, not just the conclusions.** Most warnings here exist
   because something failed in production and cost real time: the scheduler
   that never fired, the 100%-deployed account, the fixed stop tighter than
   daily ATR, the strategy tag that lived in one wipeable file. A rule without
   its reason gets "simplified" away by the next person, including a future
   Claude.

The single most important line in the file: **no strategy has beaten SPY
buy-and-hold in any test.** S3 is the only one profitable in both halves.
Stay on paper.


