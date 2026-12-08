import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Platform, Pressable, Alert,
         useWindowDimensions } from 'react-native';
import Constants from 'expo-constants';
import { Card, H2, Muted, useTheme, Fold, KV, styles } from '../ui';
import { shortTime } from '../format';
import { host } from '../api';
import { pushState, enablePush, sendTest, PushState } from '../push';

/**
 * Activity — the alerts, what this device is doing, and the engine's own log.
 *
 * Replaces the old Alerts and Logs screens, matching the web dashboard's
 * third tab. Alerts lead because they are the only thing here with a deadline:
 * Android dismisses a notification the moment it is tapped, which is fine for
 * a reminder and wrong for a trade signal — the alert carried the entry, the
 * stop and the reasoning, and it was the only copy. This is the copy.
 *
 * The device block exists because a phone problem once cost three rounds of
 * guessing on the web app: the layout was correct and deployed, but Chrome's
 * "Desktop site" setting made the viewport report ~980px and defeated every
 * breakpoint. A native app cannot hit that exact failure, but the principle
 * stands — when something looks wrong, the app should say what it sees.
 */
export default function Activity({ refreshing, onRefresh, data }: any) {
  const t = useTheme();
  const { width, height } = useWindowDimensions();
  const auto = data?.auto || {};
  const health = data?.health || {};
  const items: any[] = data?.alerts?.items || [];
  const events: any[] = auto.recent_events || [];

  const [ps, setPs] = useState<PushState>('off');
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushState().then(setPs); }, []);

  const onPush = async () => {
    setBusy(true);
    const r = await enablePush();
    setPs(await pushState());
    setBusy(false);
    // Say what happened either way. Silent success is indistinguishable from
    // silent failure, which is precisely how the web attempt looked broken.
    Alert.alert(r.ok ? 'Notifications on' : 'Not enabled', r.msg);
    if (r.ok) Alert.alert('Test', await sendTest());
  };

  const when = (ts: string) => {
    const d = new Date(ts);
    return isNaN(+d) ? '' : d.toLocaleString(undefined,
      { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.pad}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh}
                                      tintColor={t.accent} />}>

      <View style={[styles.rowBetween, { marginBottom: 10, marginTop: 4, paddingHorizontal: 2 }]}>
        <Text style={{ color: t.head, fontSize: 20, fontWeight: '600' }}>Alerts</Text>
        <Muted style={{ fontSize: 13 }}>
          {items.length ? `${items.length} in 48h` : 'kept 48 hours'}
        </Muted>
      </View>

      <Card>
        {items.length === 0 && (
          <Muted style={{ padding: 22, textAlign: 'center' }}>
            No alerts in the last 48 hours
          </Muted>
        )}
        {items.map((a, i) => (
          <View key={(a.ts || '') + i}
                style={{ padding: 14, borderBottomWidth: i === items.length - 1 ? 0 : 1,
                         borderBottomColor: t.line2 }}>
            <Text style={{ color: t.head, fontSize: 15, fontWeight: '600' }}>{a.title}</Text>
            <Muted style={{ fontSize: 12, marginTop: 2 }}>{when(a.ts)}</Muted>
            {/* 'monospace' is an Android family name. On iOS it does not
                resolve and silently falls back to the system font, which
                throws away the column alignment this text depends on. */}
            <Text style={{ color: t.text, fontSize: 12.5, lineHeight: 19, marginTop: 8,
                           fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>
              {a.body}
            </Text>
          </View>
        ))}
      </Card>

      <H2 sub="buys, exits and errors only">Notifications</H2>
      <Card>
        <View style={{ padding: 14 }}>
          <KV k="Status"
              v={{ on: 'On', off: 'Off', blocked: 'Blocked in settings',
                   unsupported: 'Not available', 'no-fcm': 'Needs Firebase config' }[ps]}
              ok={ps === 'on'} />
          <Muted style={{ fontSize: 13.5, marginTop: 6, lineHeight: 20 }}>
            Only buys, exits and errors are pushed. Scan digests arrive as ONE notification,
            never one per strategy, and an empty scan sends nothing — a channel that fires on
            everything gets dismissed by reflex, and then the stop-out gets dismissed with it.
          </Muted>
          {/* Nothing registers at launch, deliberately. Until this is tapped,
              /api/push/status shows devices: [] with valid credentials, which
              is working-but-unsubscribed rather than broken. */}
          <Pressable onPress={onPush} disabled={busy}
            style={{ marginTop: 12, backgroundColor: busy ? t.muted : t.accent,
                     borderRadius: 10, padding: 13, alignItems: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 15.5, fontWeight: '600' }}>
              {busy ? 'Working…' : ps === 'on' ? 'Send a test notification' : 'Turn on notifications'}
            </Text>
          </Pressable>
        </View>
      </Card>

      <H2 sub="most recent first">Engine events</H2>
      <Card>
        {events.length === 0 && (
          <Muted style={{ padding: 20, textAlign: 'center' }}>No events yet</Muted>
        )}
        {[...events].reverse().map((e, i) => (
          <View key={i} style={{ padding: 12, paddingHorizontal: 14,
                                 borderBottomWidth: i === events.length - 1 ? 0 : 1,
                                 borderBottomColor: t.line2 }}>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 12, fontWeight: '700', textTransform: 'uppercase',
                             color: e.kind === 'error' ? t.red
                                  : e.kind === 'buy' ? t.green : t.muted }}>{e.kind}</Text>
              <Muted style={{ fontSize: 12.5 }}>{shortTime(e.ts)}</Muted>
            </View>
            <Text style={{ color: t.text, fontSize: 14, marginTop: 3, lineHeight: 20 }}>{e.msg}</Text>
          </View>
        ))}
      </Card>

      <H2 sub="what this screen is actually doing">Device</H2>
      <Card>
        <Fold title="Server and device">
          <KV k="Server" v={health.status || '—'} ok={health.status === 'ok'} />
          <KV k="Mode" v={String(health.mode || '—').toUpperCase()} ok={health.mode === 'paper'} />
          {/* Surfaced because a /tmp state dir silently breaks strategy
              attribution, the weekly trade limit and Kelly's sample. */}
          <KV k="State storage" v={String(health.state?.data_dir || '—')}
              ok={!!health.state?.persistent} />
          <KV k="Host" v={host().replace('https://', '')} />
          <KV k="Screen" v={`${Math.round(width)} × ${Math.round(height)}`} />
          <KV k="App" v={`${Constants.expoConfig?.version || '1.0.0'} · ${Platform.OS}`} />
        </Fold>
      </Card>
    </ScrollView>
  );
}
