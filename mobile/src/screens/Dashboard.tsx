import React from 'react';
import { View, Text, ScrollView, RefreshControl, ActivityIndicator } from 'react-native';
import { api } from '../api';
import { money, sof } from '../format';
import { Card, H2, Muted, PL, useTheme, Tag, styles } from '../ui';
import { type as T } from '../theme';

/**
 * Dashboard — "am I up or down, and what is it holding?"
 *
 * One hero figure, a supporting row, then the positions. Positions use the
 * three-line layout the web app settled on: context, then identity and the
 * number that matters, then the detail you check second. Everything visible
 * without tapping, because on a list this short a disclosure gesture buys
 * nothing.
 */
export default function Dashboard({ refreshing, onRefresh, data }: any) {
  const t = useTheme();
  const { cash, portfolio } = data || {};
  const pos: any[] = portfolio?.positions || (Array.isArray(portfolio) ? portfolio : []) || [];

  if (!cash) {
    return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={t.accent} /></View>;
  }

  // ⚠️ THE EXIT FLOW WAS REMOVED 7 Dec 2026. This app is a SIGNALS monitor:
  // it reports what the engines found and what the account is doing, and it
  // places no orders. The web dashboard lost its buy and sell controls in the
  // same change, and leaving a sell here would have meant the one screen most
  // likely to be open on a phone was still the only thing that could move
  // money.
  //
  // What went with it: a long-press "exit position" gesture, the trade-PIN
  // modal, and `tradeAction()` in api.ts — this was its ONLY caller, so the
  // X-Trade-Token path is now absent from the app entirely. The server still
  // enforces that header on every non-GET; nothing here sends one.
  //
  // The read passphrase is unaffected: it is stored, and it is read-only.

  const openPl = pos.reduce((a, p) => a + (p.ppl || 0), 0);
  const cost = pos.reduce((a, p) => a + (p.averagePrice || 0) * p.quantity, 0);
  const curValue = pos.reduce((a, p) => a + (p.currentPrice ?? p.averagePrice ?? 0) * p.quantity, 0);
  const plPct = cost ? (openPl / cost) * 100 : 0;

  return (
    <ScrollView
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={styles.pad}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.accent} />}
    >
      {/* Invested against current, then the difference. One number in isolation
          ("portfolio value") cannot say whether you are up: it needs the cost
          basis beside it. This answers what went in, what it is worth now, and
          what that is in money and percent — in one glance. */}
      <Card>
        <View style={{ padding: 16 }}>
          <View style={styles.rowBetween}>
            <View>
              <Muted style={{ fontSize: 13.5 }}>Invested</Muted>
              <Text style={{ color: t.head, fontSize: 20, fontWeight: '500', marginTop: 3,
                             fontVariant: ['tabular-nums'] }}>{money(cost)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Muted style={{ fontSize: 13.5 }}>Current</Muted>
              <Text style={{ color: t.head, fontSize: 20, fontWeight: '500', marginTop: 3,
                             fontVariant: ['tabular-nums'] }}>{money(curValue)}</Text>
            </View>
          </View>

          <View style={{ height: 1, backgroundColor: t.line, marginVertical: 13 }} />

          <View style={styles.rowBetween}>
            <Text style={{ color: t.head, fontSize: 16.5, fontWeight: '600' }}>
              {openPl >= 0 ? 'Profit' : 'Loss'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
              <PL value={openPl} size={21} />
              <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 20,
                             backgroundColor: (openPl >= 0 ? t.green : t.red) + '22' }}>
                <PL value={plPct} asPct size={13.5} weight="600" />
              </View>
            </View>
          </View>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 18 }}>
        <View style={{ flex: 1, backgroundColor: t.card, borderColor: t.line, borderWidth: 1,
                       borderRadius: 10, padding: 13 }}>
          <Text style={{ color: t.muted, fontSize: 13, marginBottom: 5 }}>Today</Text>
          <PL value={cash.daily_ppl || 0} size={T.big} />
          <Muted style={{ fontSize: 13, marginTop: 4 }}>{pos.length} position{pos.length === 1 ? '' : 's'}</Muted>
        </View>
        <View style={{ flex: 1, backgroundColor: t.card, borderColor: t.line, borderWidth: 1,
                       borderRadius: 10, padding: 13 }}>
          <Text style={{ color: t.muted, fontSize: 13, marginBottom: 5 }}>Free cash</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit
                style={{ color: t.head, fontSize: T.big, fontWeight: '600',
                         fontVariant: ['tabular-nums'] }}>{money(cash.free)}</Text>
          <Muted style={{ fontSize: 13, marginTop: 4 }}>of {money(cash.total)} total</Muted>
        </View>
      </View>

      <H2 sub={pos.length ? undefined : 'nothing open'}>Positions</H2>
      <Card>
        {pos.length === 0 && <Muted style={{ padding: 20, textAlign: 'center' }}>No open positions</Muted>}
        {/* Conviction order (S3, S1, S2), largest first within each — the same
            order the trade loop runs and allocates cash in. S3 is the only
            strategy profitable in both halves of the backtest, so it leads. */}
        {[...pos]
          .sort((a, b) => {
            const rank = (p: any) => {
              const i = ['s3', 's1', 's2'].indexOf((sof(p) || '').toLowerCase());
              return i < 0 ? 99 : i;                    // untagged sorts last
            };
            return rank(a) - rank(b)
              || (b.currentPrice || b.averagePrice) * b.quantity
               - (a.currentPrice || a.averagePrice) * a.quantity;
          })
          .map((p, i) => {
            const ltp = p.currentPrice ?? p.averagePrice;
            const pl = p.ppl ?? (ltp - p.averagePrice) * p.quantity;
            const ch = ((ltp - p.averagePrice) / p.averagePrice) * 100;
            return (
              <View key={p.ticker + i}
                style={{ padding: 13, borderBottomWidth: i === pos.length - 1 ? 0 : 1,
                         borderBottomColor: t.line2 }}>
                <View style={styles.rowBetween}>
                  <Muted style={{ fontSize: 14 }}>Qty {p.quantity.toFixed(2)}  ·  Avg {money(p.averagePrice)}</Muted>
                  <PL value={ch} asPct size={14.5} weight="500" />
                </View>
                <View style={[styles.rowBetween, { marginTop: 2 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                    <Text style={{ color: t.head, fontSize: 18.5, fontWeight: '600' }}>{p.ticker}</Text>
                    {!!sof(p) && <Tag strat={sof(p)} />}
                  </View>
                  <PL value={pl} size={18.5} />
                </View>
                <View style={[styles.rowBetween, { marginTop: 2 }]}>
                  <Muted style={{ fontSize: 14 }}>Value {money(ltp * p.quantity)}</Muted>
                  <Muted style={{ fontSize: 14 }}>LTP {money(ltp)}</Muted>
                </View>
              </View>
            );
          })}
      </Card>

    </ScrollView>
  );
}
