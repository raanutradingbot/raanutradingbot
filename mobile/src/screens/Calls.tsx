import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, ActivityIndicator,
         Pressable } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { money, pct } from '../format';
import { Card, Muted, useTheme, Tag, Pill, Chip, WarnBox, Bullet, B,
         styles } from '../ui';
import { api } from '../api';

/**
 * Calls — what the engines would take right now, and on which side.
 *
 * This is the product. The web dashboard was cut from seven tabs to three on
 * 7 Dec 2026 because the owner's instruction was explicit: "this tool should
 * be only provide signals not buying and selling". This screen is the phone's
 * version of that page, and the app had nothing like it — it could not show
 * S4, S5, the daily setups, the trade plans or the replayed odds at all.
 *
 * Long and short are both on screen, not behind a filter. On a mixed tape the
 * useful information is that BOTH fire at once, and hiding one side makes the
 * book look one-directional when it is not. (The first live run returned 170
 * longs and 66 shorts simultaneously.) On a phone they stack rather than sit
 * side by side, which is the only thing that changes.
 *
 * ⚠️ ITS OWN LOADER, DELIBERATELY. Every other screen reads App.tsx's shared
 * 30-second fetch. This one does not: /api/recommendations is a full universe
 * scan behind a 900-second server cache, and polling it on the app's cadence
 * would hammer Yahoo for a view nobody has open. It refreshes on focus, on
 * pull, and every 60s WHILE FOCUSED — the same rule the web page follows with
 * document visibility. Leaving the tab stops the timer.
 */

/** Per column. 170 candidates over the threshold is a haystack, not a
 *  recommendation list, so the page caps each side and says what it is
 *  hiding. It does NOT claim these 12 are the best ones — see the warning. */
const CALL_CAP = 12;
const UNI_KEY = 'raanu.callsUniverse';

export default function Calls() {
  const t = useTheme();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [uni, setUni] = useState('ndx100');
  const [pulling, setPulling] = useState(false);
  const live = useRef(true);

  useEffect(() => {
    AsyncStorage.getItem(UNI_KEY).then(v => { if (v) setUni(v); });
    return () => { live.current = false; };
  }, []);

  const fetchRecs = useCallback(async (which: string, force = false) => {
    setBusy(true); setErr('');
    try {
      const r = await api.recommendations(which, force);
      if (live.current) setD(r);
    } catch (e: any) {
      // Say which failure it was. "Loading…" forever is indistinguishable
      // from a scan that is genuinely still running, and the two need
      // opposite responses from the reader.
      if (live.current) setErr(String(e?.message || e).includes('abort')
        ? 'The scan took longer than 90s. Pull to try again.'
        : 'Could not reach the server.');
    } finally {
      if (live.current) setBusy(false);
    }
  }, []);

  // Refresh on focus, then poll while focused. The cleanup is what makes this
  // honest: a background tab must not keep asking for a universe rescan.
  useFocusEffect(useCallback(() => {
    live.current = true;
    fetchRecs(uni);
    const id = setInterval(() => fetchRecs(uni), 60000);
    return () => { clearInterval(id); };
  }, [uni, fetchRecs]));

  const pick = async (k: string) => {
    if (k === uni) return;
    setUni(k); setD(null);
    await AsyncStorage.setItem(UNI_KEY, k);
  };

  const onPull = async () => { setPulling(true); await fetchRecs(uni); setPulling(false); };

  const longs: any[] = d?.longs || [];
  const shorts: any[] = d?.shorts || [];
  const setups: any[] = d?.setups || [];

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.pad}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull}
                                      tintColor={t.accent} />}>

      {/* Universe, freshness and the benchmark. The SPY 3-month return belongs
          on screen because relative strength is measured against it: "lagging
          SPY by 30pp" means something different when SPY is itself down — as
          it was (-5.2%) on the day the web page shipped. */}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'center' }}>
        {(d?.universes || [{ key: 'ndx100', label: 'Nasdaq-100' },
                           { key: 'all', label: 'Curated' }]).map((u: any) => (
          <Chip key={u.key} on={uni === u.key} onPress={() => pick(u.key)}>{u.label}</Chip>
        ))}
        <View style={{ flex: 1 }} />
        {busy
          ? <ActivityIndicator size="small" color={t.accent} />
          : <Pressable onPress={() => fetchRecs(uni, true)} hitSlop={8}>
              <Text style={{ color: t.accent, fontSize: 13.5, fontWeight: '600' }}>Rescan</Text>
            </Pressable>}
      </View>

      <View style={[styles.rowBetween, { marginBottom: 12, paddingHorizontal: 2 }]}>
        <Muted style={{ fontSize: 12.5 }}>
          {d ? `${d.scanned}/${d.universe} scanned · ${age(d.age_sec)}` : 'scanning…'}
        </Muted>
        <Muted style={{ fontSize: 12.5 }}>
          {d?.bench_3m == null ? 'SPY 3M —' : `SPY 3M ${pct(d.bench_3m)}`}
        </Muted>
      </View>

      {/* ⚠️ REQUIRED ON THE PAGE, ABOVE THE RESULTS. See WarnBox in ui.tsx:
          the headline is outside the collapse on purpose, so the one fact
          that matters most survives a reader folding the detail away. */}
      <WarnBox headline="No strategy here has beaten SPY buy-and-hold in any test.">
        <Bullet>
          <B>The score does not rank.</B> backtest.py --sweep-rank found that raising the
          score bar made results worse — at 15 positions, alpha fell +3.20% → +2.55% →
          −4.65% as the bar went 60 → 70 → 80. A higher number on this screen is not
          evidence of a better trade.
        </Bullet>
        <Bullet>
          <B>S3 is the only engine profitable in both halves</B> of the walk-forward window,
          and it still returned +42% against the index's +79%.
        </Bullet>
        <Bullet>
          <B>Short calls are unvalidated and display only.</B> S4 has never been through
          backtest.py. There is no short order path: a short can lose more than the
          position, which neither the ATR stops nor the Kelly sizing model.
        </Bullet>
        <Bullet>
          <B>The plan's stop is real; its target is a yardstick.</B> Each buy call shows the
          stop profit_monitor.py would actually place, then replays the stock's own past
          bars thousands of times. But the target is a fixed 2R used only to compare calls
          — the live exit <B>trails</B> and has no fixed target, so "target 18%" is not
          "this makes 2R 18% of the time". Bars are drawn independently, so the replay has
          no volatility clustering and knows nothing about earnings or news.
        </Bullet>
        <Bullet>
          <B>S5 was tested and it failed.</B> Negative alpha at every stop setting, positive
          in the first half and negative in the second. It wins 64.3% of its trades and
          still loses to the index. Shown for comparison only; no order path reads it.
        </Bullet>
        <Bullet>
          <B>A setup is not a call.</B> The screens at the bottom are daily-close rules from
          the day-trader-skill repo. They say a pattern is present, nothing more — that
          repo makes no backtested profitability claim, and these have not been through
          backtest.py here either.
        </Bullet>
      </WarnBox>

      {!!err && (
        <Card><Text style={{ color: t.red, padding: 16, fontSize: 14.5 }}>{err}</Text></Card>
      )}

      {!d && !err && (
        <View style={{ paddingVertical: 40, alignItems: 'center' }}>
          <ActivityIndicator color={t.accent} />
          <Muted style={{ fontSize: 13.5, marginTop: 10 }}>
            Scanning the universe — a cold scan takes a few seconds
          </Muted>
        </View>
      )}

      {!!d && (
        <>
          <Head label="Buy calls" n={longs.length} bar={d.min_score} colour={t.green} />
          {longs.length === 0
            ? <Empty>Nothing in a confirmed uptrend over the threshold</Empty>
            : longs.slice(0, CALL_CAP).map((r, i) =>
                <CallRow key={r.ticker + i} r={r} side="long" />)}

          <Head label="Short calls" n={shorts.length} bar={d.min_score} colour={t.s4}
                pill={d.shorts_validated ? undefined : 'DISPLAY ONLY · UNVALIDATED'} />
          {shorts.length === 0
            ? <Empty>Nothing in a confirmed downtrend over the threshold</Empty>
            : shorts.slice(0, CALL_CAP).map((r, i) =>
                <CallRow key={r.ticker + i} r={r} side="short" />)}

          <Head label="Setups" n={setups.length} colour={t.warn}
                pill={d.setups_validated ? undefined : 'UNVALIDATED'} />
          <Muted style={{ fontSize: 12.5, lineHeight: 18, marginBottom: 10, marginTop: -4 }}>
            Daily-close screens: 20-day breakout, bull flag, reclaimed MA20, oversold,
            oversold bounce. Only names the engines above did not already surface — where
            a call and a screen agree, the tag is on the call itself.
          </Muted>
          {setups.length === 0
            ? <Empty>No screen matched a name the engines missed</Empty>
            : setups.slice(0, CALL_CAP).map((r, i) =>
                <SetupRow key={r.ticker + i} r={r} />)}
        </>
      )}
    </ScrollView>
  );
}

const age = (sec?: number) =>
  sec == null ? 'age unknown'
  : sec < 60 ? 'just scanned'
  : sec < 3600 ? `${Math.round(sec / 60)} min old`
  : `${Math.round(sec / 3600)}h old`;

/**
 * A section header.
 *
 * The caption sits on its OWN line, not beside the title. At 375pt
 * "DISPLAY ONLY · UNVALIDATED" next to "Short calls" pushed the title to two
 * lines and then overlapped the count — the caption printed straight through
 * "20 over 60 · top 12". Title and count share a row because both are short;
 * the caption never competes with them for width.
 */
function Head({ label, n, bar, colour, pill }: any) {
  const t = useTheme();
  const count = n === 0 ? '0'
    : (bar ? `${n} over ${bar}` : `${n} matched`)
      + (n > CALL_CAP ? ` · top ${CALL_CAP}` : '');
  return (
    <View style={{ marginTop: 18, marginBottom: 9, borderLeftWidth: 3,
                   borderLeftColor: colour, paddingLeft: 8 }}>
      <View style={styles.rowBetween}>
        <Text style={{ color: t.head, fontSize: 16.5, fontWeight: '700', flexShrink: 1 }}>
          {label}
        </Text>
        <Muted style={{ fontSize: 12.5, marginLeft: 10 }}>{count}</Muted>
      </View>
      {!!pill && (
        <View style={{ flexDirection: 'row', marginTop: 4, marginLeft: -7 }}>
          <Pill tone="warn">{pill}</Pill>
        </View>
      )}
    </View>
  );
}

function Empty({ children }: any) {
  return <Card><Muted style={{ padding: 18, textAlign: 'center', fontSize: 14 }}>
    {children}</Muted></Card>;
}

/**
 * One call. The numbers sit under the ticker rather than in a right-hand
 * column: at 375pt a second column leaves the plan line about 150pt wide, and
 * the plan is the part worth reading.
 */
function CallRow({ r, side }: { r: any; side: 'long' | 'short' }) {
  const t = useTheme();
  const why = (r.reasons || [])[0] || '';
  const rel = r.rel_strength;
  // vs SPY: for a short, LAGGING the index is the favourable direction. Colour
  // it by side, not by sign, or every short reads as a warning.
  const relColour = rel == null ? t.muted
    : (side === 'short' ? (rel < 0 ? t.green : t.red) : (rel >= 0 ? t.green : t.red));

  return (
    <Card>
      <View style={{ padding: 13 }}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <Text style={{ color: t.head, fontSize: 18.5, fontWeight: '700' }}>{r.ticker}</Text>
            {!!r.strategy && <Tag strat={r.strategy} />}
            {r.executable === false && <Pill tone="warn">NO ORDER PATH</Pill>}
          </View>
          <Text style={{ fontSize: 21, fontWeight: '700', fontVariant: ['tabular-nums'],
                         color: side === 'short' ? t.s4 : t.green }}>{r.score}</Text>
        </View>

        {!!r.name && r.name !== r.ticker &&
          <Muted style={{ fontSize: 13.5, marginTop: 1 }}>{r.name}</Muted>}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
          <Muted style={{ fontSize: 13 }}>{money(r.price || 0)}</Muted>
          <Muted style={{ fontSize: 13 }}>
            {'   RSI '}{r.rsi != null ? Number(r.rsi).toFixed(0) : '—'}
            {'   ATR '}{r.atr_pct != null ? Number(r.atr_pct).toFixed(1) + '%' : '—'}
            {'   3M '}
          </Muted>
          <Text style={{ fontSize: 13, color: (r.mom_3m ?? 0) >= 0 ? t.green : t.red }}>
            {r.mom_3m != null ? pct(r.mom_3m) : '—'}
          </Text>
          <Muted style={{ fontSize: 13 }}>{'   SPY '}</Muted>
          <Text style={{ fontSize: 13, color: relColour }}>{rel != null ? pct(rel) : '—'}</Text>
        </View>

        {!!why && (
          <Text style={{ color: t.text, fontSize: 14, lineHeight: 20, marginTop: 7 }}>{why}</Text>
        )}

        {/* Confluence: screens the same ticker also matched. The useful half —
            "this S3 leader dip is also a 20-day breakout". */}
        {(r.setup_labels || []).length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 }}>
            {r.setup_labels.map((l: string) => (
              <View key={l} style={{ borderWidth: 1, borderColor: t.line, borderRadius: 4,
                                     paddingHorizontal: 6, paddingVertical: 2 }}>
                <Text style={{ color: t.muted, fontSize: 11.5 }}>{l}</Text>
              </View>
            ))}
          </View>
        )}

        <PlanBlock r={r} side={side} />
      </View>
    </Card>
  );
}

/**
 * Where the trade would get out, and the replayed odds of getting there.
 *
 * The STOP is profit_monitor.py's live rule (per-strategy ×ATR, floored at
 * 1.5%, capped at 25%), so it is the stop the bot would really place.
 *
 * ⚠️ THE TARGET IS NOT. It is a fixed 2R yardstick for comparing one call
 * with another; the live exit engine TRAILS (arms at +2×ATR, gives back
 * 1.5×ATR) and runs a profit ladder on S1/S2 but deliberately not on S3. So
 * "tgt 18%" is NOT "this makes 2R 18% of the time" — the trail books most
 * winners well below 2R, and the ladder is precisely why S3's backtest return
 * FELL from +33.89% to +22.34% when it was switched on. The label says
 * yardstick for that reason. Do not shorten it to "target".
 *
 * Long side only: tradeplan.py refuses a non-long plan, and S4 has no order
 * path to plan for.
 */
function PlanBlock({ r, side }: { r: any; side: 'long' | 'short' }) {
  const t = useTheme();
  if (side === 'short') return null;

  const line = { borderTopWidth: 1, borderTopColor: t.line2, marginTop: 9, paddingTop: 8 };
  const k = { color: t.muted, fontSize: 10.5, fontWeight: '700' as const, letterSpacing: 0.5 };

  // S5 deliberately has no plan. Its designed exit is a SIGNAL
  // (close > SMA5) and profit_monitor.py has no signal-exit path wired to it,
  // so an ATR plan here would draw a trade this project cannot take.
  if ((r.strategy || '') === 's5') {
    return (
      <View style={line}>
        <Text style={k}>PLAN</Text>
        <Text style={{ color: t.warn, fontSize: 13, lineHeight: 19, marginTop: 2 }}>
          none — S5's exit rule (close &gt; SMA5) is not wired into the exit engine
        </Text>
      </View>
    );
  }

  const pl = r.plan, od = r.odds;
  if (!pl) {
    if (!r.plan_reason) return null;
    return (
      <View style={line}>
        <Text style={k}>PLAN</Text>
        <Text style={{ color: t.warn, fontSize: 13, marginTop: 2 }}>
          no plan — {String(r.plan_reason).replace(/_/g, ' ')}
        </Text>
      </View>
    );
  }

  return (
    <View style={line}>
      <Text style={k}>PLAN</Text>
      <Text style={{ fontSize: 13.5, lineHeight: 20, marginTop: 2 }}>
        <Text style={{ color: t.head, fontWeight: '600' }}>{money(pl.entry)}</Text>
        <Muted style={{ fontSize: 13.5 }}>{' → '}</Muted>
        <Text style={{ color: t.red, fontWeight: '600' }}>{money(pl.stop)}</Text>
        <Muted style={{ fontSize: 12.5 }}>{` (−${pl.stop_pct}%, ${pl.stop_basis})`}</Muted>
        <Muted style={{ fontSize: 13.5 }}>{' → '}</Muted>
        <Text style={{ color: t.green, fontWeight: '600' }}>{money(pl.target)}</Text>
        <Muted style={{ fontSize: 12.5 }}>{` (+${pl.target_pct}%, ${pl.target_r}R yardstick)`}</Muted>
      </Text>

      {!!od && (
        <>
          <Text style={[k, { marginTop: 7 }]}>ODDS</Text>
          <Text style={{ fontSize: 13.5, lineHeight: 20, marginTop: 2 }}>
            <Muted style={{ fontSize: 13.5 }}>tgt </Muted>
            <Text style={{ color: t.green, fontWeight: '600' }}>{(od.p_target * 100).toFixed(0)}%</Text>
            <Muted style={{ fontSize: 13.5 }}>  ·  stop </Muted>
            <Text style={{ color: t.red, fontWeight: '600' }}>{(od.p_stop * 100).toFixed(0)}%</Text>
            <Muted style={{ fontSize: 13.5 }}>
              {`  ·  neither ${(od.p_neither * 100).toFixed(0)}%`}
              {/* ⚠️ avg R is NOT the stop rate read backwards. Unresolved paths
                  score from their close, so a replay with 92% stops reported
                  −0.28R, not −0.92R. */}
              {`  ·  avg ${od.avg_r >= 0 ? '+' : ''}${Number(od.avg_r).toFixed(2)}R`}
            </Muted>
          </Text>
          <Text style={{ color: t.text, fontSize: 12.5, lineHeight: 18, marginTop: 4 }}>
            {od.head}
            <Muted style={{ fontSize: 12.5 }}>
              {` — break-even needs ${(od.breakeven_share * 100).toFixed(0)}% of resolved, `}
              {`got ${(od.share * 100).toFixed(0)}%`}
            </Muted>
          </Text>
        </>
      )}
    </View>
  );
}

/**
 * A screen hit, with NO SCORE.
 *
 * ⚠️ There is deliberately no number here. The source repo's own skill text
 * forbids calling a scan hit "a buy", and --sweep-rank showed this project's
 * score does not rank — inventing one for a screen would be an ordering
 * neither source supports. Do not add one.
 */
function SetupRow({ r }: { r: any }) {
  const t = useTheme();
  return (
    <Card>
      <View style={{ padding: 13 }}>
        <View style={styles.rowBetween}>
          <Text style={{ color: t.head, fontSize: 17, fontWeight: '700' }}>{r.ticker}</Text>
          <Muted style={{ fontSize: 13 }}>
            {money(r.price || 0)}
            {'   RSI '}{r.rsi14 != null ? Number(r.rsi14).toFixed(0) : '—'}
            {'   ATR '}{r.atr_pct != null ? Number(r.atr_pct).toFixed(1) + '%' : '—'}
          </Muted>
        </View>
        {!!r.name && r.name !== r.ticker &&
          <Muted style={{ fontSize: 13.5, marginTop: 1 }}>{r.name}</Muted>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 }}>
          {(r.labels || []).map((l: string) => (
            <View key={l} style={{ borderWidth: 1, borderColor: t.warn, borderRadius: 4,
                                   paddingHorizontal: 6, paddingVertical: 2 }}>
              <Text style={{ color: t.warn, fontSize: 11.5 }}>{l}</Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}
