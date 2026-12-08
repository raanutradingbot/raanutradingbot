import React from 'react';
import { View, Text, ScrollView, RefreshControl } from 'react-native';
import { shortTime } from '../format';
import { Card, H2, Muted, PL, useTheme, Pill, WarnBox, Bullet, B,
         Fold, KV, styles } from '../ui';
import { STRAT, LONG_ORDER } from '../theme';
import { SCORING, BACKTEST } from '../reference';

/**
 * Record — "did any of this work?"
 *
 * This screen exists because the Calls screen cannot answer its own question.
 * A score of 90 means nothing until you know what past 90s did, and
 * `backtest.py --sweep-rank` found the score does NOT rank — its
 * high-conviction names underperformed its marginal ones. So the evidence
 * lives one tab away from the claims, deliberately, and the claims are
 * reachable from here rather than being asserted on the Calls page alone.
 *
 * Replaces the old Signals, Strategy and Orders screens.
 *
 * ⚠️ WHAT WENT AND WHY. The per-strategy BUDGET table is gone: a per-trade
 * cap and a weekly order limit describe how much money the bot may commit,
 * which a signals tool has no business showing. The closed-P&L and
 * order-history tree is gone for the same reason — it was an account ledger,
 * not a signal, and the web dashboard dropped /api/history/orders in the same
 * change. The EXIT RULES stay, because they explain the stop printed on every
 * call, and the ENGINE panel stays because removing the trading UI did not
 * disable trading: if the bot is ever enabled it will trade with no screen
 * showing it, and this is the screen that would say so.
 */
export default function Record({ refreshing, onRefresh, data }: any) {
  const t = useTheme();
  const cmp = data?.compare || {};
  const out = data?.outcomes || {};
  const auto = data?.auto || {};
  const health = data?.health || {};
  const exit = data?.exit || {};
  const cfg = auto.config || {};
  const summary = out.summary || {};
  const bands = Object.entries(summary.by_score_band || {}) as [string, any][];

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.pad}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}
                                      tintColor={t.accent} />}>

      <WarnBox headline="No strategy here has beaten SPY buy-and-hold in any test.">
        <Bullet>
          S3 is the only engine profitable in both halves of the walk-forward window, and it
          still returned <B>+42% against the index's +79%</B>.
        </Bullet>
        <Bullet>S5 was tested and <B>failed</B> — negative alpha at every stop setting.</Bullet>
        <Bullet>S4 and the daily setups have never been backtested at all.</Bullet>
        <Bullet>
          Raising the score bar made results <B>worse</B>, so a higher number on the Calls
          screen is not evidence of a better trade.
        </Bullet>
      </WarnBox>

      {/* ── The one honest measurement: what picks actually did ───────────── */}
      <H2 sub="measured against SPY over the identical window">What past picks did</H2>
      <Card>
        <View style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: t.line }}>
          <Text style={{ color: t.head, fontSize: 15.5 }}>
            <Text style={{ fontWeight: '700' }}>{summary.total_picks || 0}</Text>
            <Muted style={{ fontSize: 15.5 }}>
              {` picks logged · ${summary.matured_5d || 0} with a 5-day result`}
            </Muted>
          </Text>
          {/* summary() refuses to draw a conclusion below ~30 matured picks,
              and prints that refusal rather than a number. Show it verbatim. */}
          <Muted style={{ fontSize: 13.5, marginTop: 6, lineHeight: 20 }}>
            {summary.verdict || 'Not enough matured picks to say anything yet.'}
          </Muted>
        </View>

        {bands.length > 0 && (
          <View style={{ padding: 14, paddingTop: 10 }}>
            {/* Bucketed because the useful question is MONOTONICITY — do higher
                scores earn higher returns — not what one pick did. */}
            <View style={[styles.rowBetween, { marginBottom: 6 }]}>
              <Muted style={{ fontSize: 12 }}>SCORE</Muted>
              <Muted style={{ fontSize: 12, width: 78, textAlign: 'right' }}>5-DAY</Muted>
              <Muted style={{ fontSize: 12, width: 74, textAlign: 'right' }}>VS SPY</Muted>
            </View>
            {bands.map(([label, v]) => (
              <View key={label} style={[styles.rowBetween, { paddingVertical: 6 }]}>
                <Text style={{ color: t.head, fontSize: 14.5, flex: 1 }}>{label}</Text>
                <View style={{ width: 78, alignItems: 'flex-end' }}>
                  {v.d5 ? <PL value={v.d5.avg} asPct size={14.5} weight="500" />
                        : <Muted style={{ fontSize: 14.5 }}>—</Muted>}
                </View>
                <View style={{ width: 74, alignItems: 'flex-end' }}>
                  {v.d5 && v.d5.edge != null
                    ? <PL value={v.d5.edge} asPct size={14.5} weight="500" />
                    : <Muted style={{ fontSize: 14.5 }}>—</Muted>}
                </View>
              </View>
            ))}
            <Muted style={{ fontSize: 12, marginTop: 8, lineHeight: 18 }}>
              VS SPY is the difference in percentage points over the same window. "+2% in
              five days" is unreadable if SPY did +2.5%.
            </Muted>
          </View>
        )}

        {(out.recent || []).slice(0, 12).map((r: any, i: number) => (
          <View key={i} style={{ padding: 12, paddingHorizontal: 14,
                                 borderTopWidth: 1, borderTopColor: t.line2 }}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={{ color: t.head, fontSize: 15, fontWeight: '600' }}>{r.ticker}</Text>
                <Muted style={{ fontSize: 12.5 }}>
                  {r.date} · {String(r.strategy || '').toUpperCase()} · score {r.score}
                </Muted>
              </View>
              {r.fwd?.d5 != null
                ? <PL value={r.fwd.d5} asPct size={15} />
                : <Muted style={{ fontSize: 14 }}>maturing</Muted>}
            </View>
          </View>
        ))}
        {(out.recent || []).length === 0 && (
          <Muted style={{ padding: 18, textAlign: 'center', fontSize: 14,
                          borderTopWidth: 1, borderTopColor: t.line2 }}>
            No picks logged yet
          </Muted>
        )}
      </Card>

      {/* ── The bot's own scheduled scans, with the reasoning in full ─────── */}
      <H2 sub="from the bot's own 09:35 and 11:00 ET scans">Latest cached picks</H2>
      {/* S3 first: it is the only engine profitable in both halves, so it is
          the one worth reading. Same order the trade loop allocates cash in. */}
      {LONG_ORDER.map(k => {
        const picks: any[] = cmp[k + '_picks'] || [];
        const at = cmp[k + '_scanned_at'];
        const meta = STRAT[k];
        return (
          <View key={k}>
            <View style={[styles.rowBetween, { marginTop: 10, marginBottom: 7 }]}>
              <View style={{ borderLeftWidth: 3, borderLeftColor: (t as any)[meta.key],
                             paddingLeft: 8 }}>
                <Text style={{ color: t.head, fontWeight: '600', fontSize: 15 }}>{meta.name}</Text>
              </View>
              <Muted style={{ fontSize: 12.5 }}>{at ? `scanned ${shortTime(at)}` : 'no scan yet'}</Muted>
            </View>

            {picks.length === 0 && (
              <Muted style={{ fontSize: 14, paddingBottom: 10 }}>
                Nothing met this strategy's conditions
              </Muted>
            )}

            {picks.slice(0, 5).map((p, i) => (
              <Card key={p.ticker + i}>
                <View style={{ padding: 13 }}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: t.head, fontSize: 17, fontWeight: '600' }}>
                        {p.ticker}
                      </Text>
                      {!!p.name && p.name !== p.ticker &&
                        <Muted style={{ fontSize: 13.5 }}>{p.name}</Muted>}
                    </View>
                    {/* Not coloured by a conviction threshold. --sweep-rank
                        showed raising the bar made results worse, so painting
                        75+ green would assert a ranking the test refutes. */}
                    <Text style={{ fontSize: 21, fontWeight: '700', color: t.head,
                                   fontVariant: ['tabular-nums'] }}>{p.score}</Text>
                  </View>
                  {/* The engines write full sentences explaining every pick.
                      The web dashboard threw them away for months and printed
                      "HRL 90"; reading them is the point. */}
                  {(p.reasons || []).map((r: string, j: number) => (
                    <View key={j} style={{ flexDirection: 'row', marginTop: 5 }}>
                      <Text style={{ color: t.accent, fontWeight: '700', marginRight: 7 }}>·</Text>
                      <Text style={{ color: t.text, fontSize: 14, lineHeight: 20, flex: 1 }}>{r}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            ))}
          </View>
        );
      })}

      {/* ── Reference: collapsed, because it is for checking, not reading ─── */}
      <H2 sub="open only when you need it">Reference</H2>
      <Card>
        <Fold title="Backtest record (3y, 472 tickers)">
          <View style={[styles.rowBetween, { marginBottom: 4 }]}>
            <Muted style={{ fontSize: 11.5, flex: 1 }}>CONFIG</Muted>
            <Muted style={{ fontSize: 11.5, width: 66, textAlign: 'right' }}>RETURN</Muted>
            <Muted style={{ fontSize: 11.5, width: 50, textAlign: 'right' }}>MAX DD</Muted>
          </View>
          {BACKTEST.map(r => (
            <View key={r.cfg} style={{ paddingVertical: 6, borderTopWidth: 1,
                                       borderTopColor: t.line2 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 13.5, flex: 1, fontWeight: '500',
                               color: r.key ? (t as any)[STRAT[r.key].key] : t.head }}>
                  {r.cfg}
                </Text>
                <Text style={{ fontSize: 13.5, width: 66, textAlign: 'right', color: t.head,
                               fontVariant: ['tabular-nums'] }}>{r.ret}</Text>
                <Text style={{ fontSize: 13.5, width: 50, textAlign: 'right', color: t.muted,
                               fontVariant: ['tabular-nums'] }}>{r.dd}</Text>
              </View>
              <Muted style={{ fontSize: 12, marginTop: 1 }}>
                {r.win !== '—' ? `win ${r.win} · ` : ''}{r.note}
              </Muted>
            </View>
          ))}
          <Muted style={{ fontSize: 12.5, marginTop: 10, lineHeight: 18.5 }}>
            Win rate is not the target. The highest win rate ever tested here (68.0%) LOST
            money — its average win was smaller than its average loss. Expectancy is what
            decides profitability, and no strategy has yet beaten buy &amp; hold.
          </Muted>
        </Fold>

        <Fold title="How each strategy scores a stock">
          {(['s1', 's2', 's3'] as const).map(k => (
            <View key={k} style={{ marginBottom: 12 }}>
              <Text style={{ color: (t as any)[STRAT[k].key], fontSize: 14,
                             fontWeight: '600', marginBottom: 4 }}>{STRAT[k].name}</Text>
              {SCORING[k].map(([name, max, what]) => (
                <View key={name} style={{ paddingVertical: 4 }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: t.text, fontSize: 13.5, flex: 1 }}>{name}</Text>
                    <Text style={{ color: t.head, fontSize: 13.5, fontWeight: '600',
                                   fontVariant: ['tabular-nums'] }}>{max}</Text>
                  </View>
                  <Muted style={{ fontSize: 12, lineHeight: 17 }}>{what}</Muted>
                </View>
              ))}
            </View>
          ))}
          <Muted style={{ fontSize: 12.5, lineHeight: 18.5 }}>
            S4 mirrors S1 with every condition inverted. S5 scores the RSI(2) flush: trend
            integrity 24, the flush 34, pullback depth 18, below the 5-day mean 12,
            capitulation volume 12, minus 8 for still making lower lows.
          </Muted>
        </Fold>

        <Fold title="Why the exits look like this">
          <Muted style={{ fontSize: 13, lineHeight: 20 }}>
            Stops are ATR-scaled because a fixed −3% stop was SMALLER than the median daily
            true range of the stocks being traded (3.39%). Live, that made 70% of all exits
            stop-outs, cut the median hold to 2.1 days on a multi-week strategy, and meant
            the trailing stop never once armed across 50 losing trades.
            {'\n\n'}
            The trail floors are not optional: without them a 0.10%-ATR instrument arms its
            trail at +0.20% and exits on a 0.15% give-back. One did, for +0.49%.
            {'\n\n'}
            The profit ladder is per strategy because it is not universally good — it helped
            S2 (+13.26% → +15.55%) and hurt S3 (+33.89% → +22.34%), lifting S3's win rate
            59.4% → 68.7% while collapsing its payoff 0.93 → 0.58. It books winners before
            they mature.
          </Muted>
        </Fold>

        <Fold title="Exit rules in force">
          <KV k="Stop mode" v={exit.stop_mode === 'atr' ? 'ATR-scaled' : 'fixed %'} />
          <KV k="Stop S1 / S2 / S3"
              v={`${exit.stop_atr_mult_s1 ?? '—'}× / ${exit.stop_atr_mult_s2 ?? '—'}× / ${exit.stop_atr_mult_s3 ?? '—'}×`} />
          <KV k="Stop floor / ceiling"
              v={`${exit.stop_min_pct ?? '—'}% / ${exit.stop_max_pct ?? '—'}%`} />
          <KV k="Trail"
              v={exit.trail_mode === 'atr'
                ? `arms +${exit.trail_activate_atr ?? '—'}×ATR, trails ${exit.trail_atr_mult ?? '—'}×ATR`
                : `+${exit.trail_activate_pct ?? '—'}% / ${exit.trail_pct ?? '—'}%`} />
          <KV k="Trail floors"
              v={`give-back ≥${exit.trail_min_pct ?? '—'}%, arm ≥${exit.trail_activate_min_pct ?? '—'}%`} />
          <KV k="Hard take-profit"
              v={exit.hard_take_profit_pct > 0 ? `+${exit.hard_take_profit_pct}%` : 'disabled'} />
          <KV k="Daily crash exit" v={`−${exit.daily_crash_pct ?? '—'}%`} />
          {/* Per strategy because it is NOT universally good — it helped S2
              and hurt S3, which is why S3's is empty rather than shared. */}
          <KV k="Profit ladder S1 / S2 / S3"
              v={`${exit.profit_ladder_s1 ? 'on' : 'off'} / ${exit.profit_ladder_s2 ? 'on' : 'off'} / ${exit.profit_ladder_s3 ? 'on' : 'off'}`} />
          {/* The newest rule, and the only exit here that is not a price
              DISTANCE from entry. Off everywhere unless a variable is set; it
              exists so S5 is testable, not so it trades. */}
          <KV k="Signal exit (close > SMA n)"
              v={[exit.signal_exit_sma_s1, exit.signal_exit_sma_s2, exit.signal_exit_sma_s3,
                  exit.signal_exit_sma_s5].some((v: number) => v > 0)
                ? `S1 ${exit.signal_exit_sma_s1} · S2 ${exit.signal_exit_sma_s2} · S3 ${exit.signal_exit_sma_s3} · S5 ${exit.signal_exit_sma_s5}`
                : 'off for every strategy'} />
          <KV k="Check interval" v={`${exit.check_interval ?? cfg.profit_check_sec ?? '—'}s`} />
        </Fold>

        {/* ⚠️ The engine panel. Removing the trading UI did NOT disable
            trading — the auto-trader, the exit engine and the order endpoints
            all still exist and still work. If it is ever enabled it will trade
            with no screen showing it, so this reads /api/auto/status rather
            than asserting "off". */}
        <Fold title="Engine">
          <KV k="Auto-trade" v={auto.enabled ? 'ON' : 'off'} ok={!auto.enabled} />
          <KV k="Mode" v={String(health.mode || '—').toUpperCase()}
              ok={health.mode === 'paper'} />
          {/* `min_score`, NOT `min_signal_score`. The env var is
              MIN_SIGNAL_SCORE but /api/auto/status reports it as min_score,
              and the web dashboard reads the long name — so that row has
              always printed an em dash there. */}
          <KV k="Min signal score" v={String(cfg.min_score ?? '—')} />
          <KV k="Scans" v="03:30 · 09:35 · 11:00 ET" />
          <KV k="Universe" v="463 scanned of 472 curated" />
          {/* A non-persistent state dir silently breaks strategy attribution,
              the weekly trade limit and Kelly's 30-trade sample. */}
          <KV k="State dir" v={String(health.state?.data_dir || '—')}
              ok={!!health.state?.persistent} />
          <KV k="Trade log" v={health.state?.trade_log_entries != null
            ? `${health.state.trade_log_entries} entries`
                + (health.state.persistent ? '' : ' (NOT persistent)')
            : '—'} />
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
            <Muted style={{ fontSize: 12.5, lineHeight: 18, flex: 1 }}>
              This app places no orders and sends no trade PIN. The server still enforces
              one on every non-GET.
            </Muted>
            <Pill tone="mut">SIGNALS ONLY</Pill>
          </View>
        </Fold>
      </Card>
    </ScrollView>
  );
}
