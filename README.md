# RaanuTradingBot

An algorithmic trading bot on an **Alpaca paper account**, with a web dashboard,
a PWA, and an Android app. Personal project; nothing here is connected to any
employer.

| | |
|---|---|
| Production | <https://raanu.duckdns.org> |
| Also served at | <https://prakashanalyser.duckdns.org/raanu/> (original path route) |
| Local | <http://localhost:8000> |
| Broker | Alpaca paper trading REST v2 — `ALPACA_MODE=paper`, and it stays paper |
| Host | Oracle Cloud Always Free box, in the PrakashAnalyser compose stack behind its Caddy |

## Run it locally

```bash
python3 server.py
```

macOS uses `python3`, not `python`. Dependencies are in `requirements.txt`;
`./setup.sh` does the one-time install. The API needs `.env` (gitignored) with
at minimum `ALPACA_API_KEY`, `ALPACA_SECRET_KEY`, `API_READ_TOKEN` and
`TRADE_PIN`.

## What it does

Four scoring engines run over a curated universe of liquid US names (472 listed,
463 scanned — see the quarantine note in `CLAUDE.md`):

| | | side |
|---|---|---|
| **S1** `strategy.py` | pullback to a rising 20-EMA inside a confirmed uptrend | long |
| **S2** `strategy2.py` | Minervini stage-2 / VCP breakout | long |
| **S3** `strategy3.py` | leader dip — lower Bollinger Band + MACD turning up | long |
| **S4** `strategy_short.py` | breakdown short — S1 inverted | short, **display only** |

Exits are ATR-scaled stops and trailing stops (`profit_monitor.py`), position
size is risk-based Quarter Kelly (`kelly.py`), and `backtest.py` is a
walk-forward backtester with a first-half/second-half stability check.

> **S4 has never been backtested and is wired to no order path.** `VALIDATED =
> False` in the module, and the dashboard prints that. A short can lose more
> than the position, which neither the stops nor the sizing model.

## Read this before changing anything

**No strategy in this project has beaten SPY buy-and-hold in any test.** S3 is
the only one profitable in both halves of the walk-forward window, and it
returns +42% against the index's +79%. The backtest sections of
[`CLAUDE.md`](CLAUDE.md) carry the evidence, including the results that
contradict the obvious conclusions — the score does not rank, raising the score
bar makes returns worse, and the highest win rate ever measured here lost money.

[`CLAUDE.md`](CLAUDE.md) is the full project context: architecture, every
tuning parameter and why it has the value it has, and the production incidents
behind each warning. [`DEPLOY.md`](DEPLOY.md) covers deploying the server and
shipping the Android app.

Most warnings in those files exist because something failed in production and
cost real time. A rule without its reason gets simplified away by the next
reader. Keep the evidence, not just the conclusion.
