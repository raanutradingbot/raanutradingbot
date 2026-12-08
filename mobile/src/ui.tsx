/**
 * ui.tsx — the handful of primitives every screen shares.
 *
 * Kept small on purpose: a Card, a Row, a Stat and a P&L-coloured number cover
 * almost all of this app. Anything more elaborate would be a component library
 * for three screens.
 */
import React, { createContext, useContext, useState } from 'react';
import { Text, View, StyleSheet, ViewStyle, TextStyle, Pressable } from 'react-native';
import { Theme, type as T, STRAT } from './theme';
import { isUp, signed, pct } from './format';

export const ThemeCtx = createContext<Theme>(null as any);
export const useTheme = () => useContext(ThemeCtx);

export const Card: React.FC<{ style?: ViewStyle; children: React.ReactNode }> = ({ style, children }) => {
  const t = useTheme();
  return (
    <View style={[{
      backgroundColor: t.card, borderColor: t.line, borderWidth: 1,
      borderRadius: 12, marginBottom: 14, overflow: 'hidden',
    }, style]}>{children}</View>
  );
};

export const H2: React.FC<{ children: React.ReactNode; sub?: string }> = ({ children, sub }) => {
  const t = useTheme();
  return (
    <View style={{ marginBottom: 10, marginTop: 4 }}>
      <Text style={{ fontSize: T.title, fontWeight: '600', color: t.head }}>{children}</Text>
      {!!sub && <Text style={{ fontSize: T.small, color: t.muted, marginTop: 2 }}>{sub}</Text>}
    </View>
  );
};

export const Muted: React.FC<{ children: React.ReactNode; style?: TextStyle }> = ({ children, style }) => {
  const t = useTheme();
  return <Text style={[{ color: t.muted, fontSize: T.small }, style]}>{children}</Text>;
};

/** A signed money or percentage figure, coloured by sign.
 *  Green and red mean exactly one thing in this app: profit and loss. Order
 *  size, quantities and prices stay neutral — an early web build coloured a
 *  buy red for "cash out" and it read as a loss. */
export const PL: React.FC<{ value: number; asPct?: boolean; size?: number; weight?: TextStyle['fontWeight'] }> =
({ value, asPct, size = T.row, weight = '600' }) => {
  const t = useTheme();
  return (
    <Text style={{ color: isUp(value) ? t.green : t.red, fontSize: size, fontWeight: weight,
                   fontVariant: ['tabular-nums'] }}>
      {asPct ? pct(value) : signed(value)}
    </Text>
  );
};

export const Divider = () => {
  const t = useTheme();
  return <View style={{ height: 1, backgroundColor: t.line }} />;
};

/** The strategy badge. Knows all five engines, so an S4 or S5 row is never
 *  drawn in the "untagged" grey that means "we could not attribute this". */
export const Tag: React.FC<{ strat: string }> = ({ strat }) => {
  const t = useTheme();
  const meta = STRAT[(strat || '').toLowerCase()];
  const colour = meta ? (t as any)[meta.key] : t.muted;
  return (
    <View style={{ borderLeftWidth: 3, borderLeftColor: colour, paddingLeft: 6, marginLeft: 8 }}>
      <Text style={{ color: t.muted, fontSize: 12.5 }}>
        {meta ? meta.short : strat ? strat.toUpperCase() : 'Untagged'}
      </Text>
    </View>
  );
};

/** A small outlined caption — DISPLAY ONLY, UNVALIDATED, FAILED. */
export const Pill: React.FC<{ children: React.ReactNode; tone?: 'warn' | 'bad' | 'mut' }> =
({ children, tone = 'mut' }) => {
  const t = useTheme();
  const c = tone === 'warn' ? t.warn : tone === 'bad' ? t.red : t.muted;
  return (
    <View style={{ borderWidth: 1, borderColor: c, borderRadius: 4, paddingHorizontal: 5,
                   paddingVertical: 1, marginLeft: 7 }}>
      <Text style={{ color: c, fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4 }}>
        {children}
      </Text>
    </View>
  );
};

/** A selectable chip — the universe switcher on Calls. */
export const Chip: React.FC<{ on?: boolean; onPress?: () => void; children: React.ReactNode }> =
({ on, onPress, children }) => {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress}
      style={{ paddingVertical: 7, paddingHorizontal: 11, borderRadius: 7, borderWidth: 1,
               borderColor: on ? t.accent : t.line,
               backgroundColor: on ? t.accentBg : t.card }}>
      <Text style={{ color: on ? t.accent : t.muted, fontSize: 13.5,
                     fontWeight: on ? '600' : '400' }}>{children}</Text>
    </Pressable>
  );
};

/**
 * ⚠️ THE WARNING BOX, AND WHY IT IS BUILT THIS WAY.
 *
 * `CLAUDE.md` requires these findings to be ON the page, above the results —
 * they are the ones most likely to be "simplified away" by whoever edits this
 * next, including a future Claude. The web version is `<details open>`: the
 * detail is expanded by default and the headline stays visible even when a
 * repeat reader collapses it.
 *
 * This mirrors that exactly. `headline` is NEVER collapsible — it renders
 * outside the toggle — because the single most important fact in the project
 * (no strategy here has beaten SPY buy-and-hold in any test) must survive a
 * collapse. The bullets start open and can be folded away, which exists only
 * so a reader on a 375pt phone is not scrolling two screens past them to
 * reach the first call.
 *
 * Do not change `defaultOpen` to false, and do not move the headline inside
 * the toggle.
 */
export const WarnBox: React.FC<{
  headline: string; children?: React.ReactNode; defaultOpen?: boolean;
}> = ({ headline, children, defaultOpen = true }) => {
  const t = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={{ backgroundColor: t.wash, borderWidth: 1, borderColor: t.line,
                   borderLeftWidth: 3, borderLeftColor: t.warn, borderRadius: 8,
                   padding: 12, marginBottom: 14 }}>
      <Pressable onPress={children ? () => setOpen(o => !o) : undefined}
                 style={styles.rowBetween}>
        <Text style={{ color: t.head, fontSize: 14, fontWeight: '700', flex: 1,
                       lineHeight: 20 }}>{headline}</Text>
        {!!children && (
          <Text style={{ color: t.muted, fontSize: 12, marginLeft: 8 }}>
            {open ? 'hide' : 'read'}
          </Text>
        )}
      </Pressable>
      {!!children && open && <View style={{ marginTop: 8 }}>{children}</View>}
    </View>
  );
};

/** One bullet inside a WarnBox. */
export const Bullet: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', marginTop: 7 }}>
      <Text style={{ color: t.warn, fontWeight: '700', marginRight: 7, fontSize: 13 }}>·</Text>
      <Text style={{ color: t.text, fontSize: 13, lineHeight: 19.5, flex: 1 }}>{children}</Text>
    </View>
  );
};

/** Bold run inside body copy, so a bullet can carry emphasis without HTML. */
export const B: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const t = useTheme();
  return <Text style={{ color: t.head, fontWeight: '700' }}>{children}</Text>;
};

/** A collapsed reference section — the web's `<details>` without `open`. */
export const Fold: React.FC<{ title: string; children: React.ReactNode }> =
({ title, children }) => {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: t.line2 }}>
      <Pressable onPress={() => setOpen(o => !o)}
                 style={[styles.rowBetween, { padding: 14 }]}>
        <Text style={{ color: t.head, fontSize: 15, fontWeight: '500', flex: 1 }}>{title}</Text>
        <Text style={{ color: t.muted, fontSize: 15 }}>{open ? '−' : '+'}</Text>
      </Pressable>
      {open && <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>{children}</View>}
    </View>
  );
};

/** A label/value line, the shape every reference panel in this app uses. */
export const KV: React.FC<{ k: string; v: string; ok?: boolean }> = ({ k, v, ok }) => {
  const t = useTheme();
  return (
    <View style={[styles.rowBetween, { paddingVertical: 6 }]}>
      <Muted style={{ fontSize: 14.5, flex: 1 }}>{k}</Muted>
      <Text style={{ fontSize: 14.5, fontWeight: '500', textAlign: 'right',
                     color: ok === undefined ? t.head : ok ? t.green : t.red }}>{v}</Text>
    </View>
  );
};

export const styles = StyleSheet.create({
  screen: { flex: 1 },
  pad: { padding: 14, paddingBottom: 28 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
